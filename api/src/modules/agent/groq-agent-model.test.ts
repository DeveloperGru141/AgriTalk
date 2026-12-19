import { describe, expect, it, vi } from 'vitest';

import { GroqAgentModel, GroqAgentProviderError } from './groq-agent-model';

describe('GroqAgentModel', () => {
  it('sends authorized requests to the configured Groq model and parses tool calls', async () => {
    const fetcher = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      expect(body.model).toBe('openai/gpt-oss-120b');
      expect(body.tools[0].function.name).toBe('retrieve_agricultural_evidence');
      expect(body.parallel_tool_calls).toBe(false);
      expect(new Headers(init?.headers).get('authorization')).toBe('Bearer test-secret');
      return Response.json({ choices: [{ message: { tool_calls: [{
        id: 'call-1',
        function: { name: 'retrieve_agricultural_evidence', arguments: '{"query":"maize leaf spots"}' },
      }] } }] });
    });
    const model = new GroqAgentModel('test-secret', undefined, fetcher);

    await expect(model.complete({ messages: [{ role: 'user', content: 'Help with maize.' }], tools: [{
      name: 'retrieve_agricultural_evidence', description: 'Search evidence',
      parameters: { type: 'object', properties: { query: { type: 'string' } } },
    }] })).resolves.toEqual({ kind: 'tool_calls', calls: [{
      id: 'call-1', name: 'retrieve_agricultural_evidence', arguments: { query: 'maize leaf spots' },
    }] });
  });

  it('parses final text and maps provider errors without exposing provider response bodies', async () => {
    const finalFetcher = vi.fn(async () => Response.json({ choices: [{ message: { content: '{"status":"needs_more_information"}' } }] }));
    await expect(new GroqAgentModel('test-secret', 'openai/gpt-oss-120b', finalFetcher).complete({ messages: [], tools: [] }))
      .resolves.toEqual({ kind: 'final', content: '{"status":"needs_more_information"}' });

    const failedFetcher = vi.fn(async () => new Response('private provider detail', { status: 401 }));
    await expect(new GroqAgentModel('test-secret', 'openai/gpt-oss-120b', failedFetcher).complete({ messages: [], tools: [] }))
      .rejects.toBeInstanceOf(GroqAgentProviderError);
    await expect(new GroqAgentModel('test-secret', 'openai/gpt-oss-120b', failedFetcher).complete({ messages: [], tools: [] }))
      .rejects.not.toThrow('private provider detail');
  });
});
