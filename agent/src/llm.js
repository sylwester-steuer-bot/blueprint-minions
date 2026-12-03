import { openAIPlanner } from './openai.js';
import { geminiPlanner } from './gemini.js';

export function resolveLLMConfig(env) {
  const preference = (env.LLM_PROVIDER || 'auto').trim().toLowerCase();
  if (!['auto', 'openai', 'gemini'].includes(preference)) throw new Error('LLM_PROVIDER musi mieć wartość auto, openai lub gemini.');
  const keys = { openai: (env.OPENAI_API_KEY || '').trim(), gemini: (env.GEMINI_API_KEY || '').trim() };
  const available = Object.keys(keys).filter(provider => keys[provider]);
  let provider = preference;
  if (preference === 'auto') {
    if (!available.length) throw new Error('Uzupełnij OPENAI_API_KEY lub GEMINI_API_KEY w agent/.env.');
    if (available.length > 1) throw new Error('Podano oba klucze. Ustaw LLM_PROVIDER=openai lub LLM_PROVIDER=gemini.');
    provider = available[0];
  }
  if (!keys[provider]) throw new Error(provider === 'openai' ? 'Brak OPENAI_API_KEY dla wybranego dostawcy.' : 'Brak GEMINI_API_KEY dla wybranego dostawcy.');
  const model = (provider === 'openai' ? env.OPENAI_MODEL || 'gpt-4.1-mini' : env.GEMINI_MODEL || 'gemini-3.8-flash').trim();
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(model)) throw new Error('Niepoprawna nazwa modelu wybranego dostawcy.');
  return { provider, model, apiKey: keys[provider] };
}

export function llmStatus(env) {
  try { const { provider, model } = resolveLLMConfig(env); return { configured: true, provider, model }; }
  catch (error) { return { configured: false, error: error.message }; }
}

export function createLLMPlanner(env, options = {}) {
  const { provider, model, apiKey } = resolveLLMConfig(env);
  const factory = provider === 'gemini' ? geminiPlanner : openAIPlanner;
  return { provider, model, planner: factory({ apiKey, model, ...options }) };
}
