import type {
  AgentConversationMessage,
  AgentModel,
  AgentModelTurn,
  AgentToolDefinition,
  AgentToolCall,
} from './agent-harness';

interface GroqChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
      tool_calls?: Array<{
        id?: string;
        function?: { name?: string; arguments?: string };
      }>;
    };
  }>;
}

interface GroqToolCall {
  id?: string;
  function?: { name?: string; arguments?: string };
}

export class GroqAgentModel implements AgentModel {
  constructor(
    private readonly apiKey: string,
    private readonly model = 'openai/gpt-oss-120b',
    private readonly fetcher: typeof fetch = fetch,
    private readonly timeoutMs = 30_000,
  ) {}

  async complete(input: {
    messages: AgentConversationMessage[];
    tools: AgentToolDefinition[];
  }): Promise<AgentModelTurn> {
    const response = await this.fetcher('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${this.apiKey}`,
        'content-type': 'application/json',
      },
      signal: AbortSignal.timeout(this.timeoutMs),
      body: JSON.stringify({
        model: this.model,
        temperature: 0.2,
        max_completion_tokens: 1200,
        messages: input.messages.map(toGroqMessage),
        tools: input.tools.map((tool) => ({
          type: 'function',
          function: {
            name: tool.name,
            description: tool.description,
            parameters: tool.parameters,
            strict: true,
          },
        })),
        tool_choice: 'auto',
        parallel_tool_calls: false,
      }),
    });

    if (!response.ok) throw new GroqAgentProviderError(response.status);
    const payload = (await response.json()) as GroqChatCompletionResponse;
    const message = payload.choices?.[0]?.message;
    if (!message) throw new GroqAgentProviderError(502);

    const calls = message.tool_calls?.map(parseToolCall) ?? [];
    if (calls.length > 0) return { kind: 'tool_calls', calls };
    if (typeof message.content === 'string' && message.content.length > 0) {
      return { kind: 'final', content: message.content };
    }
    throw new GroqAgentProviderError(502);
  }
}

export class GroqAgentProviderError extends Error {
  constructor(readonly providerStatus: number) {
    super('The language model provider could not complete the request.');
    this.name = 'GroqAgentProviderError';
  }
}

function parseToolCall(call: GroqToolCall): AgentToolCall {
  if (!call.id || !call.function?.name || !call.function.arguments) {
    throw new GroqAgentProviderError(502);
  }
  let args: unknown;
  try {
    args = JSON.parse(call.function.arguments);
  } catch {
    args = null;
  }
  return { id: call.id, name: call.function.name, arguments: args };
}

function toGroqMessage(message: AgentConversationMessage): Record<string, unknown> {
  if (message.role === 'tool') {
    return { role: 'tool', tool_call_id: message.toolCallId, name: message.name, content: message.content };
  }
  if (message.role === 'assistant' && message.toolCalls) {
    return {
      role: 'assistant',
      content: message.content,
      tool_calls: message.toolCalls.map((call) => ({
        id: call.id,
        type: 'function',
        function: { name: call.name, arguments: JSON.stringify(call.arguments) },
      })),
    };
  }
  return { role: message.role, content: message.content };
}
