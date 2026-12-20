import { ServiceUnavailableException } from '@nestjs/common';
import {
  estimateCostUsd,
  LLMChatMessage,
  LLMGenerateOptions,
  LLMProvider,
  LLMResponse,
  LLMToolCall,
} from './llm-provider.interface';

export class GeminiProvider implements LLMProvider {
  readonly name = 'gemini' as const;
  private readonly apiKey: string;
  private readonly defaultModel: string;

  constructor(apiKey: string | undefined, defaultModel = 'gemini-2.5-flash') {
    this.apiKey = (apiKey ?? '').trim();
    this.defaultModel = defaultModel;
  }

  isConfigured(): boolean {
    return this.apiKey.length > 0;
  }

  async generate(messages: LLMChatMessage[], opts: LLMGenerateOptions = {}): Promise<LLMResponse> {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(
        'Google Gemini API key (GEMINI_API_KEY) is not configured on the server.',
      );
    }

    const model = opts.model ?? this.defaultModel;
    const systemText = messages
      .filter((m) => m.role === 'system')
      .map((m) => m.content)
      .join('\n\n');

    const contents = messages
      .filter((m) => m.role !== 'system')
      .map((m) => {
        if (m.role === 'tool') {
          return {
            role: 'user',
            parts: [
              {
                functionResponse: {
                  name: m.toolName ?? 'tool',
                  response: { content: m.content },
                },
              },
            ],
          };
        }
        if (m.role === 'assistant' && m.toolCalls && m.toolCalls.length > 0) {
          return {
            role: 'model',
            parts: m.toolCalls.map((tc) => ({
              functionCall: { name: tc.name, args: tc.arguments },
            })),
          };
        }
        return {
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        };
      });

    const body: Record<string, unknown> = {
      contents,
      ...(systemText ? { systemInstruction: { parts: [{ text: systemText }] } } : {}),
      generationConfig: {
        temperature: opts.temperature ?? 0.2,
        maxOutputTokens: opts.maxOutputTokens ?? 2048,
        ...(opts.jsonMode ? { responseMimeType: 'application/json' } : {}),
      },
      ...(opts.tools && opts.tools.length > 0
        ? {
            tools: [
              {
                functionDeclarations: opts.tools.map((t) => ({
                  name: t.name,
                  description: t.description,
                  parameters: t.parameters,
                })),
              },
            ],
          }
        : {}),
    };

    const started = Date.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), opts.timeoutMs ?? 30000);

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(this.apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        throw new Error(`Gemini API HTTP ${res.status}: ${errBody.slice(0, 300)}`);
      }

      const json = (await res.json()) as any;
      const parts = json?.candidates?.[0]?.content?.parts ?? [];
      const text = parts
        .filter((p: any) => typeof p.text === 'string')
        .map((p: any) => p.text)
        .join('');
      const toolCalls: LLMToolCall[] = parts
        .filter((p: any) => p.functionCall)
        .map((p: any, idx: number) => ({
          id: `gem_tc_${Date.now()}_${idx}`,
          name: String(p.functionCall.name),
          arguments: (p.functionCall.args ?? {}) as Record<string, unknown>,
        }));

      const inputTokens = Number(json?.usageMetadata?.promptTokenCount ?? 0);
      const outputTokens = Number(json?.usageMetadata?.candidatesTokenCount ?? 0);
      return {
        provider: 'gemini',
        model,
        text,
        toolCalls,
        usage: {
          inputTokens,
          outputTokens,
          estimatedCostUsd: estimateCostUsd('gemini', model, inputTokens, outputTokens),
          latencyMs: Date.now() - started,
        },
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  async embed(texts: string[]): Promise<{ model: string; vectors: number[][] }> {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException('GEMINI_API_KEY is not configured.');
    }
    const model = 'text-embedding-004';
    const vectors: number[][] = [];
    for (const text of texts) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:embedContent?key=${encodeURIComponent(this.apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: { parts: [{ text }] } }),
      });
      if (!res.ok) throw new Error(`Gemini Embed HTTP ${res.status}`);
      const json = (await res.json()) as any;
      vectors.push(json.embedding?.values ?? []);
    }
    return { model, vectors };
  }
}
