import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { cropSchema } from '../crops/crop-capabilities';

const caseStatusSchema = z.enum(['investigating', 'needs_more_information', 'assessment_ready', 'escalated']);
export const followUpObservationTypes = ['symptom_change', 'action_taken', 'no_action', 'request_help'] as const;
export type FollowUpObservationType = typeof followUpObservationTypes[number];
const citationSchema = z.object({
  id: z.uuid(),
  title: z.string().min(1).max(300),
  publisher: z.string().min(1).max(200),
  canonicalUrl: z.url(),
  section: z.string().max(300).optional(),
  page: z.number().int().positive().optional(),
}).strict();
const observationSchema = z.object({
  speaker: z.enum(['farmer', 'agent']),
  content: z.string().min(1).max(4000),
  citations: z.array(citationSchema).max(8),
  observation_type: z.enum(['general', ...followUpObservationTypes]),
  created_at: z.iso.datetime(),
}).strict();

const caseSchema = z.object({
  id: z.uuid(),
  crop: cropSchema,
  preferred_language: z.enum(['pidgin', 'english']),
  status: caseStatusSchema,
  created_at: z.iso.datetime(),
  updated_at: z.iso.datetime(),
}).strict();

export type DiagnosisCaseSummary = {
  id: string;
  crop: string;
  preferredLanguage: 'pidgin' | 'english';
  status: z.infer<typeof caseStatusSchema>;
  createdAt: string;
  updatedAt: string;
};

export type DiagnosisCaseDetail = DiagnosisCaseSummary & {
  observations: Array<{
    speaker: 'farmer' | 'agent';
    content: string;
    citations: unknown[];
    type: FollowUpObservationType | 'general';
    createdAt: string;
  }>;
};

export interface DiagnosisCaseQueryRepository {
  list(input: { limit: number; offset: number }): Promise<{ items: DiagnosisCaseSummary[]; hasMore: boolean }>;
  get(caseId: string): Promise<DiagnosisCaseDetail | null>;
  addObservation(input: { caseId: string; type: FollowUpObservationType; content: string }): Promise<void>;
}

type QueryClient = Pick<SupabaseClient, 'from' | 'rpc'>;

/** Uses the caller's Supabase JWT so RLS enforces farmer ownership. */
export class SupabaseDiagnosisCaseQueryRepository implements DiagnosisCaseQueryRepository {
  constructor(private readonly client: QueryClient) {}

  async list(input: { limit: number; offset: number }): Promise<{ items: DiagnosisCaseSummary[]; hasMore: boolean }> {
    const { data, error } = await this.client.from('diagnosis_cases')
      .select('id,crop,preferred_language,status,created_at,updated_at')
      .order('updated_at', { ascending: false })
      .range(input.offset, input.offset + input.limit);
    if (error || !Array.isArray(data)) throw new DiagnosisCaseQueryUnavailableError();
    const rows = data.map((row) => caseSchema.parse(row));
    const hasMore = rows.length > input.limit;
    return { items: rows.slice(0, input.limit).map(toSummary), hasMore };
  }

  async get(caseId: string): Promise<DiagnosisCaseDetail | null> {
    const { data: caseData, error: caseError } = await this.client.from('diagnosis_cases')
      .select('id,crop,preferred_language,status,created_at,updated_at')
      .eq('id', caseId)
      .maybeSingle();
    if (caseError) throw new DiagnosisCaseQueryUnavailableError();
    if (!caseData) return null;
    const parsedCase = caseSchema.parse(caseData);
    const { data: observations, error: observationError } = await this.client.from('diagnosis_observations')
      .select('speaker,content,citations,observation_type,created_at')
      .eq('case_id', caseId)
      .order('created_at', { ascending: true });
    if (observationError || !Array.isArray(observations)) throw new DiagnosisCaseQueryUnavailableError();
    return {
      ...toSummary(parsedCase),
      observations: observations.map((row) => {
        const parsed = observationSchema.parse(row);
        return {
          speaker: parsed.speaker,
          content: parsed.content,
          citations: parsed.citations,
          type: parsed.observation_type,
          createdAt: parsed.created_at,
        };
      }),
    };
  }

  async addObservation(input: { caseId: string; type: FollowUpObservationType; content: string }): Promise<void> {
    const { error } = await this.client.rpc('append_case_follow_up_observation', {
      p_case_id: input.caseId,
      p_observation_type: input.type,
      p_content: input.content,
    });
    if (error?.code === '42501') throw new DiagnosisCaseNotFoundError();
    if (error) throw new DiagnosisCaseQueryUnavailableError();
  }
}

export class DiagnosisCaseNotFoundError extends Error {
  constructor() {
    super('The investigation case was not found.');
    this.name = 'DiagnosisCaseNotFoundError';
  }
}

export class DiagnosisCaseQueryUnavailableError extends Error {
  constructor() {
    super('Investigation cases are temporarily unavailable.');
    this.name = 'DiagnosisCaseQueryUnavailableError';
  }
}

export function createAuthenticatedDiagnosisCaseQueryRepository(
  supabaseUrl: string,
  anonKey: string,
  accessToken: string,
): SupabaseDiagnosisCaseQueryRepository {
  const client = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { headers: { authorization: `Bearer ${accessToken}` } },
  });
  return new SupabaseDiagnosisCaseQueryRepository(client);
}

function toSummary(row: z.infer<typeof caseSchema>): DiagnosisCaseSummary {
  return {
    id: row.id,
    crop: row.crop,
    preferredLanguage: row.preferred_language,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
