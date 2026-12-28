# Scripture memory

Offline-first Bible memory app: plain HTML, CSS and JavaScript, no framework and no build step. Classic scripts share one global scope, so check for name clashes. Load order is in `public/index.html`.

- `public/js/parse.js` reads pasted Scripture. `check.js` compares speech with the saved text. `app.js` has the screens, grading, points and levels.
- `store.js` is the device's library (localStorage). Every change goes through `Store.db()` so sync notices it. `sync.js` pulls, merges and pushes. `account.js` is sign-in. `profile.js` has profile photos, life verses, badge icons and app invites. `friends.js` is friend groups and the profile page.
- Library is the home screen. The Today screen is hidden (`TODAY_TAB` in `app.js`) until its design is decided.
- `supabase/schema.sql` is the whole database. It must stay safe to run twice, and row level security must stay on. Group tables have no direct access at all: go through the functions, and never return emails or the words of passages. Which passages someone practices is only returned if they turned on sharing (`share` in `settings/profile`, checked in `group_history`), as references and dates, never slips or grades. After changing it, the owner has to rerun it by hand in Supabase, so the app must cope with the older version until then.

Rules
- Never commit Bible text, and never store centrally or share the ESV or any other copyrighted text between people. Crossway only licenses the full text to organizations, its free API allows storing at most 500 verses or half a book, and its terms bar processing ESV text with AI. Use made-up sentences in tests.
- `catalog.js` is My New Testament on the Add screen: a container for each of the 260 chapters. Each person pastes their own ESV, which is saved as `texts/<book-chapter>` with no matching `chapters/` document until they add it to their library. The owner wants the ESV only, no other built-in translation. If Crossway ever grants a license, a shared source could fill the same containers.
- Never commit secret or service_role keys. Only the publishable key belongs in `public/config.js`.
- Everything except signing in and groups must work offline.
- The built-in microphone (`mic.js`) is optional and must never block the text box, because speech recognition is missing or broken in some browsers. People can always dictate into the box with their own voice-to-text. `checkSpeech` matches the words to verses, starting and stopping anywhere. Verses light up as words arrive, and the run finishes by itself after the last picked verse. Some tools (phone keyboards) send words live; others (Wispr Flow) paste them all at the end, so both must work.
- Points and streaks are worked out from each passage's `hist` (graded reviews) and `prac` (verses practiced each day), never stored, so undo and syncing stay right.
- Each verse stays fresh for 1, 3, 7, 14, then 30 days as it is word-perfect on 1 to 5+ different days (`health` in `app.js`). A slip resets it. Fading never removes points or progress.
- Reciting the whole passage aloud outranks that: every verse stays green 7, 14, 21, then 30 days on the 1st to 4th+ day it's done well (`WHOLE`, `nearly`, `wholeToday`), and the next review follows it (`span`). Word-perfect counts, and so do up to 2 slips (or 1 per 10 verses if longer) once those verses are drilled the same day. The day's fewest slips are kept as `all` in `prac`. A typing test of the whole passage earns it the same way, but a rough one never starts the count over. A rougher whole recitation starts the count over. Moving up a step takes at least half the green time since the last step (`stepOn`); sooner than that only renews the step, so cramming earns nothing extra.
- The three dots on a library box (`openOpt`) set `next`, a review date the person picked, and `label`, their own sense of mastery (one of the four in `MASTERY`, no custom ones). `next` wins over the schedule until the next graded review clears it. It never changes colors, points or green time. Keep this menu short.
- Audio outranks typing: typing tops out at Good and never replaces the same day's audio grade.
- Covering every verse on the same day, over any number of runs, also earns a grade (`dayPass`, saved as `by:"parts"`). It uses the latest try at each verse and tops out at Good.
- Replace text in My New Testament overwrites library chapters too, but only after showing which verses would read differently. Progress is kept.
- Phones are used both ways up. Pin nothing to a screen edge without `--gl`, `--gr` or `--low` in `styles.css`, and nothing to the top without `--st`; they keep clear of the notch, the home bar and Netlify's free plan badge (it can't be turned off on this account's plan if the setting is locked, so leave room for it rather than hiding it).
- Profiles (`#u-<id>`, `#u-me`, in `friends.js`) look the same for everyone. Your own is worked out on the device; a friend's comes from `my_groups`. Your photo (192px JPEG, redrawn on the device so hidden details are dropped) and life verse (a reference only, never the words) live in `settings/profile` and sync with the library. Friends get them through `my_groups` and `group_photos`; check both with `isPic` and `verseRef` before showing them. History (`historyHtml`) is worked out from `prac` and `hist`, never stored. Badges are shared as one number with a bit per badge, in the order in `badges()`, so only add to the end. If a profile shares anything new, update `privacy.html` and the wording on Friends and Account.
- App invites (`inviteText`) open the person's own email or share sheet. Nothing is sent from here and no address is stored. Keep the setup steps in it true.
- Use plain, warm wording. Levels are a road through the Bible's story, not a ranking of people.
- Before committing run `npm test`, `python3 tests/e2e/test_sync.py`, `python3 tests/e2e/test_groups.py`, `python3 tests/e2e/test_progress.py`, `python3 tests/e2e/test_newtestament.py`, `python3 tests/e2e/test_iphone.py` (need Playwright; set `CHROME` to a browser path if needed) and `npm run stamp`.

- The site must stay free to run. Each push to `main` uses 15 of Netlify's 300 monthly credits, so changes collect on the `next` branch (free) and go to `main` together, once a day at most, when the owner says to push.

Next push (asked for by the owner on Dec 27, 2026, not started): a follower system, so people can see each other's profiles without sharing a group. Still to agree with the owner: whether a follow needs approval (suggested: yes), how people find each other (suggested: a personal link or code, no public search), and what followers see (suggested: the same profile as group members, with history still opt-in). It needs a new table and functions in `schema.sql`, which the owner has to run, and updates to `privacy.html`.

Also for the next push (asked for on Dec 27, 2026, not started):
- Badges: tapping the open badge again hides its name and description (`medals` in `profile.js`).
- History: dates read as smaller than the passages under them. Make each day a clear heading above what was done that day (`historyHtml`, `.hd`).
- Friends > Manage on a phone: the Remove button squeezes the name column until words break mid-word. Move Remove to its own line or shorten the row, and teach `test_iphone.py` to catch words broken mid-word, with two or more members in the group.
- The page still shows behind the clock on the owner's real iPhone (home screen app, upright), even though the simulated check passes. The strip in `styles.css` (`body::before`, `--st`) isn't covering it. Cause not known yet. Needs a check on the real phone before calling it fixed.

Later: design the Today screen; password reset by email (needs an email service set up in Supabase).
