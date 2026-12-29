import OpenAI from 'openai';
import { zodTextFormat } from 'openai/helpers/zod';
import { PlanSchema } from '../music/schema.js';
import { SYSTEM, brief2prompt } from './prompt.js';

export const DEFAULT_MODEL = 'gpt-6.3-astra';

export async function compose(brief, { apiKey, model, baseURL }, signal) {
  const client = new OpenAI({ apiKey, baseURL, timeout: 15 * 60 * 1000 });
  try {
    const res = await client.responses.parse({ model: model || DEFAULT_MODEL, instructions: SYSTEM, input: brief2prompt(brief), text: { format: zodTextFormat(PlanSchema, 'set_plan') }, store: false }, { signal });
    if (res.output_parsed) return res.output_parsed;
    if (res.incomplete_details?.reason === 'max_output_tokens') throw new Error('The score ran too long to finish. Try a shorter set.');
    throw new Error('ChatGPT declined this brief or sent back an empty score. Try describing the music differently.');
  } catch (e) {
    if (signal?.aborted) throw new Error('Stopped');
    if (e instanceof OpenAI.AuthenticationError) throw new Error('OpenAI did not accept that API key. Check it in Composer settings.');
    if (e instanceof OpenAI.NotFoundError) throw new Error('OpenAI does not know that model name, or this key cannot use it. Try another model name in Composer settings.');
    if (e instanceof OpenAI.RateLimitError) throw new Error('OpenAI is rate limiting this key, or it has no credit left.');
    if (e instanceof OpenAI.APIConnectionError) throw new Error('Could not reach OpenAI. Check your internet connection.');
    if (e instanceof OpenAI.APIError) throw new Error(`OpenAI returned an error (${e.status ?? 'unknown'}): ${e.message}`);
    throw e;
  }
}
