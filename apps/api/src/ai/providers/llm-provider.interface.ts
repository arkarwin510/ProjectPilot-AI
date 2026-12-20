export type AIProviderName = 'gemini' | 'openai';

export interface LLMChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  toolCallId?: string;
  toolName?: string;
  toolCalls?: LLMToolCall[];
}

export interface LLMToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface LLMToolSpec {
  name: string;
  description: string;
  parameters: Record<string, unknown>; // JSON Schema object
}

export interface LLMGenerateOptions {
  model?: string;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
  jsonMode?: boolean;
  tools?: LLMToolSpec[];
}

export interface LLMUsage {
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  latencyMs: number;
}

export interface LLMResponse {
  provider: AIProviderName;
  model: string;
  text: string;
  toolCalls: LLMToolCall[];
  usage: LLMUsage;
}

export interface LLMProvider {
  readonly name: AIProviderName;
  isConfigured(): boolean;
  generate(messages: LLMChatMessage[], opts?: LLMGenerateOptions): Promise<LLMResponse>;
  embed?(texts: string[]): Promise<{ model: string; vectors: number[][] }>;
}

/**
 * Rough token pricing table (USD per 1M tokens) for telemetry/budget tracking.
 */
export function estimateCostUsd(
  provider: AIProviderName,
  model: string,
  inputTokens: number,
  outputTokens: number,
): number {
  const rates: Record<string, [number, number]> = {
    'gemini-2.0-flash': [0.1, 0.4],
    'gemini-2.5-flash': [0.15, 0.6],
    'gpt-4o-mini': [0.15, 0.6],
    'gpt-4o': [2.5, 10.0],
  };
  const [inRate, outRate] = rates[model] ?? (provider === 'gemini' ? [0.15, 0.6] : [0.15, 0.6]);
  return Number(((inputTokens * inRate + outputTokens * outRate) / 1_000_000).toFixed(6));
}
