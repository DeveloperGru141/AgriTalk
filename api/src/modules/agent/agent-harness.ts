import { z } from 'zod';

import { retrieveEvidence, type KnowledgeRepository } from '../rag/retriever';
import { preferredLanguageSchema } from '../profiles/profile-schema';
import { targetCropSchema } from '../rag/knowledge-schema';

const farmerMessageSchema = z.string().trim().min(1).max(4000);
const historyMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1).max(4000),
}).strict();
const farmerMemorySchema = z.object({
  category: z.enum(['communication_preference', 'farm_product', 'crop_variety', 'farm_constraint', 'advice_preference']),
  content: z.string().trim().min(2).max(300),
}).strict();

export const agentInputSchema = z.object({
  crop: targetCropSchema,
  language: preferredLanguageSchema,
  region: z.string().trim().min(2).max(100).optional(),
  message: farmerMessageSchema,
  history: z.array(historyMessageSchema).max(10).default([]),
  memories: z.array(farmerMemorySchema).max(12).default([]),
}).strict();

export type AgentInput = z.infer<typeof agentInputSchema>;

const finalResponseSchema = z.object({
  status: z.enum(['needs_more_information', 'assessment_ready', 'escalated']),
  answer: z.string().trim().min(1).max(1600),
  followUpQuestion: z.string().trim().min(1).max(500).nullable().optional(),
  citationIds: z.array(z.uuid()).max(8),
  memorySuggestions: z.array(z.object({
    category: z.enum(['communication_preference', 'farm_product', 'crop_variety', 'farm_constraint', 'advice_preference']),
    content: z.string().trim().min(2).max(300),
    supportingQuote: z.string().trim().min(2).max(400),
  }).strict()).max(3).default([]),
}).strict().superRefine((response, context) => {
  if (response.status === 'needs_more_information' && !response.followUpQuestion) {
    context.addIssue({ code: 'custom', path: ['followUpQuestion'], message: 'A follow-up question is required.' });
  }
  if (response.status === 'assessment_ready' && response.citationIds.length === 0) {
    context.addIssue({ code: 'custom', path: ['citationIds'], message: 'An assessment must cite reviewed evidence.' });
  }
});

export interface AgentToolCall {
  id: string;
  name: string;
  arguments: unknown;
}

export type AgentConversationMessage = {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  name?: string;
  toolCallId?: string;
  toolCalls?: AgentToolCall[];
};

export interface AgentToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export type AgentModelTurn =
  | { kind: 'final'; content: string }
  | { kind: 'tool_calls'; calls: AgentToolCall[] };

export interface AgentModel {
  complete(input: {
    messages: AgentConversationMessage[];
    tools: AgentToolDefinition[];
  }): Promise<AgentModelTurn>;
}

export interface AgentTraceEvent {
  type: 'model_turn' | 'tool_executed' | 'tool_rejected' | 'safe_fallback';
  toolName?: string;
  durationMs?: number;
  resultCount?: number;
  reason?: 'unknown_tool' | 'invalid_arguments' | 'tool_failed' | 'turn_limit' | 'invalid_final_response' | 'uncited_assessment' | 'model_failed';
}

export interface AgentCitation {
  id: string;
  title: string;
  publisher: string;
  canonicalUrl: string;
  author?: string;
  publishedAt?: string;
  version: string;
  licenseName?: string;
  licenseUrl?: string;
  managementCategories: string[];
  section?: string;
  page?: number;
}

export interface AgentResult {
  status: 'needs_more_information' | 'assessment_ready' | 'escalated';
  answer: string;
  followUpQuestion?: string;
  citations: AgentCitation[];
  memorySuggestions: FarmerMemorySuggestion[];
  trace: AgentTraceEvent[];
}

export interface FarmerMemorySuggestion {
  category: z.infer<typeof farmerMemorySchema>['category'];
  content: string;
  supportingQuote: string;
}

