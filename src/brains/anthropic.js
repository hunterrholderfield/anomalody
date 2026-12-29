import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { PlanSchema } from '../music/schema.js';
import { SYSTEM, brief2prompt } from './prompt.js';

export const DEFAULT_MODEL = 'claude-opus-5-6';

export async function compose(brief, { apiKey, model, baseURL }, signal) {
  const client = new Anthropic({ apiKey, baseURL });
  try {
    const stream = client.beta.messages.stream({
      model: model || DEFAULT_MODEL, max_tokens: 64000, system: SYSTEM,
      messages: [{ role: 'user', content: brief2prompt(brief) }],
      output_config: { effort: 'medium', format: betaZodOutputFormat(PlanSchema) },
      // If a safety check declines the request, the API retries it on a fallback model by itself.
      ...(!model || model === DEFAULT_MODEL ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } : {}),
    }, { signal });
    const msg = await stream.finalMessage();
    if (msg.stop_reason === 'refusal') throw new Error('Claude declined this brief. Try describing the music differently.');
    if (msg.stop_reason === 'max_tokens') throw new Error('The score ran too long to finish. Try a shorter set.');
    if (msg.stop_reason !== 'end_turn') throw new Error(`Claude stopped early (${msg.stop_reason}). Try again.`);
    if (msg.parsed_output) return msg.parsed_output;
    throw new Error('Claude sent back an empty score. Try again.');
  } catch (e) {
    if (signal?.aborted) throw new Error('Stopped');
    if (e instanceof Anthropic.AuthenticationError) throw new Error('Claude did not accept that API key. Check it in Composer settings.');
    if (e instanceof Anthropic.PermissionDeniedError) throw new Error('That Claude API key is not allowed to use this model.');
    if (e instanceof Anthropic.NotFoundError) throw new Error('Claude does not know that model name. Clear the model box to use the default.');
    if (e instanceof Anthropic.RateLimitError) throw new Error('Claude is rate limiting this key. Wait a minute and try again.');
    if (e instanceof Anthropic.APIConnectionError) throw new Error('Could not reach Claude. Check your internet connection.');
    if (e instanceof Anthropic.APIError) throw new Error(`Claude returned an error (${e.status ?? 'unknown'}): ${e.message}`);
    throw e;
  }
}
