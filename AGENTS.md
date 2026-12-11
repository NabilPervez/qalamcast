# AGENTS.md: Qalam Cast

Personal, audio-first PWA for Roots Community and Qalam Institute lectures. See PRD.md and SPRINTS.md.

## Rules
- Audio comes **only** from the official podcast RSS feeds listed in `shared/config.ts`. Never fetch, extract, proxy or cache YouTube media, and never add background YouTube playback.
- Never use aggregator feeds such as Muslim Central.
- Classification lives in `shared/classify.ts`. Fix bad splits with `OVERRIDES` / `SERIES_RENAMES` in `shared/config.ts`, and add a test to `tests/classify.test.ts` for each fix.
- Speakers get canonical ids through `SPEAKERS` aliases. Add an alias rather than special-casing a speaker in code.
- Use a plain `<audio>` element and no Web Audio API, because iOS suspends it when the screen locks.
- Progress is stored on the device only (IndexedDB) and the app has no accounts.
- Flag every deviation from PRD.md in SPRINTS.md.
- Every series page shows attribution to Roots and Qalam with links to support them.

## Commands
`npm run dev` · `npm test` · `npm run build` · `npx netlify dev` (runs the `/api/catalog` function locally)
