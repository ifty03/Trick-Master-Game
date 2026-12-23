# App Store review: likely rejection reasons and fixes

Apple's actual message is in **App Store Connect → your app → App Review →
Resolution Center** (it names the guideline, such as "Guideline 4.8"). It isn't
stored in this repo. If the reason there isn't covered below, paste it in and it
can be fixed specifically.

## What was found and fixed

| Guideline | Problem | Fix |
| --- | --- | --- |
| **4.8 Login services** | The app offered "Continue with Google" but not Sign in with Apple. Apple rejects this almost every time. | A native Sign in with Apple button on iOS, above Google, on sign-in and sign-up (`components/AppleSignInButton.tsx`). `app.json`: `ios.usesAppleSignIn` and the `expo-apple-authentication` plugin. |
| **2.1 App completeness (crash)** | Settings → change photo asked for photo-library access, but `app.json` had no permission text. iOS closes an app at once when that happens, and reviewers often tap it. | The photo picker no longer asks for library access (the system picker doesn't need it). The `expo-image-picker` plugin sets the permission text anyway and turns camera and microphone off. |
| **1.2 User-generated content** | Players see usernames and table names made by others, so Apple requires a way to report and block, a content filter, and agreement to terms. | Report and block (lobby ⋯, the flag in Standings, long-press in the waiting room, Settings → Blocked players), a name filter on the server, and an "agree to the Terms and Privacy policy" line on sign-up. |
| **5.1.1 Privacy** | The privacy policy was short and didn't match what the app collects. | Full policy in English and Bangla, in the app and on the web (`docs/privacy.html`). |
| **2.1 App completeness (no response)** | On the free Render plan the server sleeps; the reviewer's first tap can hang for about 50 seconds, which looks broken. | Requests time out with a clear message. Best fix: Render Starter plan, or open the app yourself just before review to wake it. |
| Polish | A sign-in error showed raw debug text. | Replaced with a normal message. |

Account deletion (guideline 5.1.1(v)) was already in place: Settings → Delete
account removes the Clerk account and the server data.

## Before you submit again

1. **Turn on Apple in Clerk.** Clerk dashboard → Configure → SSO connections →
   add **Apple**. For the native iOS flow, enter your Apple **Team ID** and the
   bundle ID `com.trickmaster.game`. Without this the Apple button shows an error.
2. **New build.** These are native changes, so an over-the-air update isn't
   enough. Bump `version` in `app.json` (for example `1.0.2`), then
   `npx eas-cli build --platform ios --profile production`. EAS adds the Sign in
   with Apple capability to the App ID for you when it asks to sync capabilities.
3. **Publish the privacy page** (docs/LAUNCH_SETUP.md, step 1) and put its URL in
   App Store Connect.
4. **Age rating:** answer "Unrestricted web access: No", "Gambling: No",
   "Simulated gambling: No". It's a trick-taking card game with no money or betting.
   Mention the user-generated names and the reporting tools in the review notes.
5. **Wake the server** a few minutes before the review starts, or move to a paid plan.
6. **Paste the notes below** into App Store Connect → App Review Information → Notes,
   and fill in a demo account you created yourself.

## Review notes to paste

```
Trick Master is a free trick-taking card game (no money, betting or purchases).

Demo account: <email> / <password>
Or create an account with email, Google or Sign in with Apple.

To play alone: Lobby → Practice → choose bots → Start. Games are dealt at once.

To play without an account or internet: sign-in screen → Play offline. This starts
a game against bots on the phone itself.

Local Network permission: Play offline → Play with friends nearby connects phones on
the same Wi-Fi or hotspot, so friends sitting together can play with no internet.
It is asked for only there, and nothing leaves the phones. To test it, use two
devices on one Wi-Fi: tap "Open a table" on one and "Find a friend's table" on the
other. With one device: Open a table → add a bot → Start the game.

Safety (Guideline 1.2): usernames and table names are filtered on the server.
Report or block: Lobby → "⋯" on a table; in a game → Standings → flag next to a
player; waiting room → long-press a player. Blocked players: Settings → Blocked players.
Reports are reviewed by the developer within 24 hours.

Account deletion: Settings → Delete account.
Privacy policy: Settings → Privacy policy (also at the URL in the listing).

The game server may need up to a minute to respond to the very first request.
```

Write the demo account into the notes field only, never into this repo.
