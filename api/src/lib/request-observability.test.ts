import { describe, expect, it, vi } from 'vitest';

import { observeApiRequest } from './request-observability';

describe('observeApiRequest', () => {
  it('logs safe timing/status metadata and returns the request correlation ID', async () => {
    const sink = vi.fn();
    const request = new Request('https://example.test/api/v1/agent/investigate?secret=query', {
      method: 'POST',
      headers: { authorization: 'Bearer private-token' },
      body: JSON.stringify({ message: 'private farmer message' }),
    });

    const response = await observeApiRequest(
      'agent.investigate',
      request,
      async () => Response.json({ ok: true }, { status: 200 }),
      sink,
    );

    expect(response.headers.get('x-request-id')).toMatch(/^[0-9a-f-]{36}$/);
    expect(await response.json()).toEqual({ ok: true });
    expect(sink).toHaveBeenCalledWith(expect.objectContaining({
      event: 'api.request.completed',
      requestId: response.headers.get('x-request-id'),
      route: 'agent.investigate',
      method: 'POST',
      statusCode: 200,
      outcome: 'completed',
    }));
    expect(JSON.stringify(sink.mock.calls)).not.toContain('private farmer message');
    expect(JSON.stringify(sink.mock.calls)).not.toContain('private-token');
    expect(JSON.stringify(sink.mock.calls)).not.toContain('secret=query');
  });

  it('returns a safe correlated failure and logs an unhandled error category', async () => {
    const sink = vi.fn();
    const response = await observeApiRequest(
      'speech.transcribe',
      new Request('https://example.test/api/v1/speech/transcribe', { method: 'POST' }),
      async () => { throw new Error('provider secret'); },
      sink,
    );

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: { code: 'internal_error', requestId: response.headers.get('x-request-id') },
    });
    expect(sink).toHaveBeenCalledWith(expect.objectContaining({
      statusCode: 500,
      outcome: 'unhandled_error',
    }));
    expect(JSON.stringify(sink.mock.calls)).not.toContain('provider secret');
  });

  it('does not change the response if the logging sink fails', async () => {
    const response = await observeApiRequest(
      'speech.synthesize',
      new Request('https://example.test/api/v1/speech/synthesize'),
      async () => new Response('audio', { status: 200 }),
      () => { throw new Error('logging unavailable'); },
    );

    expect(response.status).toBe(200);
    expect(await response.text()).toBe('audio');
    expect(response.headers.get('x-request-id')).toBeTruthy();
  });
});
