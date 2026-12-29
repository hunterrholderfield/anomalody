# Anomalody

An open source AI music studio for Windows and Linux. Pick a length, a genre and a pace, then draw the shape
of the energy on a strip chart. Anomalody writes and records one continuous set to fit it, from 1 minute to 3 hours.

![Anomalody playing a country and electro set](docs/screenshot.png)

- **Length:** 1 to 180 minutes. The file comes out at exactly the time you asked for.
- **Genre:** country, rock, hip hop, rap, R&B, electro, house, synthwave, lo-fi, jazz, funk, reggae, metal, drum & bass, ambient, cinematic. Pick two to cross them.
- **Pace and vibe:** slow to fast, plus moods such as late night, reckless or sunlit.
- **The line:** drag it. Quiet where it dips, wild where it climbs.
- **Anomaly:** how often the music takes a deliberate wrong turn. A steel drum wanders in. The tape catches. Each one is flagged on the chart, and clicking a flag plays it.

## Install

Download a build from [Releases](https://github.com/hunterrholderfield/anomalody/releases/latest).

- **Windows:** run `Anomalody-Setup-x.y.z.exe`, or unzip the portable version. The builds are not code signed yet, so SmartScreen may ask you to confirm.
- **Linux:** `chmod +x Anomalody-*.AppImage` and run it. If your system has no FUSE, add `--appimage-extract-and-run`.

## Who writes the music

Claude and ChatGPT do not make the sound. They write the score (keys, chords, hooks, arrangement, titles) and
Anomalody's own engine performs it on your computer.

| Composer | What you need |
|---|---|
| House band | Nothing. Built in and offline. |
| Claude, with your plan | [Claude Code](https://code.claude.com/docs/en/setup) installed and signed in |
| Claude, with an API key | A key from the [Claude Console](https://platform.claude.com/settings/keys) |
| ChatGPT, with your plan | [Codex](https://learn.chatgpt.com/docs/codex/cli) installed and signed in |
| ChatGPT, with an API key | A key from [OpenAI](https://platform.openai.com/api-keys) |

For plans, Anomalody runs the official command line tool you installed. It never shows a Claude or ChatGPT
sign-in, and never reads or stores those tokens. API keys are encrypted with your system keychain. If there is no
keychain, the key is forgotten when you close the app. Your brief (the settings and your own words) is sent to the
composer you pick, and nothing is sent anywhere when you use the house band. The default Claude model needs 30-day
data retention on the API; you can choose another model in Composer settings.

## Neural engine (experimental)

The built-in studio is instrumental. For generated audio with sung vocals, run
[acestep.cpp](https://github.com/ServeurpersoCom/acestep.cpp) with the ACE-Step 1.5 models, start its
`ace-server`, and choose **Neural engine** under Composer. The models are 3 to 8 GB depending on which you pick.
A graphics card is strongly recommended: with the smallest models on four processor cores and no graphics card,
one minute of music took five minutes.

## Run from source

Needs Node 22.12 or newer.

```bash
npm install
npm start          # the app
npm test
npm run make -- --minutes 10 --genre country,rock --pace 0.7 --anomaly 0.4 --out .
npm run dist       # packages for the system you are on
```

Want another genre? Add an entry to [`src/music/genres.js`](src/music/genres.js). See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[Apache 2.0](LICENSE). Use it, change it, ship it, and keep the [NOTICE](NOTICE). Third-party work is listed in
[THIRD_PARTY.md](THIRD_PARTY.md).

Created, maintained and powered by [Anomalizing LLC](https://anomaliz.ing).
