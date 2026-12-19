# Launch setup: the steps that need your accounts

The code for everything below is done. Each item needs you to sign in somewhere,
so it couldn't be done for you. Do them roughly in this order.

## 1. Publish the privacy policy and terms (required by both stores)

1. On GitHub, open **ifty03/Trick-Master-Game → Settings → Pages**.
2. Source: **Deploy from a branch**, branch **main**, folder **/docs**. Save.
3. After merging this branch, the pages are at:
   - https://ifty03.github.io/Trick-Master-Game/privacy.html
   - https://ifty03.github.io/Trick-Master-Game/terms.html
4. Paste the privacy URL into Play Console (App content → Privacy policy) and
   App Store Connect (App Privacy → Privacy Policy URL).

The app's Settings → Privacy policy → "Read on the web" opens the same page.
If you change the text in `lib/legal.ts`, run `node scripts/build-legal-pages.js`.

**Contact email:** set `EXPO_PUBLIC_SUPPORT_EMAIL` in `eas.json` (both `preview`
and `production` env), then rebuild and run the script above. Both stores require
a contact address. Use a support address, not your personal one, if you have one.

## 2. Clerk production keys (required before release)

`eas.json` production still uses a **pk_test** key. Test instances are limited
and show a "development mode" banner on sign-in.

1. Clerk dashboard → create a **Production** instance (needs a domain you own).
2. Turn on Google sign-in there with your own Google OAuth client.
3. Put the new `pk_live_…` key in `eas.json` → `build.production.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`.
4. Put the matching `sk_live_…` secret key in the server's Render environment
   (`CLERK_SECRET_KEY`). Never commit it.
5. In the same instance, add **Apple** under SSO connections with your Apple Team ID
   and bundle ID `com.trickmaster.game`. App Review requires Sign in with Apple
   because the app offers Google (see `docs/APP_REVIEW.md`).

## 3. Server: deploy this branch, then set these on Render

| Variable | Value | Why |
| --- | --- | --- |
| `ADMIN_KEY` | a long random string | Unlocks `/api/admin/reports` and `/api/admin/errors` |
| `REQUIRE_SOCKET_AUTH` | `true` | Only after most players have updated: old app versions can't join games once it's on |

Read player reports and crashes with your admin key:

```powershell
curl.exe -H "x-admin-key: YOUR_KEY" https://trick-master-game-server-j8na.onrender.com/api/admin/reports
```

```powershell
curl.exe -H "x-admin-key: YOUR_KEY" "https://trick-master-game-server-j8na.onrender.com/api/admin/errors?days=7"
```

Mark a report handled: `POST /api/admin/reports/<id>/done` with the same header.

## 4. Render plan (strongly recommended)

The free plan sleeps after 15 minutes and takes about 50 seconds to wake. A new
player's first tap then hangs, and the app now says "the server may be waking up".
The **Starter** plan ($7/month) stays awake.

## 5. Over-the-air updates

`expo-updates` is installed and `app.json` points at your EAS project. Builds made
from now on take small JavaScript fixes without a store review:

```powershell
npx eas-cli update --channel production --message "Fix ..."
```

Only builds made after this change receive updates. Native changes (new packages,
`app.json` plugins, icons) still need a new store build. `runtimeVersion` follows
the app version, so bump `version` in `app.json` for every store build.

## 6. Optional: Sentry

Crashes already reach your own server (item 3). Sentry adds source maps and
alerts; it needs a free Sentry account and `npx expo install @sentry/react-native`.

## Announcer voice and sound effects

The game plays only real audio. A voice line or sound with no file stays silent;
the old robotic phone voice and synthesized beeps are no longer used (players can
still turn "Phone voice" on in Settings).

**Voice (Bangla and English): ElevenLabs.** `docs/VOICE_SCRIPT.md` has every line,
with mood tags, in 4 parts per language. Generate each part with ElevenLabs (model
Eleven v3, a paid plan for commercial use), download as MP3, then cut them into clips
in Voice Studio ("Cut an ElevenLabs recording"). After changing lines in
`lib/voiceLines.ts`, run `node scripts/voice-script.js` to refresh the script.

**Or record real people.** Real voices from you and your
friends sound native and fun in a way no text-to-speech does. In the project folder:

```powershell
node scripts/voice-studio.js
```

Open http://localhost:5178 in Chrome or Edge and allow the microphone. Write your
name, pick বাংলা or English, then go line by line: Space records, Enter keeps,
Backspace redoes. Each take is trimmed, levelled and saved into `assets/voice/`,
credited to the speaker, and added to the app. "Import a file" takes a recording
made elsewhere (a phone voice memo, or files from a hired voice artist). Lines with
several takes or speakers are picked at random in the game, so the more friends
record, the livelier it feels. Only record people who agree to be in the app.

**Sound effects and music.** Put CC0 (or licensed) files in `assets/sounds/real/`,
named after the sound (`deal.ogg`, `slap.ogg`, `win.ogg`, … see `lib/soundNames.ts`;
`music.mp3` for the background loop), list each in `assets/sounds/real/CREDITS.md`,
then run `node scripts/build-sounds.js`.

Both need a new app build (or an update) to reach players.
