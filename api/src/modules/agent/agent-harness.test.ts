import { describe, expect, it, vi } from 'vitest';

import type { AgentConversationMessage, AgentModel, AgentModelTurn } from './agent-harness';
import { AgentHarness } from './agent-harness';

const sourceId = '0a6fabbb-1d12-4d73-80bb-013dd79fd021';

function approvedEvidence() {
  return {
    chunk: {
      id: '68f2ee85-53c0-4dad-aeb3-59a22606a7ef',
      sourceId,
      text: 'Use field inspection and compare symptoms across several plants before deciding next steps.',
      section: 'Field inspection',
      page: 3,
      crops: ['maize'],
      conditions: ['leaf symptoms'],
      regions: ['Oyo'],
    },
    source: {
      id: sourceId,
      title: 'Reviewed Maize Field Guide',
      publisher: 'Agricultural Extension Service',
      canonicalUrl: 'https://example.org/maize-guide',
      retrievedAt: '2026-12-18T10:00:00.000Z',
      crops: ['maize'],
      conditions: ['leaf symptoms'],
      regions: ['Oyo'],
      reuseStatus: 'open',
      reviewStatus: 'approved',
      licenseName: 'CC BY 4.0',
      reuseEvidence: 'https://creativecommons.org/licenses/by/4.0/',
      reviewedBy: 'Agronomist Reviewer',
      reviewedAt: '2026-12-18T10:00:00.000Z',
    },
  };
}

function sequenceModel(turns: AgentModelTurn[]): AgentModel {
  let index = 0;
  return {
    complete: vi.fn(async () => turns[Math.min(index++, turns.length - 1)]),
  };
}

const retrieveCall: AgentModelTurn = {
  kind: 'tool_calls',
  calls: [{ id: 'call-evidence', name: 'retrieve_agricultural_evidence', arguments: { query: 'yellow leaves on maize' } }],
};

