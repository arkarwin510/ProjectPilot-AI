import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GeminiProvider } from './gemini.provider';
import {
  AIProviderName,
  LLMChatMessage,
  LLMGenerateOptions,
  LLMProvider,
  LLMResponse,
} from './llm-provider.interface';
import { OpenAIProvider } from './openai.provider';

@Injectable()
export class ProviderRegistryService {
  private readonly logger = new Logger(ProviderRegistryService.name);
  private readonly providers: Map<AIProviderName, LLMProvider>;
  private readonly defaultProvider: AIProviderName;
  private readonly enableFallback: boolean;

  constructor(private readonly config: ConfigService) {
    this.providers = new Map<AIProviderName, LLMProvider>([
      ['gemini', new GeminiProvider(this.config.get<string>('GEMINI_API_KEY'))],
      ['openai', new OpenAIProvider(this.config.get<string>('OPENAI_API_KEY'))],
    ]);
    const configured = (
      this.config.get<string>('DEFAULT_AI_PROVIDER', 'gemini') ?? 'gemini'
    ).toLowerCase();
    this.defaultProvider = configured === 'openai' ? 'openai' : 'gemini';
    this.enableFallback = this.config.get<string>('AI_ENABLE_FALLBACK', 'false') === 'true';
  }

  /** Used in tests to inject deterministic test providers */
  registerProvider(provider: LLMProvider): void {
    this.providers.set(provider.name, provider);
  }

  getStatus() {
    return {
      defaultProvider: this.defaultProvider,
      fallbackEnabled: this.enableFallback,
      providers: {
        gemini: { configured: this.providers.get('gemini')?.isConfigured() ?? false },
        openai: { configured: this.providers.get('openai')?.isConfigured() ?? false },
      },
    };
  }

  resolve(preferred?: string | null): LLMProvider {
    const key = (preferred?.toLowerCase() ?? this.defaultProvider) as AIProviderName;
    const primary = this.providers.get(key) ?? this.providers.get(this.defaultProvider)!;
    if (primary.isConfigured()) return primary;

    if (this.enableFallback) {
      for (const candidate of this.providers.values()) {
        if (candidate.isConfigured()) return candidate;
      }
    }

    throw new ServiceUnavailableException(
      `No live AI provider is configured (requested: "${key}"). Set GEMINI_API_KEY or OPENAI_API_KEY in your environment.`,
    );
  }

  async generateWithRetry(
    messages: LLMChatMessage[],
    opts: LLMGenerateOptions = {},
    preferredProvider?: string | null,
  ): Promise<LLMResponse> {
    const provider = this.resolve(preferredProvider);
    let lastError: unknown;

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await provider.generate(messages, opts);
      } catch (err) {
        lastError = err;
        if (err instanceof ServiceUnavailableException) throw err;
        this.logger.warn(
          `AI provider "${provider.name}" attempt ${attempt + 1} failed: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    throw new ServiceUnavailableException(
      `AI provider "${provider.name}" failed after retry: ${lastError instanceof Error ? lastError.message : 'Unknown error'}`,
    );
  }
}
