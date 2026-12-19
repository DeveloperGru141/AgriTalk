import { describe, expect, it, vi } from 'vitest';

import { DiagnosisCaseUnavailableError, SupabaseDiagnosisCaseRepository } from './diagnosis-case-repository';

const result = {
  status: 'needs_more_information' as const,
  answer: 'Please inspect several leaves.',
  followUpQuestion: 'When did the change begin?',
  citations: [],
  trace: [{ type: 'model_turn' as const, durationMs: 15 }],
  memorySuggestions: [],
};

describe('SupabaseDiagnosisCaseRepository', () => {
  it('appends a farmer and agent turn through one identity-scoped transaction RPC', async () => {
    const rpc = vi.fn(async () => ({ data: 'c3a7bb82-663a-4de3-8198-0223b624752e', error: null }));
    const repository = new SupabaseDiagnosisCaseRepository({ rpc } as never);
    await expect(repository.appendTurn({
      crop: 'maize', language: 'pidgin', farmerMessage: 'My maize leaves dey yellow.', result,
    })).resolves.toBe('c3a7bb82-663a-4de3-8198-0223b624752e');
    expect(rpc).toHaveBeenCalledWith('append_diagnosis_turn', {
      p_case_id: null, p_crop: 'maize', p_preferred_language: 'pidgin',
      p_farmer_message: 'My maize leaves dey yellow.', p_status: 'needs_more_information',
      p_agent_message: 'Please inspect several leaves.\n\nWhen did the change begin?', p_citations: [],
    });
  });

  it('reuses a validated case id for an additional observation and hides database diagnostics', async () => {
    const rpc = vi.fn(async () => ({ data: null, error: { message: 'case ownership diagnostic' } }));
    const repository = new SupabaseDiagnosisCaseRepository({ rpc } as never);
    await expect(repository.appendTurn({
      caseId: 'c3a7bb82-663a-4de3-8198-0223b624752e', crop: 'maize', language: 'english',
      farmerMessage: 'New leaf spots appeared.', result,
    })).rejects.toMatchObject({
      constructor: DiagnosisCaseUnavailableError,
      message: 'The investigation case could not be saved.',
    });
    expect(rpc).toHaveBeenCalledWith('append_diagnosis_turn', expect.objectContaining({
      p_case_id: 'c3a7bb82-663a-4de3-8198-0223b624752e',
    }));
  });
});
