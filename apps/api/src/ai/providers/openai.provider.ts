import { ServiceUnavailableException } from '@nestjs/common';
import {
  estimateCostUsd,
  LLMChatMessage,
  LLMGenerateOptions,
  LLMProvider,
  LLMResponse,
  LLMToolCall,
} from './llm-provider.interface';

export class OpenAIProvider implements LLMProvider {
  readonly name = 'openai' as const;
  private readonly apiKey: string;
  private readonly defaultModel: string;

  constructor(apiKey: string | undefined, defaultModel = 'gpt-4o-mini') {
    this.apiKey = (apiKey ?? '').trim();
    this.defaultModel = defaultModel;
  }

  isConfigured(): boolean {
    return this.apiKey.length > 0;
  }

  async generate(messages: LLMChatMessage[], opts: LLMGenerateOptions = {}): Promise<LLMResponse> {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(
        'OpenAI API key (OPENAI_API_KEY) is not configured on the server.',
      );
    }

    const model = opts.model ?? this.defaultModel;
    const mapped = messages.map((m) => {
      if (m.role === 'tool') {
        return {
          role: 'tool',
          tool_call_id: m.toolCallId ?? 'tool_call',
          content: m.content,
        };
      }
      if (m.role === 'assistant' && m.toolCalls && m.toolCalls.length > 0) {
        return {
          role: 'assistant',
          content: m.content || null,
          tool_calls: m.toolCalls.map((tc) => ({
            id: tc.id,
            type: 'function',
            function: { name: tc.name, arguments: JSON.stringify(tc.arguments) },
          })),
        };
      }
      return { role: m.role, content: m.content };
    });

    const body: Record<string, unknown> = {
      model,
      messages: mapped,
      temperature: opts.temperature ?? 0.2,
      max_tokens: opts.maxOutputTokens ?? 2048,
      ...(opts.jsonMode ? { response_format: { type: 'json_object' } } : {}),
      ...(opts.tools && opts.tools.length > 0
        ? {
            tools: opts.tools.map((t) => ({
              type: 'function',
              function: {
                name: t.name,
                description: t.description,
                parameters: t.parameters,
              },
            })),
          }
        : {}),
    };

    const started = Date.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), opts.timeoutMs ?? 30000);

    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        throw new Error(`OpenAI API HTTP ${res.status}: ${errBody.slice(0, 300)}`);
      }

      const json = (await res.json()) as any;
      const choice = json?.choices?.[0]?.message;
      const toolCalls: LLMToolCall[] = (choice?.tool_calls ?? []).map((tc: any) => {
        let parsed: Record<string, unknown> = {};
        try {
          parsed = JSON.parse(tc.function?.arguments ?? '{}');
        } catch {
          parsed = {};
        }
        return {
          id: String(tc.id),
          name: String(tc.function?.name),
          arguments: parsed,
        };
      });

      const inputTokens = Number(json?.usage?.prompt_tokens ?? 0);
      const outputTokens = Number(json?.usage?.completion_tokens ?? 0);
      return {
        provider: 'openai',
        model,
        text: typeof choice?.content === 'string' ? choice.content : '',
        toolCalls,
        usage: {
          inputTokens,
          outputTokens,
          estimatedCostUsd: estimateCostUsd('openai', model, inputTokens, outputTokens),
          latencyMs: Date.now() - started,
        },
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  async embed(texts: string[]): Promise<{ model: string; vectors: number[][] }> {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException('OPENAI_API_KEY is not configured.');
    }
    const model = 'text-embedding-3-small';
    const res = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({ model, input: texts }),
    });
    if (!res.ok) throw new Error(`OpenAI Embed HTTP ${res.status}`);
    const json = (await res.json()) as any;
    const vectors = (json.data ?? []).map((item: any) => item.embedding as number[]);
    return { model, vectors };
  }
}
