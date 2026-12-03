import { modelError } from './errors.js';
import { schema, instructions, parseDecision } from './planner-contract.js';

export function openAIPlanner({ apiKey, model, fetcher = fetch }) {
  return async ({ input, candidates, failures, attempt }) => {
    const response = await fetcher('https://api.openai.com/v1/responses', {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(90000),
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, store: false,
        instructions,
        input: JSON.stringify({ input, candidates, failures, attempt }),
        text: { format: { type: 'json_schema', name: 'typo_decision', strict: true, schema } }
      })
    });
    if (!response.ok) throw modelError('LLM_HTTP_ERROR',response.status);
    const body = await response.json();
    if (body.status !== 'completed') throw modelError(body.incomplete_details?.reason==='max_output_tokens'?'LLM_RESPONSE_TRUNCATED':'LLM_RESPONSE_BLOCKED');
    const text = body.output?.flatMap(o => o.content || []).filter(c => c.type === 'output_text').map(c => c.text).join('');
    if (!text) throw modelError('LLM_EMPTY_RESPONSE');
    try { return parseDecision(text); } catch { throw modelError('LLM_INVALID_DECISION'); }
  };
}
