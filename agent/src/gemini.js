import { modelError } from './errors.js';
import { schema, instructions, parseDecision } from './planner-contract.js';

export function geminiPlanner({ apiKey, model, fetcher = fetch }) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(model || '')) throw new Error('Niepoprawna nazwa modelu Gemini.');
  return async ({ input, candidates, failures, attempt }) => {
    const response = await fetcher(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(90000),
      headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: instructions }] },
        contents: [{ role: 'user', parts: [{ text: JSON.stringify({ input, candidates, failures, attempt }) }] }],
        generationConfig: { candidateCount: 1, responseMimeType: 'application/json', responseJsonSchema: schema, maxOutputTokens: 8192 }
      })
    });
    if (!response.ok) throw modelError('LLM_HTTP_ERROR',response.status);
    const body = await response.json();
    const candidate = body.candidates?.[0];
    if(candidate?.finishReason==='MAX_TOKENS')throw modelError('LLM_RESPONSE_TRUNCATED');
    if (body.promptFeedback?.blockReason || body.candidates?.length !== 1 || candidate?.finishReason !== 'STOP') throw modelError('LLM_RESPONSE_BLOCKED');
    const text = candidate.content?.parts?.filter(part => typeof part.text === 'string' && !part.thought).map(part => part.text).join('');
    if (!text) throw modelError('LLM_EMPTY_RESPONSE');
    try { return parseDecision(text); } catch { throw modelError('LLM_INVALID_DECISION'); }
  };
}
