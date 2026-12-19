import { describe, expect, it, vi } from 'vitest';

import type { DiagnosisCaseDetail } from './diagnosis-case-query-repository';
import { createDiagnosisCaseQueryHandlers } from './diagnosis-case-query-handlers';

const sampleCase = {
  id: 'c3a7bb82-663a-4de3-8198-0223b624752e',
  crop: 'maize',
  preferredLanguage: 'pidgin' as const,
  status: 'needs_more_information' as const,
  createdAt: '2026-12-18T10:00:00.000Z',
  updatedAt: '2026-12-18T10:05:00.000Z',
};

function setup(authenticated = true) {
  const list = vi.fn(async (_input: { limit: number; offset: number }) => ({ items: [sampleCase], hasMore: true }));
  const get = vi.fn(async (_id: string): Promise<DiagnosisCaseDetail | null> => ({ ...sampleCase, observations: [] }));
  const addObservation = vi.fn(async () => {});
  const repository = vi.fn(() => ({ list, get, addObservation }));
  const authenticator = { authenticate: vi.fn(async () => authenticated ? { id: 'farmer-a' } : null) };
  return { handlers: createDiagnosisCaseQueryHandlers(authenticator, { repository }), authenticator, repository, list, get, addObservation };
}

describe('diagnosis case query handlers', () => {
  it('requires verified identity before listing and passes bounded pagination with the bearer token', async () => {
    const denied = setup(false);
    const deniedResponse = await denied.handlers.list(new Request('https://api.example.test/api/v1/diagnosis/cases'));
    expect(deniedResponse.status).toBe(401);
    expect(denied.repository).not.toHaveBeenCalled();

    const current = setup();
    const response = await current.handlers.list(new Request('https://api.example.test/api/v1/diagnosis/cases?limit=10&offset=20', {
      headers: { authorization: 'Bearer verified-token' },
    }));
    expect(response.status).toBe(200);
    expect(current.repository).toHaveBeenCalledWith('verified-token');
    expect(current.list).toHaveBeenCalledWith({ limit: 10, offset: 20 });
    expect(await response.json()).toMatchObject({ items: [sampleCase], hasMore: true, nextOffset: 21 });
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('rejects malformed pagination and case identifiers', async () => {
    const current = setup();
    const headers = { authorization: 'Bearer verified-token' };
    expect((await current.handlers.list(new Request('https://api.example.test/cases?limit=0', { headers }))).status).toBe(400);
    expect((await current.handlers.list(new Request('https://api.example.test/cases?offset=-1', { headers }))).status).toBe(400);
    expect((await current.handlers.get(new Request('https://api.example.test/cases/nope', { headers }), 'nope')).status).toBe(400);
    expect(current.repository).not.toHaveBeenCalled();
  });

  it('returns a case or a non-disclosing not-found response', async () => {
    const current = setup();
    const request = new Request('https://api.example.test/cases', { headers: { authorization: 'Bearer verified-token' } });
    expect((await current.handlers.get(request, sampleCase.id)).status).toBe(200);
    current.get.mockResolvedValueOnce(null);
    const missing = await current.handlers.get(request, sampleCase.id);
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: { code: 'diagnosis_case_not_found' } });
  });

  it('maps repository failures to a safe service response', async () => {
    const current = setup();
    current.list.mockRejectedValueOnce(new Error('private database detail'));
    const response = await current.handlers.list(new Request('https://api.example.test/cases', {
      headers: { authorization: 'Bearer verified-token' },
    }));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: { code: 'diagnosis_cases_unavailable' } });
  });

  it('validates and persists farmer follow-up observations against a case ID', async () => {
    const current = setup();
    const headers = { authorization: 'Bearer verified-token', 'content-type': 'application/json' };
    const response = await current.handlers.addObservation(new Request('https://api.example.test/cases', {
      method: 'POST', headers, body: JSON.stringify({ type: 'symptom_change', content: 'New spots appeared after the rain.' }),
    }), sampleCase.id);
    expect(response.status).toBe(201);
    expect(current.addObservation).toHaveBeenCalledWith({
      caseId: sampleCase.id, type: 'symptom_change', content: 'New spots appeared after the rain.',
    });
    const invalid = await current.handlers.addObservation(new Request('https://api.example.test/cases', {
      method: 'POST', headers, body: JSON.stringify({ type: 'diagnosis', content: 'Tell me the disease.' }),
    }), sampleCase.id);
    expect(invalid.status).toBe(400);
    expect(current.addObservation).toHaveBeenCalledTimes(1);
  });
});
