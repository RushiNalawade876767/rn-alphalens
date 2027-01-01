export type ProviderHealth = {
  name: string;
  available: boolean;
  lastSuccessfulUpdate: string | null;
};

export interface MarketDataProvider {
  readonly name: string;
  health(): Promise<ProviderHealth>;
  getHistoricalPrices(symbol: string): Promise<never[]>;
}

export interface FinancialDataProvider {
  readonly name: string;
  health(): Promise<ProviderHealth>;
  getFinancialStatements(symbol: string): Promise<never[]>;
}

export interface CorporateAnnouncementProvider {
  readonly name: string;
  health(): Promise<ProviderHealth>;
  getAnnouncements(symbol: string): Promise<never[]>;
}

export interface ShareholdingProvider {
  readonly name: string;
  health(): Promise<ProviderHealth>;
  getShareholding(symbol: string): Promise<never[]>;
}

export interface LlmProvider {
  readonly name: string;
  complete(prompt: string, context: unknown): Promise<string>;
}

export class UnconfiguredProviderError extends Error {
  constructor(providerName: string) {
    super(`${providerName} is not configured`);
    this.name = "UnconfiguredProviderError";
  }
}

export class OpenAiCompatibleProvider implements LlmProvider {
  readonly name = "OpenAI-compatible";

  async complete(prompt: string, context: unknown): Promise<string> {
    const apiKey = process.env.OPENAI_API_KEY;
    const baseUrl = (process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1").replace(/\/$/, "");
    const model = process.env.OPENAI_MODEL ?? "gpt-4o-mini";
    if (!apiKey) throw new UnconfiguredProviderError(this.name);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30_000);
    try {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          temperature: 0,
          messages: [
            {
              role: "system",
              content:
                "You are RN Research Copilot. Use only the supplied structured context. Never invent figures. Separate verified facts, calculated metrics, estimates, and interpretation. State missing data explicitly. Include an informational financial research disclaimer.",
            },
            {
              role: "user",
              content: JSON.stringify({ prompt, context }),
            },
          ],
        }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const detail = await response.text();
        throw new Error(`LLM provider returned ${response.status}: ${detail.slice(0, 500)}`);
      }
      const payload = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
      const content = payload.choices?.[0]?.message?.content;
      if (!content) throw new Error("LLM provider returned no response content");
      return content;
    } finally {
      clearTimeout(timeout);
    }
  }
}
