import { describe, expect, it, vi } from 'vitest';

import type { RequestAuthenticator } from '../auth/authenticated-farmer';
import type { KnowledgeRepository } from '../rag/retriever';
import type { ProfileRepository } from '../profiles/profile-service';
import type { AgentConversationMessage, AgentModel, AgentModelTurn } from './agent-harness';
import type { AgentRequestRateLimiter } from './agent-rate-limiter';
import type { DiagnosisCaseRepository } from './diagnosis-case-repository';
import { createAgentHandlers } from './agent-handlers';

function request(body: unknown) {
  return new Request('https://api.example.test/api/v1/agent/investigate', {
    method: 'POST',
    headers: { authorization: 'Bearer verified-token', 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const validBody = { crop: 'maize', language: 'english', message: 'My maize leaves are changing color.' };
const farmerProfile = {
  preferredLanguage: 'pidgin' as const,
  crops: ['maize', 'cassava'] as ('maize' | 'cassava')[],
  state: 'Oyo',
  updatedAt: '2026-12-18T10:00:00.000Z',
};
const caseRepository = (): DiagnosisCaseRepository => ({
  loadHistory: vi.fn(async () => []),
  appendTurn: vi.fn(async () => 'c3a7bb82-663a-4de3-8198-0223b624752e'),
});
const profileRepository = () => ({
  findByFarmerId: vi.fn(async () => farmerProfile),
  upsertOnboarding: vi.fn(),
});

describe('agent handlers', () => {
  it('authenticates before reading request data or consuming quota', async () => {
    const authenticate = vi.fn(async () => null);
    const consume = vi.fn(async () => true);
    const complete = vi.fn(async (): Promise<AgentModelTurn> => ({ kind: 'final', content: '{}' }));
    const handlers = createAgentHandlers(
      { authenticate }, { complete } as AgentModel,
      { rateLimiter: () => ({ consume }), knowledgeRepository: () => ({ search: vi.fn() }), profileRepository, caseRepository },
    );

    const response = await handlers.investigate(request(validBody));
    expect(response.status).toBe(401);
    expect(consume).not.toHaveBeenCalled();
    expect(complete).not.toHaveBeenCalled();
  });

  it('requires verified bearer auth and rejects caller supplied identity fields', async () => {
    const authenticate: RequestAuthenticator = { authenticate: async () => ({ id: 'verified-farmer' }) };
    const consume = vi.fn(async () => true);
    const complete = vi.fn(async (): Promise<AgentModelTurn> => ({ kind: 'final', content: '{}' }));
    const handlers = createAgentHandlers(
      authenticate, { complete } as AgentModel,
      { rateLimiter: () => ({ consume }), knowledgeRepository: () => ({ search: vi.fn() }), profileRepository, caseRepository },
    );

    const response = await handlers.investigate(request({ ...validBody, farmerId: 'attacker' }));
    expect(response.status).toBe(400);
    expect(consume).not.toHaveBeenCalled();
  });

  it('stops before model work when the per-farmer quota is exhausted', async () => {
    const complete = vi.fn(async (): Promise<AgentModelTurn> => ({ kind: 'final', content: '{}' }));
    const rateLimiter: AgentRequestRateLimiter = { consume: async () => false };
    const repository: KnowledgeRepository = { search: vi.fn(async () => []) };
    const handlers = createAgentHandlers(
      { authenticate: async () => ({ id: 'verified-farmer' }) }, { complete } as AgentModel,
      { rateLimiter: () => rateLimiter, knowledgeRepository: () => repository, profileRepository, caseRepository },
    );

    const response = await handlers.investigate(request(validBody));
    expect(response.status).toBe(429);
    expect(complete).not.toHaveBeenCalled();
    expect(repository.search).not.toHaveBeenCalled();
  });

  it('runs the bounded harness after auth and quota checks without returning cacheable data', async () => {
    const complete = vi.fn(async (): Promise<AgentModelTurn> => ({
      kind: 'final', content: JSON.stringify({
        status: 'needs_more_information', answer: 'Please share more detail.',
        followUpQuestion: 'When did this start?', citationIds: [],
      }),
    }));
    const knowledgeRepository: KnowledgeRepository = { search: vi.fn(async () => []) };
    const rateLimiter: AgentRequestRateLimiter = { consume: async () => true };
    const handlers = createAgentHandlers(
      { authenticate: async () => ({ id: 'verified-farmer' }) }, { complete } as AgentModel,
      { rateLimiter: (token) => { expect(token).toBe('verified-token'); return rateLimiter; },
        knowledgeRepository: (token) => { expect(token).toBe('verified-token'); return knowledgeRepository; },
        profileRepository: (token) => { expect(token).toBe('verified-token'); return profileRepository(); },
        caseRepository: (token) => { expect(token).toBe('verified-token'); return caseRepository(); } },
    );

    const response = await handlers.investigate(request(validBody));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const payload = await response.json();
    expect(payload.result.status).toBe('needs_more_information');
    expect(payload.caseId).toBe('c3a7bb82-663a-4de3-8198-0223b624752e');
    expect(complete).toHaveBeenCalledOnce();
  });

  it('loads crop, language and region from verified farmer profile context', async () => {
    let capturedMessages: { role: string; content: string | null }[] = [];
    const complete = vi.fn(async (input: Parameters<AgentModel['complete']>[0]): Promise<AgentModelTurn> => {
      capturedMessages = input.messages;
      return { kind: 'final', content: JSON.stringify({ status: 'needs_more_information', answer: 'Need details.', followUpQuestion: 'When?', citationIds: [] }) };
    });
    const repo = profileRepository();
    const knowledgeRepository: KnowledgeRepository = { search: vi.fn(async () => []) };
    const handlers = createAgentHandlers(
      { authenticate: async () => ({ id: 'verified-farmer' }) }, { complete } as AgentModel,
      { rateLimiter: () => ({ consume: async () => true }), knowledgeRepository: () => knowledgeRepository, profileRepository: () => repo, caseRepository },
    );
    await handlers.investigate(request({ crop: 'maize', message: 'My maize is changing.' }));
    expect(capturedMessages[0]?.content).toContain('preferred language=pidgin');
    expect(capturedMessages[0]?.content).toContain('region=Oyo');
    expect(repo.findByFarmerId).toHaveBeenCalledWith('verified-farmer');
  });

  it('requires onboarding and rejects crops outside the verified profile', async () => {
    const complete = vi.fn(async (): Promise<AgentModelTurn> => ({ kind: 'final', content: '{}' }));
    const emptyProfile: ProfileRepository = {
      findByFarmerId: async () => null,
      upsertOnboarding: async () => farmerProfile,
    };
    const ownProfile = profileRepository();
    const create = (repo: ProfileRepository) => createAgentHandlers(
      { authenticate: async () => ({ id: 'verified-farmer' }) }, { complete } as AgentModel,
      { rateLimiter: () => ({ consume: async () => true }), knowledgeRepository: () => ({ search: vi.fn() }), profileRepository: () => repo, caseRepository },
    );
    expect((await create(emptyProfile).investigate(request({ crop: 'maize', message: 'Help.' }))).status).toBe(409);
    expect((await create(ownProfile).investigate(request({ crop: 'tomato', message: 'Help.' }))).status).toBe(403);
    expect(complete).not.toHaveBeenCalled();
  });

  it('loads saved case turns before reassessment and returns not-found for inaccessible cases', async () => {
    const priorHistory = [
      { role: 'user' as const, content: 'The spots started yesterday.' },
      { role: 'assistant' as const, content: 'Did they spread after rain?' },
    ];
    const repository: DiagnosisCaseRepository = {
      loadHistory: vi.fn(async () => priorHistory),
      appendTurn: vi.fn(async () => 'c3a7bb82-663a-4de3-8198-0223b624752e'),
    };
    let capturedHistory: AgentConversationMessage[] = [];
    const complete = vi.fn(async (input: Parameters<AgentModel['complete']>[0]): Promise<AgentModelTurn> => {
      capturedHistory = input.messages;
      return { kind: 'final', content: JSON.stringify({
        status: 'needs_more_information', answer: 'Thank you for the update.',
        followUpQuestion: 'Did more leaves develop spots?', citationIds: [],
      }) };
    });
    const handlers = createAgentHandlers(
      { authenticate: async () => ({ id: 'verified-farmer' }) }, { complete } as AgentModel,
      { rateLimiter: () => ({ consume: async () => true }), knowledgeRepository: () => ({ search: vi.fn() }),
        profileRepository, caseRepository: () => repository },
    );
    const caseId = 'c3a7bb82-663a-4de3-8198-0223b624752e';
    const investigated = await handlers.investigate(request({ caseId, crop: 'maize', message: 'The spots spread after rain.' }));
    expect(investigated.status, JSON.stringify(await investigated.clone().json())).toBe(200);
    expect(complete).toHaveBeenCalledOnce();
    expect(repository.loadHistory).toHaveBeenCalledWith(caseId, 'maize');
    expect(capturedHistory).toEqual(expect.arrayContaining(priorHistory));

    const inaccessible = { ...repository, loadHistory: vi.fn(async () => null) };
    const inaccessibleHandlers = createAgentHandlers(
      { authenticate: async () => ({ id: 'verified-farmer' }) }, { complete } as AgentModel,
      { rateLimiter: () => ({ consume: async () => true }), knowledgeRepository: () => ({ search: vi.fn() }),
        profileRepository, caseRepository: () => inaccessible },
    );
    const response = await inaccessibleHandlers.investigate(request({ caseId, crop: 'maize', message: 'Another update.' }));
    expect(response.status).toBe(404);
  });
});
