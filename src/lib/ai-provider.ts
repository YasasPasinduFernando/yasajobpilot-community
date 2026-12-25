import { AiProviderKind } from '../types/automation';

export interface AiProviderConfig {
  provider: AiProviderKind;
  baseUrl?: string;
  model?: string;
  apiKey?: string;
  timeoutMs?: number;
}

export interface AiDraftResult {
  provider: AiProviderKind;
  usedFallback: boolean;
  text: string;
  model?: string;
  error?: string;
}

/**
 * Server-side configurable AI provider abstraction.
 *
 * Security rule: API keys must ONLY be supplied via server environment variables
 * (never embedded in frontend JavaScript bundles or committed to Git).
 * Default provider is `none` (deterministic local templates with zero network calls).
 */
export async function generateWithAiProvider(
  config: AiProviderConfig,
  systemPrompt: string,
  userPrompt: string,
  deterministicFallback: string
): Promise<AiDraftResult> {
  if (!config || config.provider === 'none') {
    return {
      provider: 'none',
      usedFallback: false,
      text: deterministicFallback,
      model: 'local-deterministic-template',
    };
  }

  const timeoutMs = config.timeoutMs ?? 15000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    if (config.provider === 'openai_compatible') {
      const baseUrl = (config.baseUrl || 'http://127.0.0.1:11434/v1').replace(/\/+$/, '');
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;

      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          model: config.model || 'llama3.2',
          temperature: 0.3,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      });
      if (!res.ok) throw new Error(`OpenAI-compatible endpoint returned HTTP ${res.status}`);
      const json = (await res.json()) as any;
      const text = json?.choices?.[0]?.message?.content?.trim();
      if (!text) throw new Error('Empty response from OpenAI-compatible provider');
      return { provider: config.provider, usedFallback: false, text, model: config.model || 'llama3.2' };
    }

    if (config.provider === 'gemini') {
      if (!config.apiKey) throw new Error('GEMINI_API_KEY is not configured');
      const model = config.model || 'gemini-2.0-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(config.apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: { temperature: 0.3 },
        }),
      });
      if (!res.ok) throw new Error(`Gemini API returned HTTP ${res.status}`);
      const json = (await res.json()) as any;
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (!text) throw new Error('Empty response from Gemini provider');
      return { provider: config.provider, usedFallback: false, text, model };
    }

    if (config.provider === 'anthropic') {
      if (!config.apiKey) throw new Error('ANTHROPIC_API_KEY is not configured');
      const model = config.model || 'claude-3-5-sonnet-latest';
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': config.apiKey,
          'anthropic-version': '2023-06-01',
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          max_tokens: 1024,
          system: systemPrompt,
          messages: [{ role: 'user', content: userPrompt }],
        }),
      });
      if (!res.ok) throw new Error(`Anthropic API returned HTTP ${res.status}`);
      const json = (await res.json()) as any;
      const text = json?.content?.[0]?.text?.trim();
      if (!text) throw new Error('Empty response from Anthropic provider');
      return { provider: config.provider, usedFallback: false, text, model };
    }

    return {
      provider: 'none',
      usedFallback: true,
      text: deterministicFallback,
      error: `Unsupported AI provider: ${config.provider}`,
    };
  } catch (err) {
    return {
      provider: config.provider,
      usedFallback: true,
      text: deterministicFallback,
      error: (err as Error).message,
    };
  } finally {
    clearTimeout(timer);
  }
}
