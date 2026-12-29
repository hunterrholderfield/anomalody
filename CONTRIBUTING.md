# Contributing

| Path | What it does |
|---|---|
| `src/brand.js` | Product name, maker, link |
| `src/music/genres.js`, `instruments.js` | The data behind every genre. Most musical changes happen here. |
| `src/music/plan.js` | The score format, the house band, and the checks every AI reply goes through |
| `src/music/arrange.js` | Score to notes: sections, drums, bass, chords, melody, anomalies |
| `src/music/render.js`, `dsp.js` | Notes to audio: mixing, reverb, 808, limiter |
| `src/studio/` | Parallel rendering, crossfades, MP3 and WAV writing |
| `src/brains/` | Claude and ChatGPT |
| `src/engines/neural.js` | Client for a local ACE-Step server |
| `src/main/`, `src/renderer/` | Electron and the window |

**Adding a genre:** copy an entry in `genres.js`, change it, then run
`npm run make -- --minutes 3 --genre yourgenre` and listen. The interface and the AI prompt pick it up by themselves.

**Adding an instrument or changing the sound bank:** edit `instruments.js`, then run `npm run calibrate`.

Run `npm test` before opening a pull request. Never add a Claude or ChatGPT sign-in to the app, and never read those
tools' saved credentials: both companies restrict that. Contributions are accepted under Apache 2.0.
