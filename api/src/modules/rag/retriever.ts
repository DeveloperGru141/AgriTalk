import { z } from 'zod';

import { knowledgeChunkSchema, knowledgeSourceSchema, targetCropSchema, type KnowledgeChunk, type KnowledgeSource } from './knowledge-schema';

export const retrieveEvidenceInputSchema = z.object({
  query: z.string().trim().min(3).max(2000),
  crops: z.array(targetCropSchema).min(1).max(6),
  region: z.string().trim().min(2).max(100).optional(),
  limit: z.number().int().min(1).max(8).default(5),
});

export type RetrieveEvidenceInput = z.input<typeof retrieveEvidenceInputSchema>;
export interface EvidenceItem {
  text: string;
  section?: string;
  page?: number;
  source: Pick<KnowledgeSource,
    'id' | 'title' | 'publisher' | 'canonicalUrl' | 'publishedAt' | 'author' | 'version' | 'licenseName' | 'licenseUrl' | 'managementCategories'>;
}
export interface KnowledgeRepository {
  search(input: { query: string; crops: string[]; region?: string; limit: number }): Promise<Array<{ chunk: unknown; source: unknown }>>;
}

/** Filters repository candidates again before they can reach the response composer. */
export async function retrieveEvidence(
  untrustedInput: unknown,
  repository: KnowledgeRepository,
): Promise<EvidenceItem[]> {
  const input = retrieveEvidenceInputSchema.parse(untrustedInput);
  const candidates = await repository.search(input);
  const evidence: EvidenceItem[] = [];

  for (const candidate of candidates) {
    const chunkResult = knowledgeChunkSchema.safeParse(candidate.chunk);
    const sourceResult = knowledgeSourceSchema.safeParse(candidate.source);
    if (!chunkResult.success || !sourceResult.success) continue;

    const chunk: KnowledgeChunk = chunkResult.data;
    const source: KnowledgeSource = sourceResult.data;
    if (source.reviewStatus !== 'approved') continue;
    if (chunk.sourceId !== source.id) continue;
    if (!chunk.crops.some((crop) => input.crops.includes(crop))) continue;
    if (!source.crops.some((crop) => input.crops.includes(crop))) continue;
    if (input.region && !matchesRegion(chunk, source, input.region)) continue;

    evidence.push({
      text: chunk.text,
      ...(chunk.section ? { section: chunk.section } : {}),
      ...(chunk.page ? { page: chunk.page } : {}),
      source: {
        id: source.id,
        title: source.title,
        publisher: source.publisher,
        canonicalUrl: source.canonicalUrl,
        ...(source.publishedAt ? { publishedAt: source.publishedAt } : {}),
        ...(source.author ? { author: source.author } : {}),
        version: source.version,
        ...(source.licenseName ? { licenseName: source.licenseName } : {}),
        ...(source.licenseUrl ? { licenseUrl: source.licenseUrl } : {}),
        managementCategories: source.managementCategories,
      },
    });
    if (evidence.length >= input.limit) break;
  }

  return evidence;
}

function matchesRegion(
  chunk: KnowledgeChunk,
  source: KnowledgeSource,
  region: string,
): boolean {
  const normalized = region.toLocaleLowerCase();
  const chunkRegions = chunk.regions.map((tag) => tag.toLocaleLowerCase());
  const sourceRegions = source.regions.map((tag) => tag.toLocaleLowerCase());
  const chunkMatches = chunkRegions.includes('global') || chunkRegions.includes(normalized);
  const sourceMatches = sourceRegions.includes('global') || sourceRegions.includes(normalized);
  return chunkMatches && sourceMatches;
}
