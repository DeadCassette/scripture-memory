# Scripture memory

A Bible memory app that works offline on phones and computers. Paste any passage, learn it with first-letter hints, recite it aloud or type it for a grade, and review it on a spaced schedule. Accounts are optional: they keep a library in step across devices and let friends share a weekly points board.

## Put it online

1. In Netlify, choose **Add new project > Import an existing project** and pick this repo. `netlify.toml` has the settings.
2. For accounts, create a project at supabase.com, open **SQL Editor**, paste in all of `supabase/schema.sql` and run it. Run it again whenever that file changes.
3. In Supabase under **Authentication > Sign In / Providers > Email**, turn off **Confirm email**. Its built-in email only reaches your own team, so new people would never get the message.
4. Put the project URL and the **publishable** key in `public/config.js`. Both are safe to share. Never use a secret or service_role key.

Without steps 2 to 4 the app still works, and each library stays on its own device.

## Work on it

`npm install`, then `npm run dev` for a local copy with a stand-in for accounts, and `npm test`. There is no build step. Netlify runs `npm run stamp`, which tells installed apps there is an update.

The only Bible text included is the New Testament of the Berean Standard Bible, which is in the public domain. For any other translation, people paste their own.
