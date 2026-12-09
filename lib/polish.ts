import { openingOptions } from './memo.ts';
import type { Assessment } from './model.ts';

export async function polish(risk: Assessment, env = process.env, fetcher: typeof fetch = fetch): Promise<string> {
  const options = openingOptions(risk);
  const openaiKey = env.OPENAI_API_KEY?.trim();
  const geminiKey = env.GEMINI_API_KEY?.trim();
  if (!(openaiKey || geminiKey) || options.length === 1) return options[0];

  // The provider selects among approved summaries. Response prose never enters the report.
  const prompt = `Choose the clearest memo opening given these computed facts. Return its zero-based index as plain text. ${JSON.stringify({
    score: risk.score, checked: risk.checked,
    checks: risk.checks.map(({ label, level, figure }) => ({ label, level, figure })),
    options,
  })}`;
  try {
    const model = encodeURIComponent(env.GEMINI_MODEL || 'gemini-2.5-flash');
    const url = openaiKey ? 'https://api.openai.com/v1/chat/completions'
      : `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    const response = await fetcher(url, {
      method: 'POST', signal: AbortSignal.timeout(4_000), redirect: 'error',
      headers: {
        'content-type': 'application/json',
        ...(openaiKey ? { authorization: `Bearer ${openaiKey}` } : { 'x-goog-api-key': geminiKey! }),
      },
      body: JSON.stringify(openaiKey
        ? { model: env.OPENAI_MODEL || 'gpt-4.1-mini', messages: [{ role: 'user', content: prompt }], max_completion_tokens: 16 }
        : { contents: [{ parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens: 32, thinkingConfig: { thinkingBudget: 0 } } }),
    });
    if (response.ok) {
      const data = await response.json();
      const chosen = openaiKey ? data.choices?.[0]?.message?.content : data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (typeof chosen === 'string' && /^\d$/.test(chosen.trim())) return options[Number(chosen.trim())] ?? options[0];
    }
  } catch {
    // The deterministic opening is also used when the provider is unreachable.
  }
  return options[0];
}
