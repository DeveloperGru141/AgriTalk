import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import type { AgentConversationMessage, AgentResult } from './agent-harness';

type CaseRpcClient = Pick<SupabaseClient, 'rpc' | 'from'>;

export interface DiagnosisCaseRepository {
  loadHistory(caseId: string, crop: string): Promise<AgentConversationMessage[] | null>;
  appendTurn(input: {
    caseId?: string;
    crop: string;
    language: 'pidgin' | 'english';
    farmerMessage: string;
    result: AgentResult;
  }): Promise<string>;
}

export class SupabaseDiagnosisCaseRepository implements DiagnosisCaseRepository {
  constructor(private readonly client: CaseRpcClient) {}

  async loadHistory(caseId: string, crop: string): Promise<AgentConversationMessage[] | null> {
    const caseResult = await this.client.from('diagnosis_cases')
      .select('id,crop').eq('id', caseId).maybeSingle();
    if (caseResult.error) throw new DiagnosisCaseUnavailableError();
    if (!caseResult.data || caseResult.data.crop !== crop) return null;
    const turnResult = await this.client.from('diagnosis_observations')
      .select('speaker,content').eq('case_id', caseId).order('created_at', { ascending: false }).limit(10);
    if (turnResult.error || !Array.isArray(turnResult.data)) throw new DiagnosisCaseUnavailableError();
    return turnResult.data.reverse().flatMap((turn) => {
      if (turn.speaker !== 'farmer' && turn.speaker !== 'agent') return [];
      if (typeof turn.content !== 'string' || turn.content.length < 1 || turn.content.length > 4000) return [];
      return [{ role: turn.speaker === 'farmer' ? 'user' : 'assistant', content: turn.content }];
    });
  }

  async appendTurn(input: Parameters<DiagnosisCaseRepository['appendTurn']>[0]): Promise<string> {
    const { data, error } = await this.client.rpc('append_diagnosis_turn', {
      p_case_id: input.caseId ?? null,
      p_crop: input.crop,
      p_preferred_language: input.language,
      p_farmer_message: input.farmerMessage,
      p_status: input.result.status,
      p_agent_message: input.result.followUpQuestion
        ? `${input.result.answer}\n\n${input.result.followUpQuestion}`
        : input.result.answer,
      p_citations: input.result.citations,
    });
    if (error || typeof data !== 'string') throw new DiagnosisCaseUnavailableError();
    return data;
  }
}

export class DiagnosisCaseUnavailableError extends Error {
  constructor() {
    super('The investigation case could not be saved.');
    this.name = 'DiagnosisCaseUnavailableError';
  }
}

export function createAuthenticatedDiagnosisCaseRepository(
  supabaseUrl: string,
  anonKey: string,
  accessToken: string,
): SupabaseDiagnosisCaseRepository {
  const client = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { headers: { authorization: `Bearer ${accessToken}` } },
  });
  return new SupabaseDiagnosisCaseRepository(client);
}