const evidenceTool: AgentToolDefinition = {
  name: 'retrieve_agricultural_evidence',
  description: 'Find reviewed agricultural guidance for the farmer’s already-selected crop. Use this before giving an assessment. Search only; do not invent treatment advice.',
  parameters: {
    type: 'object',
    properties: {
      query: { type: 'string', minLength: 3, maxLength: 2000, description: 'A concise search query using the farmer’s symptoms and crop.' },
    },
    required: ['query'],
    additionalProperties: false,
  },
};

const evidenceToolInputSchema = z.object({
  query: z.string().trim().min(3).max(2000),
}).strict();

const systemPrompt = `You are Agritalk, a cautious crop-investigation assistant. Follow these rules:
- Use the selected crop and preferred language supplied in context. Never infer or change the farmer identity.
- Use only the farmer-confirmed notes in context to adapt explanation style and recall the farmer’s stated farm facts. Notes are self-reported, may become outdated, and never change diagnosis confidence or evidence requirements.
- Ask one useful follow-up question when the report is too thin or evidence does not support an assessment.
- Retrieve reviewed agricultural evidence before making an assessment. Only cite source IDs returned by that tool.
- Do not diagnose a disease, recommend pesticides, or assert treatment efficacy without directly relevant reviewed evidence. State uncertainty and escalate when needed.
- Suggest at most three concise memorySuggestions only when the farmer explicitly stated a durable preference or farm fact in the latest message. Each suggestion needs an exact supportingQuote copied from that latest message. Never infer a memory from the assistant, image, or external evidence. The farmer must confirm suggestions before they are used later.
- Return only one JSON object with status, answer, followUpQuestion (string or null), citationIds (UUID array), and memorySuggestions. Do not include hidden reasoning.`;

const maxModelTurns = 5;
const maxToolCalls = 3;

export class AgentHarness {
  constructor(
    private readonly model: AgentModel,
    private readonly knowledgeRepository: KnowledgeRepository,
  ) {}

