import { env } from '../config/env.js';

export interface GeminiGenerateOptions {
  systemInstruction?: string;
  prompt: string;
  temperature?: number;
  maxOutputTokens?: number;
  responseMimeType?: 'text/plain' | 'application/json';
  timeoutMs?: number;
}

export interface GeminiClient {
  isConfigured(): boolean;
  generateText(options: GeminiGenerateOptions): Promise<string>;
}

export class HttpGeminiClient implements GeminiClient {
  constructor(
    private readonly apiKey = env.GEMINI_API_KEY,
    private readonly model = env.GEMINI_MODEL,
  ) {}

  isConfigured(): boolean {
    return Boolean(this.apiKey && this.apiKey.trim().length > 0);
  }

  async generateText(options: GeminiGenerateOptions): Promise<string> {
    if (!this.isConfigured()) {
      throw new Error('GEMINI_API_KEY is not configured');
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent?key=${encodeURIComponent(this.apiKey)}`;

    const body: Record<string, unknown> = {
      contents: [
        {
          role: 'user',
          parts: [{ text: options.prompt }],
        },
      ],
      generationConfig: {
        temperature: options.temperature ?? 0.3,
        maxOutputTokens: options.maxOutputTokens ?? 256,
        ...(options.responseMimeType ? { responseMimeType: options.responseMimeType } : {}),
      },
    };

    if (options.systemInstruction) {
      body.systemInstruction = {
        parts: [{ text: options.systemInstruction }],
      };
    }

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(options.timeoutMs ?? 8000),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new Error(`Gemini API HTTP ${response.status}: ${errorText.slice(0, 200)}`);
    }

    const data = (await response.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{ text?: string }>;
        };
      }>;
    };

    const text = data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? '')
      .join('')
      .trim();

    if (!text) {
      throw new Error('Gemini API returned an empty response');
    }

    return text;
  }
}

let activeGeminiClient: GeminiClient = new HttpGeminiClient();

export function getGeminiClient(): GeminiClient {
  return activeGeminiClient;
}

export function setGeminiClient(client: GeminiClient): void {
  activeGeminiClient = client;
}

export function resetGeminiClient(): void {
  activeGeminiClient = new HttpGeminiClient();
}
