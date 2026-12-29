// The shape an AI composer must answer in. Kept apart from plan.js so the window can load that file without zod.
import { z } from 'zod';
import { GENRE_IDS } from './genres.js';
import { INSTRUMENT_IDS } from './instruments.js';
import { KEYS, MODE_IDS } from './theory.js';

export const PlanSchema = z.object({
  title: z.string(),
  concept: z.string(),
  movements: z.array(z.object({
    title: z.string(),
    note: z.string(),
    weight: z.number(),
    genre: z.enum(GENRE_IDS),
    graft: z.enum(['none', ...GENRE_IDS]),
    bpm: z.number(),
    key: z.enum(KEYS),
    mode: z.enum(MODE_IDS),
    energy: z.number(),
    progressionA: z.array(z.string()),
    progressionB: z.array(z.string()),
    motif: z.array(z.object({ degree: z.number(), beats: z.number(), rest: z.boolean() })),
    comp: z.enum(INSTRUMENT_IDS),
    lead: z.enum(INSTRUMENT_IDS),
    color: z.enum(INSTRUMENT_IDS),
    caption: z.string(),
    lyrics: z.string(),
  })),
});