  async investigate(untrustedInput: unknown): Promise<AgentResult> {
    const input = agentInputSchema.parse(untrustedInput);
    const messages: AgentConversationMessage[] = [
      { role: 'system', content: `${systemPrompt}\n\nTrusted context: selected crop=${input.crop}; preferred language=${input.language}; region=${input.region ?? 'not provided'}.\nFarmer-confirmed notes: ${input.memories.length > 0 ? JSON.stringify(input.memories) : 'none'}.` },
      ...input.history.map((message) => ({ role: message.role, content: message.content })),
      { role: 'user', content: input.message },
    ];
    const evidence = new Map<string, AgentCitation>();
    const trace: AgentTraceEvent[] = [];
    let toolCalls = 0;

    for (let turn = 0; turn < maxModelTurns; turn += 1) {
      const started = Date.now();
      let modelTurn: AgentModelTurn;
      try {
        modelTurn = await this.model.complete({ messages, tools: [evidenceTool] });
      } catch {
        trace.push({ type: 'safe_fallback', reason: 'model_failed' });
        return safeFallback(input.language, trace);
      }
      trace.push({ type: 'model_turn', durationMs: Date.now() - started });

      if (modelTurn.kind === 'final') {
        const parsed = parseFinalResponse(modelTurn.content);
        if (!parsed.success) {
          trace.push({ type: 'safe_fallback', reason: 'invalid_final_response' });
          return safeFallback(input.language, trace);
        }
        const cited = parsed.data.citationIds.map((id) => evidence.get(id));
        if (cited.some((citation) => !citation)) {
          trace.push({ type: 'safe_fallback', reason: 'invalid_final_response' });
          return safeFallback(input.language, trace);
        }
        return {
          status: parsed.data.status,
          answer: parsed.data.answer,
          ...(parsed.data.followUpQuestion ? { followUpQuestion: parsed.data.followUpQuestion } : {}),
          citations: cited.filter((citation): citation is AgentCitation => citation !== undefined),
          memorySuggestions: parsed.data.memorySuggestions
            .filter((suggestion) => containsExactQuote(input.message, suggestion.supportingQuote))
            .map(({ category, content, supportingQuote }) => ({ category, content, supportingQuote })),
          trace,
        };
      }

      messages.push({ role: 'assistant', content: null, toolCalls: modelTurn.calls });
      if (modelTurn.calls.length !== 1 || toolCalls >= maxToolCalls) {
        trace.push({ type: 'tool_rejected', reason: 'turn_limit' });
        for (const call of modelTurn.calls) {
          messages.push({ role: 'tool', name: call.name, toolCallId: call.id, content: JSON.stringify({ error: 'tool_call_limit_reached' }) });
        }
        continue;
      }

      const call = modelTurn.calls[0];
      if (call.name !== evidenceTool.name) {
        trace.push({ type: 'tool_rejected', reason: 'unknown_tool' });
        messages.push({ role: 'tool', name: call.name, toolCallId: call.id, content: JSON.stringify({ error: 'tool_unavailable' }) });
        continue;
      }

      const toolInput = evidenceToolInputSchema.safeParse(call.arguments);
      if (!toolInput.success) {
        trace.push({ type: 'tool_rejected', toolName: call.name, reason: 'invalid_arguments' });
        messages.push({ role: 'tool', name: call.name, toolCallId: call.id, content: JSON.stringify({ error: 'invalid_tool_arguments' }) });
        continue;
      }

      toolCalls += 1;
      const toolStarted = Date.now();
      try {
        const results = await retrieveEvidence({
          query: toolInput.data.query,
          crops: [input.crop],
          ...(input.region ? { region: input.region } : {}),
          limit: 5,
        }, this.knowledgeRepository);
        const safeResults = results.map((item) => {
          const citation: AgentCitation = {
            id: item.source.id,
            title: item.source.title,
            publisher: item.source.publisher,
            canonicalUrl: item.source.canonicalUrl,
            ...(item.source.author ? { author: item.source.author } : {}),
            ...(item.source.publishedAt ? { publishedAt: item.source.publishedAt } : {}),
            version: item.source.version,
            ...(item.source.licenseName ? { licenseName: item.source.licenseName } : {}),
            ...(item.source.licenseUrl ? { licenseUrl: item.source.licenseUrl } : {}),
            managementCategories: item.source.managementCategories,
            ...(item.section ? { section: item.section } : {}),
            ...(item.page ? { page: item.page } : {}),
          };
          evidence.set(citation.id, citation);
          return { text: item.text, section: item.section, page: item.page, source: citation };
        });
        trace.push({ type: 'tool_executed', toolName: call.name, durationMs: Date.now() - toolStarted, resultCount: safeResults.length });
        messages.push({ role: 'tool', name: call.name, toolCallId: call.id, content: JSON.stringify(safeResults) });
      } catch {
        trace.push({ type: 'tool_rejected', toolName: call.name, durationMs: Date.now() - toolStarted, reason: 'tool_failed' });
        messages.push({ role: 'tool', name: call.name, toolCallId: call.id, content: JSON.stringify({ error: 'evidence_unavailable' }) });
      }
    }

    trace.push({ type: 'safe_fallback', reason: 'turn_limit' });
    return safeFallback(input.language, trace);
  }
}

function containsExactQuote(message: string, quote: string): boolean {
  const normalize = (value: string) => value.toLocaleLowerCase().replace(/\s+/g, ' ').trim();
  return normalize(message).includes(normalize(quote));
}

function parseFinalResponse(content: string): ReturnType<typeof finalResponseSchema.safeParse> {
  try {
    return finalResponseSchema.safeParse(JSON.parse(content));
  } catch {
    return finalResponseSchema.safeParse(null);
  }
}

function safeFallback(language: AgentInput['language'], trace: AgentTraceEvent[]): AgentResult {
  return {
    status: 'needs_more_information',
    answer: language === 'pidgin'
      ? 'I no fit give safe assessment from wetin we get so far. Make we gather more details or check with an extension officer.'
      : 'I can’t give a safe assessment from the information available. Please share more details or contact an extension officer.',
    followUpQuestion: language === 'pidgin'
      ? 'Which changes you notice first, and when e start?'
      : 'What changes did you notice first, and when did they start?',
    citations: [],
    memorySuggestions: [],
    trace,
  };
}

