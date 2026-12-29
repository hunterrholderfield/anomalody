import { housePlan, sanitizePlan } from '../music/plan.js';

export const BRAINS = ['house', 'claude-plan', 'claude-key', 'chatgpt-plan', 'chatgpt-key'];

/** Ask the chosen composer for a score. Everything it returns is cleaned before use. */
export async function compose(brief, brain, opts = {}, signal) {
  if (brain === 'house') return housePlan(brief);
  const [who, how] = brain.split('-');
  let raw;
  if (how === 'plan') raw = await (await import('./cli.js')).compose(brief, { tool: who === 'claude' ? 'claude' : 'codex' }, signal);
  else {
    if (!opts.apiKey) throw new Error(`Add your ${who === 'claude' ? 'Claude' : 'OpenAI'} API key in Composer settings first.`);
    raw = await (await import(who === 'claude' ? './anthropic.js' : './openai.js')).compose(brief, opts, signal);
  }
  return sanitizePlan(raw, brief);
}
