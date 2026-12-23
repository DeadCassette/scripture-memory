# Scripture memory

Offline-first Bible memory app: plain HTML, CSS and JavaScript, no framework and no build step. Classic scripts share one global scope, so check for name clashes. Load order is in `public/index.html`.

- `public/js/parse.js` reads pasted Scripture. `check.js` compares speech with the saved text. `app.js` has the screens, grading, points and levels.
- `store.js` is the device's library (localStorage). Every change goes through `Store.db()` so sync notices it. `sync.js` pulls, merges and pushes. `account.js` is sign-in.
- `supabase/schema.sql` is the whole database. It must stay safe to run twice, and row level security must stay on.

Rules
- Never commit Bible text (the ESV is copyrighted). Use made-up sentences in tests.
- Never commit secret or service_role keys. Only the publishable key belongs in `public/config.js`.
- Everything except signing in and speech recognition must work offline.
- Points and streaks are worked out from each passage's `hist`, never stored, so undo and syncing stay right.
- Audio outranks typing: typing tops out at Good and never replaces the same day's audio grade.
- Use plain, warm wording. Levels are a road through the Bible's story, not a ranking of people.
- Before committing run `npm test`, `python3 tests/e2e/test_sync.py` (needs Playwright; set `CHROME` to a browser path if needed) and `npm run stamp`.

Next up: friend groups with an opt-in weekly leaderboard; password reset by email (needs an email service set up in Supabase).
