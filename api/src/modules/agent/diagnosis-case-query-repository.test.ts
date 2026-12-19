import { describe, expect, it, vi } from 'vitest';

import {
  DiagnosisCaseNotFoundError,
  DiagnosisCaseQueryUnavailableError,
  SupabaseDiagnosisCaseQueryRepository,
} from './diagnosis-case-query-repository';

describe('SupabaseDiagnosisCaseQueryRepository follow-up writes', () => {
  it('uses the owner-scoped RPC with validated observation fields', async () => {
    const rpc = vi.fn(async () => ({ data: 'c3a7bb82-663a-4de3-8198-0223b624752e', error: null }));
    const repository = new SupabaseDiagnosisCaseQueryRepository({ rpc } as never);
    await repository.addObservation({
      caseId: 'c3a7bb82-663a-4de3-8198-0223b624752e',
      type: 'action_taken',
      content: 'Removed the affected leaves.',
    });
    expect(rpc).toHaveBeenCalledWith('append_case_follow_up_observation', {
      p_case_id: 'c3a7bb82-663a-4de3-8198-0223b624752e',
      p_observation_type: 'action_taken',
      p_content: 'Removed the affected leaves.',
    });
  });

  it('hides database details while separating inaccessible cases from unavailable storage', async () => {
    const inaccessible = new SupabaseDiagnosisCaseQueryRepository({
      rpc: vi.fn(async () => ({ data: null, error: { code: '42501', message: 'private RLS detail' } })),
    } as never);
    await expect(inaccessible.addObservation({
      caseId: 'c3a7bb82-663a-4de3-8198-0223b624752e', type: 'request_help', content: 'Can you help?',
    })).rejects.toBeInstanceOf(DiagnosisCaseNotFoundError);

    const failed = new SupabaseDiagnosisCaseQueryRepository({
      rpc: vi.fn(async () => ({ data: null, error: { code: '08006', message: 'private connection detail' } })),
    } as never);
    await expect(failed.addObservation({
      caseId: 'c3a7bb82-663a-4de3-8198-0223b624752e', type: 'request_help', content: 'Can you help?',
    })).rejects.toBeInstanceOf(DiagnosisCaseQueryUnavailableError);
  });
});