describe('AgentHarness', () => {
  it('uses only reviewed evidence for assessments and binds retrieval to trusted crop and region', async () => {
    const model = sequenceModel([
      retrieveCall,
      { kind: 'final', content: JSON.stringify({
        status: 'assessment_ready',
        answer: 'Check several plants and compare the pattern before choosing a response.',
        followUpQuestion: null,
        citationIds: [sourceId],
      }) },
    ]);
    const repository = { search: vi.fn(async () => [approvedEvidence()]) };
    const harness = new AgentHarness(model, repository);

    const result = await harness.investigate({
      crop: 'maize', language: 'english', region: 'Oyo', message: 'My maize leaves are turning yellow.',
    });

    expect(repository.search).toHaveBeenCalledWith({ query: 'yellow leaves on maize', crops: ['maize'], region: 'Oyo', limit: 5 });
    expect(result.status).toBe('assessment_ready');
    expect(result.citations).toEqual([{
      id: sourceId,
      title: 'Reviewed Maize Field Guide',
      publisher: 'Agricultural Extension Service',
      canonicalUrl: 'https://example.org/maize-guide',
      version: '1',
      licenseName: 'CC BY 4.0',
      managementCategories: [],
      section: 'Field inspection',
      page: 3,
    }]);
    expect(result.trace.map((event) => event.type)).toEqual(['model_turn', 'tool_executed', 'model_turn']);
    expect(JSON.stringify(result.trace)).not.toContain('yellow leaves on maize');
  });

  it('falls back safely when the model provides an uncited assessment', async () => {
    const model = sequenceModel([{
      kind: 'final',
      content: JSON.stringify({ status: 'assessment_ready', answer: 'This is a disease.', citationIds: [] }),
    }]);
    const repository = { search: vi.fn(async () => []) };

    const result = await new AgentHarness(model, repository).investigate({
      crop: 'cassava', language: 'pidgin', message: 'My cassava leaves look strange.',
    });

    expect(repository.search).not.toHaveBeenCalled();
    expect(result.status).toBe('needs_more_information');
    expect(result.citations).toEqual([]);
    expect(result.trace.at(-1)).toEqual({ type: 'safe_fallback', reason: 'invalid_final_response' });
  });

  it('rejects extra response fields such as unvalidated internal reasoning', async () => {
    const model = sequenceModel([{
      kind: 'final',
      content: JSON.stringify({
        status: 'needs_more_information', answer: 'Please add details.',
        followUpQuestion: 'When did it start?', citationIds: [], chainOfThought: 'private reasoning',
      }),
    }]);
    const result = await new AgentHarness(model, { search: vi.fn(async () => []) }).investigate({
      crop: 'maize', language: 'english', message: 'My maize leaves are yellow.',
    });
    expect(result.status).toBe('needs_more_information');
    expect(JSON.stringify(result)).not.toContain('private reasoning');
    expect(result.trace.at(-1)).toEqual({ type: 'safe_fallback', reason: 'invalid_final_response' });
  });

  it('does not execute an unknown model-requested tool', async () => {
    const model = sequenceModel([
      { kind: 'tool_calls', calls: [{ id: 'call-unknown', name: 'delete_farmer_data', arguments: {} }] },
      { kind: 'final', content: JSON.stringify({ status: 'needs_more_information', answer: 'Please share more detail.', followUpQuestion: 'When did this start?', citationIds: [] }) },
    ]);
    const repository = { search: vi.fn(async () => [approvedEvidence()]) };

    const result = await new AgentHarness(model, repository).investigate({
      crop: 'maize', language: 'english', message: 'What is wrong with this crop?',
    });

    expect(repository.search).not.toHaveBeenCalled();
    expect(result.status).toBe('needs_more_information');
    expect(result.trace).toContainEqual({ type: 'tool_rejected', reason: 'unknown_tool' });
  });

  it('limits tool loops and never returns a diagnosis after the limit', async () => {
    const repeated = () => ({
      kind: 'tool_calls' as const,
      calls: [{ id: `call-${Math.random()}`, name: 'retrieve_agricultural_evidence', arguments: { query: 'maize leaves changing color' } }],
    });
    const model = { complete: vi.fn(async () => repeated()) };
    const repository = { search: vi.fn(async () => []) };

    const result = await new AgentHarness(model, repository).investigate({
      crop: 'maize', language: 'english', message: 'Please help with my maize crop.',
    });

    expect(model.complete).toHaveBeenCalledTimes(5);
    expect(repository.search).toHaveBeenCalledTimes(3);
    expect(result.status).toBe('needs_more_information');
    expect(result.trace.at(-1)).toEqual({ type: 'safe_fallback', reason: 'turn_limit' });
  });

  it('rejects malformed agent input before invoking the model', async () => {
    const model = { complete: vi.fn(async () => ({ kind: 'final' as const, content: '{}' })) };
    const harness = new AgentHarness(model, { search: vi.fn(async () => []) });

    await expect(harness.investigate({ crop: 'unsupported', language: 'english', message: 'Help.' })).rejects.toThrow();
    expect(model.complete).not.toHaveBeenCalled();
  });

  it('returns a safe localized response when the model provider fails', async () => {
    const model = { complete: vi.fn(async () => { throw new Error('provider diagnostics'); }) };
    const repository = { search: vi.fn(async () => []) };
    const result = await new AgentHarness(model, repository).investigate({
      crop: 'cassava', language: 'pidgin', message: 'My cassava leaves dey curl.',
    });

    expect(result.status).toBe('needs_more_information');
    expect(result.answer).toContain('I no fit give safe assessment');
    expect(result.trace).toEqual([{ type: 'safe_fallback', reason: 'model_failed' }]);
    expect(JSON.stringify(result)).not.toContain('provider diagnostics');
  });

  it('accepts only memory notes directly supported by an exact farmer quote', async () => {
    const model = sequenceModel([{
      kind: 'final', content: JSON.stringify({
        status: 'needs_more_information', answer: 'I go keep am short.', followUpQuestion: 'Which pepper variety?',
        citationIds: [], memorySuggestions: [
          { category: 'farm_product', content: 'Grows pepper for sale', supportingQuote: 'I grow pepper for sale' },
          { category: 'communication_preference', content: 'Prefers short replies', supportingQuote: 'I prefer short replies' },
        ],
      }),
    }]);
    const result = await new AgentHarness(model, { search: vi.fn(async () => []) }).investigate({
      crop: 'pepper', language: 'pidgin', message: 'I grow pepper for sale. I prefer short replies.',
    });
    expect(result.memorySuggestions).toEqual([
      { category: 'farm_product', content: 'Grows pepper for sale', supportingQuote: 'I grow pepper for sale' },
      { category: 'communication_preference', content: 'Prefers short replies', supportingQuote: 'I prefer short replies' },
    ]);
  });

  it('completes every rejected parallel tool call in the provider conversation', async () => {
    const model = sequenceModel([
      { kind: 'tool_calls', calls: [
        { id: 'call-1', name: 'retrieve_agricultural_evidence', arguments: { query: 'maize leaves' } },
        { id: 'call-2', name: 'retrieve_agricultural_evidence', arguments: { query: 'maize stems' } },
      ] },
      { kind: 'final', content: JSON.stringify({
        status: 'needs_more_information', answer: 'Please share another detail.',
        followUpQuestion: 'What changed first?', citationIds: [],
      }) },
    ]);
    const repository = { search: vi.fn(async () => []) };
    const result = await new AgentHarness(model, repository).investigate({
      crop: 'maize', language: 'english', message: 'My maize leaves look different.',
    });
    const secondTurn = (model.complete as ReturnType<typeof vi.fn>).mock.calls[1]?.[0];

    expect(result.status).toBe('needs_more_information');
    expect(repository.search).not.toHaveBeenCalled();
    expect(secondTurn?.messages.filter((message: AgentConversationMessage) => message.role === 'tool')).toHaveLength(2);
  });
});
