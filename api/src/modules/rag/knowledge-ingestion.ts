import { createHash } from 'node:crypto';
import { z } from 'zod';

import { knowledgeSourceSchema, type KnowledgeChunk, type KnowledgeSource } from './knowledge-schema';

const sectionSchema = z.object({
  title: z.string().trim().max(300).optional(),
  page: z.number().int().positive().optional(),
  text: z.string().trim().min(20),
}).strict();

export const ingestionInputSchema = z.object({
  source: knowledgeSourceSchema,
  sections: z.array(sectionSchema).min(1).max(500),
}).strict();

export interface IngestionBundle {
  source: KnowledgeSource;
  documentSha256: string;
  chunks: KnowledgeChunk[];
}

/** Deterministically creates provenance-preserving chunks; only approved, rights-cleared sources enter ingestion. */
export function prepareKnowledgeIngestion(
  input: unknown,
  idFactory: () => string,
  maximumChunkCharacters = 1800,
): IngestionBundle {
  const parsed = ingestionInputSchema.parse(input);
  const source = parsed.source;
  if (source.reviewStatus !== 'approved' || !['open', 'permission_granted'].includes(source.reuseStatus)) {
    throw new Error('Knowledge source must be approved and cleared for reuse.');
  }
  if (!Number.isInteger(maximumChunkCharacters) || maximumChunkCharacters < 100 || maximumChunkCharacters > 12000) {
    throw new Error('Chunk size must be between 100 and 12000 characters.');
  }
  const canonicalDocument = parsed.sections.map(({ title, page, text }) => `${title ?? ''}\n${page ?? ''}\n${text.trim()}`).join('\n\n');
  const chunks: KnowledgeChunk[] = [];
  for (const section of parsed.sections) {
    for (const text of splitText(section.text, maximumChunkCharacters)) {
      const chunk = {
        id: idFactory(), sourceId: source.id, text,
        ...(section.title ? { section: section.title } : {}),
        ...(section.page ? { page: section.page } : {}),
        crops: source.crops, conditions: source.conditions, regions: source.regions,
      };
      chunks.push({ ...chunk, ...{ id: z.uuid().parse(chunk.id) } });
    }
  }
  return { source, documentSha256: createHash('sha256').update(canonicalDocument).digest('hex'), chunks };
}

function splitText(value: string, maximum: number): string[] {
  const paragraphs = value.trim().split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean);
  const result: string[] = [];
  let current = '';
  for (const paragraph of paragraphs) {
    const units = paragraph.length <= maximum ? [paragraph] : splitLongParagraph(paragraph, maximum);
    for (const unit of units) {
      const candidate = current ? `${current}\n\n${unit}` : unit;
      if (candidate.length <= maximum) current = candidate;
      else { if (current.length >= 20) result.push(current); current = unit; }
    }
  }
  if (current.length >= 20) result.push(current);
  return result;
}

function splitLongParagraph(value: string, maximum: number): string[] {
  const words = value.split(/\s+/);
  const result: string[] = [];
  let current = '';
  for (const word of words) {
    if (word.length > maximum) throw new Error('A word exceeds the maximum chunk size.');
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > maximum) { result.push(current); current = word; }
    else current = candidate;
  }
  if (current) result.push(current);
  return result;
}
