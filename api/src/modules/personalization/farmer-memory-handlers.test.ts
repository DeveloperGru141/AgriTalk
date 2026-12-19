import { describe, expect, it, vi } from 'vitest';

import type { FarmerMemoryRepository } from './farmer-memory';
import { createFarmerMemoryHandlers } from './farmer-memory-handlers';

const memory = {
  id: 'b5a8732e-64b4-4e32-9e48-04028cae20f2', category: 'farm_product' as const, content: 'Grows pepper for sale',
  status: 'pending' as const, sourceCaseId: null, createdAt: '2026-12-18T10:00:00.000Z', confirmedAt: null,
};
function setup(overrides: Partial<FarmerMemoryRepository> = {}) {
  const repository: FarmerMemoryRepository = {
    list: vi.fn(async () => [memory]), loadConfirmed: vi.fn(async () => []), propose: vi.fn(async () => undefined),
    resolve: vi.fn(async () => true), delete: vi.fn(async () => true), ...overrides,
  };
  const auth = { authenticate: vi.fn(async () => ({ id: 'verified-farmer' })) };
  const handlers = createFarmerMemoryHandlers(auth, (token) => {
    expect(token).toBe('verified-token'); return repository;
  });
  const request = (method: string, body?: unknown, url = 'https://api.example.test/api/v1/me/memories') =>
    new Request(url, { method, headers: { authorization: 'Bearer verified-token', ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { handlers, repository, auth, request };
}

describe('farmer memory handlers', () => {
  it('lists pending notes for farmer review with no-store caching', async () => {
    const { handlers, request } = setup();
    const response = await handlers.list(request('GET'));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ memories: [memory] });
  });

  it('requires authentication before calling the memory repository', async () => {
    const { handlers, repository } = setup();
    const response = await handlers.list(new Request('https://api.example.test/me/memories'));
    expect(response.status).toBe(401);
    expect(repository.list).not.toHaveBeenCalled();
  });

  it('validates review decisions and scopes review to the authenticated farmer', async () => {
    const { handlers, repository, request } = setup();
    const response = await handlers.review(request('PATCH', { memoryId: memory.id, decision: 'confirmed' }));
    expect(response.status).toBe(200);
    expect(repository.resolve).toHaveBeenCalledWith('verified-farmer', memory.id, 'confirmed');
    expect((await handlers.review(request('PATCH', { memoryId: 'bad', decision: 'confirmed' }))).status).toBe(400);
  });

  it('returns not found for foreign, missing, or already resolved notes', async () => {
    const { handlers, request } = setup({ resolve: vi.fn(async () => false), delete: vi.fn(async () => false) });
    expect((await handlers.review(request('PATCH', { memoryId: memory.id, decision: 'rejected' }))).status).toBe(404);
    expect((await handlers.remove(request('DELETE', undefined, `https://api.example.test/me/memories?id=${memory.id}`))).status).toBe(404);
  });

  it('deletes only a valid id and responds without a body', async () => {
    const { handlers, repository, request } = setup();
    const bad = await handlers.remove(request('DELETE', undefined, 'https://api.example.test/me/memories?id=bad'));
    expect(bad.status).toBe(400);
    const response = await handlers.remove(request('DELETE', undefined, `https://api.example.test/me/memories?id=${memory.id}`));
    expect(response.status).toBe(204);
    expect(repository.delete).toHaveBeenCalledWith('verified-farmer', memory.id);
  });

  it('hides repository diagnostics behind a safe service response', async () => {
    const { handlers, request } = setup({ list: vi.fn(async () => { throw new Error('private database detail'); }) });
    const response = await handlers.list(request('GET'));
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('private database detail');
  });
});
