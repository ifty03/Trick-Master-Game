# Trick Master → Rebrand, Redesign & Feature Plan

Status: **proposal, not started** · Written 2026-12-18
Repos: client `D:\CardGame` (Expo SDK 54, RN 0.81, Reanimated 4) · server `D:\CardGameServer` (Express, Socket.io, Mongoose)

This plan has seven phases. Phase 0 fixes the stuck-game bug and comes first, because every later feature (challenges, roast moments, sounds) adds more turn states, and those would break in the same way if the turn engine stays fragile.

---

## 1. What I found in the current code

### 1.1 Why a 5-player game gets stuck when one player drops

There is already disconnect handling (2-minute rejoin window, then `removePlayerFromActiveGame`, plus a 60 s auto-turn). It still freezes, for these reasons:

| # | Cause | Where | Effect |
|---|-------|-------|--------|
| 1 | **Turn timers live only in memory.** On boot, `index.ts` restores the *removal* timers but never restores the **turn timer** (`turnTimeouts.ts`). | `src/index.ts`, `src/lib/turnTimeouts.ts` | Any server restart or redeploy (or a free-tier host sleeping) leaves every running game waiting forever for an absent player. |
| 2 | **A trick is never finished if the removed player was the last to play.** The "is the trick complete?" check only runs when the removed player *already* had a card in the trick (`if (hadCardInTrick)`). | `gameService.ts:382-421` | Example: 5 players, 4 have played, player 5 drops and is removed. The trick has 4 cards for 4 players but is never resolved. The turn moves on, the next card makes it 5 cards ≠ 4, and the trick can never end. The game is permanently broken. |
| 3 | **Auto-turn fails silently.** `GameState` uses `optimisticConcurrency: true`. If the auto-turn and a real player action (or a removal) save at the same moment, one throws `VersionError`. `autoTurn` catches it, logs it, and **does not re-arm the timer**. | `turnTimeouts.ts:56` | Nobody acts and no timer is running, so the table is stuck. |
| 4 | **Players are deleted and seats renumbered in the middle of a round.** This moves hands, bids, the current trick and the dealer seat all at once. It is where bugs 2 and 3 come from, and the player also loses their whole score. | `removePlayerFromActiveGame` | The code is fragile, and friends who come back after 3 minutes have lost their game. |
| 5 | **`waitingForPlayer` holds only one player.** A second disconnect overwrites the first, so the UI and the restart logic lose track of the first player. | `GameState.waitingForPlayer` | Wrong countdowns, and the wrong player is removed after a restart. |
| 6 | **Only the host can advance from the scoring screen,** and the host is only transferred in the `scoring`/`dealing` phases. | `continueToNextRound`, removal logic | If the host is away, everyone waits for the 60 s fallback every round. |
| 7 | **An absent player costs 60 s on every turn** for up to 2 minutes. With 10 cards each, that feels like "the game can't continue". | `TURN_MS = 60s` | Players give up. |

### 1.2 Other things worth changing
- `app/(home)/game/[id].tsx` is **1,944 lines** in one file. Split it before redesigning it.
- It mixes the old RN `Animated` API with Reanimated 4. Move everything to Reanimated, so animations run on the UI thread and the table stays smooth.
- **Unused dependencies** to remove: `expo-location`, `expo-glass-effect`, `expo-symbols`, `expo-crypto`, `zod`, `zod-validation-error` (no imports found). Check `@tanstack/react-query` too, since only one file uses it.
- The voice lines are robotic English TTS (`expo-speech`). Replace them with recorded Bengali audio (Phase 3).
- The server has `__reqlog.txt` committed. Delete it and add it to `.gitignore`.
- There are no tests for the scoring rules. The challenge rules (Phase 5) need tests, because they change scores.

---

## 2. Phase 0: Reliable game engine and the "player unavailable" fix (server first)

> **Status 2026-12-18: built, on branch `phase0-reliability` in both repos (not committed).** Done: pure rules engine, autopilot, player status, stored deadlines plus sweeper, per-room lock, Ready for any player, host handover, host table controls (long-press a seat), and an end to abandoned games. The server has 34 tests (`npm test`). Not done yet: votes when the host is gone (host handover covers most cases), and the client reconnect banner (comes with the Phase 2 redesign). Not tested yet on real phones.

**Goal: one absent or slow player can never block the table for more than about 15 seconds, and a player who comes back gets their seat and score back.**

### 2.1 Keep absent players seated and let an autopilot play for them
- Stop deleting players mid-game. Add `RoomPlayer.status: "online" | "away" | "autopilot" | "left"`.
- **away**: the socket dropped. The player is shown grey on the table with a countdown ring. Their turn deadline drops to **15 s** instead of 60 s.
- **autopilot**: set when an away player misses a turn deadline, or when a player taps "Leave game". A simple bot plays for them:
  - **Bid:** estimate from the hand (count cards above the deck median and scale by the expected trick value). It does not always bid 0.
  - **Play:** win cheaply when it still needs points for its bid, otherwise dump the lowest card.
- **Coming back:** when a player rejoins (socket `join:room` or REST state fetch), they become `online` again and take control from their next turn. A toast says "Rahim is back".
- **left**: an explicit quit. Autopilot plays out their seat for the rest of the game, so hand sizes and seat order never change. Their score still appears on the leaderboard, marked "left".
- This removes all the seat-renumbering code, which fixes causes 2, 4 and 5.

### 2.2 Persist deadlines instead of in-memory timers
- Add `GameState.turnDeadline: Date` and `GameState.phaseDeadline: Date`.
- Run one **sweeper loop** (`setInterval` every 1–2 s) that finds games with `turnDeadline < now` and makes the autopilot move. It survives restarts with no rescheduling logic, which fixes cause 1.
- Send `turn_deadline` to clients, so the existing turn bar shows the real remaining time.

### 2.3 Serialize actions per room
- Add a small in-process **per-room async lock** (a queue keyed by roomId). Bid, play, auto-move, challenge and reconnect for the same room run one at a time.
- Retry once on `VersionError`. This fixes cause 3.
- If you later run more than one server instance, replace the lock with a Mongo `findOneAndUpdate` guard on `version`.

### 2.4 Host and table controls
- **Any player** can tap "Ready" on the scoring screen. The round auto-advances when everyone present is ready or after a 10 s countdown. No more host-only waits (cause 6).
- Move the host role to the next online player as soon as the host is away for 20 s, in **any** phase.
- Host menu on the table: *Replace with bot now* (skip the waiting), *Kick player* (makes them `left`), *End game & save scores*.
- If the host is the one who is gone: any 2 online players can **vote** to end the game or kick.
- Stop the game automatically only when **every** player is away for 5 minutes. Save history so no scores are lost.

### 2.5 Client resilience
- One shared socket with exponential-backoff reconnect. On `AppState` → active: rejoin the room and fetch fresh state.
- "Reconnecting…" banner on your own device. Away/autopilot badges on other players' avatars.
- Reliable "Welcome back" resume flow from the lobby: "You have a game in progress → Rejoin".

### 2.6 Tests
- Add Vitest to the server. Cover `gameLogic.ts`, the autopilot, and the disconnect scenarios: drop mid-trick as the last player to act, drop as dealer, drop as host, drop during bidding, server restart mid-turn.

---

## 3. Phase 1: Rebrand and design system

> **Status 2026-12-18: built and checked on web.** Files: `theme/tokens.ts`, `theme/fonts.ts`, `components/royal/*`, and a gallery at `/design-preview` (dev builds only). The old `constants/colors.ts` keys now point at the new palette, so existing screens already use wine and gold. Not checked on a real phone yet (blur, masked gold text and the 3D flip take different code paths there).

> **Update 2026-12-18:** the name stays **Trick Master** for now. Before any design work, four visual directions were shown as previews (Midnight Adda, Neon Arena, Royal Mughal, Rickshaw Pop). The chosen one replaces the "Midnight Adda" defaults in 3.2 below.
>
> **Chosen direction: "Royal Mughal, Modern Premium"** (approved 2026-12-18).
>
> **Screens designed as prototypes:**
> - **Core flow:** splash, lobby, game table (deal, play a trick, trick win), round results sheet.
> - **In-game:** room/waiting (seats fill in with ready ticks, host settings with Roast/Challenge toggles); bidding (sealed wax-seal bids, "hand strength" hint, then all seals break open together); challenge window (pick a target, stakes sheet, VS duel animation, ⚔ link between seats, opponent's Accept/Decline 🐔 prompt); roast spotlight (Bengali title "ধরা খেয়েছে!", nickname ribbon, slap/punch/chappal/tomato/egg tray, splats, combo counter, friends' hits flying in); final podium (arch blocks, crown, confetti, last place in ruby, Ceremony, Rematch); last-place ceremony (chappal crown, 12 s, screen shake); player dropped (grey picture, countdown ring, message, AUTO badge, host table controls, rejoin burst).
> - **Account:** sign in (arch-drawn monogram, floating-label fields, Google + email); history (count-up stats, sliding filter, arch medals, game detail sheet with a round-by-round chart and Rematch); profile & settings (orbit-ring picture, fun stats, SFX/voice/music sliders, বাংলা/English switch, haptics, reduce motion, default Roast mode).
>
> Fonts: add **Tiro Bangla** for Bengali text. Tokens: night wine `#12040A`, velvet `#3a0f1d`/`#2E0C19`, ruby `#8E1B36` (missed bid / danger), metallic gold gradient `#F5E6C4 → #D4AE68 → #A57B36 → #E9CF96`, ivory card `#FFFBF2`, muted text `#B89A8E`. Fonts: Cormorant Garamond (titles, numbers) + Manrope (UI text). Motifs: ogee-arch hero card, jali lattice texture, 8-point star medallion, hairline gold borders, glass panels. Motion: depth-blur screen transitions, circular reveal into a table, staggered deal and 3D card flip, card arc into the trick, winner glow, trick sweep to the winner with a count-up, spring results sheet with stamps, slow gold sheen on the logo and main buttons. Easing: `cubic-bezier(.22,1,.36,1)`.

### 3.1 Name and identity (deferred: keep "Trick Master")
A Bengali "adda with friends" identity fits the roast and slap features better than the generic "Trick Master":

| Option | Meaning | Feel |
|--------|---------|------|
| **Card Adda** (কার্ড আড্ডা) | "card hangout" | friendly, social, clearly Bengali (**my pick**) |
| Daak (ডাক) | "the call / the bid" | short and punchy, built around bidding |
| Haat Khela | "hand game" | playful |

> Keep the existing `bundleIdentifier` / `package` (`com.trickmaster.game`). If you change them, the store treats it as a brand-new app and you lose current installs and reviews. Change only the display name, icon, splash and store listing.

### 3.2 Visual direction: "Midnight Adda"
- **Base:** deep emerald card-table felt (`#0E3B2E` → `#072019` radial), not flat navy. Use a subtle noise texture so it looks like real cloth.
- **Premium accent:** warm brass/gold (keep your current gold family, but use it less, only for "money" moments: bids, points, winner).
- **Fun accent palette** from Bengali rickshaw art (hot pink `#FF3D7F`, marigold `#FFB020`, teal `#1FC7B6`). Use it **only** in roast, challenge and celebration moments, so those feel loud against the calm premium table.
- **Motifs:** thin *alpana* / *nakshi kantha* line patterns as card-back design, divider ornaments and loading spinner.
- **Type:** a display font that covers both Bengali and Latin, e.g. **Baloo Da 2** (headings, numbers) + **Hind Siliguri** (body). Both are on Google Fonts and work with `expo-font`. This also prepares Bangla UI text.
- **Cards:** custom card faces showing the point value large, with a tiered colour by value (low → high) so strength reads at a glance. Ornate card back with the new logo.
- New app icon and splash (gold card fan on felt with an alpana ring).

### 3.3 Design tokens
Rewrite `constants/colors.ts` into a token file: colour, radius, spacing, elevation, motion durations and easing curves, plus `typography.ts`. Add a dark-only theme (a card table works best dark), and keep the `useColors` hook API so screens migrate gradually.

---

## 4. Phase 2: Screen redesign and motion

> **Status 2026-12-18: first pass built.** All screens use the Royal Mughal components: sign-in/sign-up, lobby, waiting room (oval table), game table, round results, standings, host controls, leaderboard podium, match history (with score chart), and settings. Screen transitions fade up. Game logic is unchanged. Checked in the browser: sign-in, sign-up and the component gallery. **Not yet checked** (they need a signed-in account and a live game): lobby, room, game table, leaderboard, history and settings. Since added: the trick sweep (cards fly to the winner, the pot counts up, the winner's avatar pulses), the iris reveal into the table, and a Reduce motion switch in Settings (it also follows the phone's own setting). The table is now components/game/RoyalTable.tsx and can be stepped through in the design gallery. Still to do: the app icon and splash (app.json had your own uncommitted edits, so I left it alone).

Libraries: **Reanimated 4** (already installed) for all motion, **@shopify/react-native-skia** for particles, glows and felt shaders, and **lottie-react-native** for a few designed celebrations. Full 3D (three.js / expo-gl) is **not recommended**: it is heavy on low-end Android phones, slow to load, and the effects below look 3D without it.

### 4.1 Where "3D" is worth it
| Moment | Technique |
|--------|-----------|
| Card flip when dealt / revealed | Reanimated `rotateY` with `perspective`, front/back faces, slight shadow shift |
| Dealing | Cards fly from the deck in an arc to each seat, staggered, with a small spin and shuffle riffle sound |
| Table | Slight perspective tilt (`rotateX` ~12°) so the felt reads as a surface, with players arranged on an ellipse |
| Playing a card | Drag or flick a card up from the hand. It lifts (scale + shadow), then lands in the trick with a small bounce |
| Trick won | All trick cards slide together and fly to the winner's avatar. Points count up with gold particles |
| Your turn | Glowing gold ring around your avatar with a countdown arc, plus a haptic tap |
| Bid reveal | Bid chips flip over one by one around the table |
| Podium (end of game) | Three-step podium rising, confetti in Skia, winner's avatar with a crown |

### 4.2 Screen list
1. **Splash / onboarding:** animated logo, then a 3-card tutorial (bid → play → score) shown once.
2. **Sign in / up:** felt background, big friendly buttons (keep Clerk).
3. **Lobby:** "Create table" / "Join with code" hero cards, an animated list of open tables, a **Rejoin your game** banner, and invite by share link or QR (deep link with `shortId`).
4. **Room / waiting:** seats around a mini table that fill in with a pop as friends join. Host settings (cards, rounds, **Roast mode on/off**, **Challenges on/off**, voice language). Ready toggles.
5. **Game table:** split the 1,944-line file into `Table`, `Seat`, `Hand`, `TrickArea`, `BidPanel`, `TurnTimer`, `ScoreStrip`, `ChallengeSheet`, `RoastOverlay`, `HostMenu`, plus a `useGameMachine` hook.
6. **Round summary:** each player's bid vs collected as animated bars, success/fail stamps, then the roast moment (Phase 4).
7. **Final leaderboard:** podium, then the last-place ceremony (Phase 4), then **Rematch with same friends** (one tap creates a new room and invites everyone).
8. **History / Profile / Settings:** stats (win rate, bid accuracy, times roasted 😅), sound/music/voice volume, language (বাংলা / English), reduce-motion toggle.

### 4.3 Motion rules (keeps it premium, not noisy)
- Calm by default: 200–350 ms, ease-out springs. Loud only for roast, challenge and win moments.
- Respect the OS "reduce motion" setting and the in-app toggle.
- Target 60 fps on a mid-range Android phone. Test on a real low-end device before release.

---

## 5. Phase 3: Bengali sound and voice

> **Status 2026-12-18: built.** 14 sound effects are synthesized from scratch by `scripts/generate-sounds.js` (tabla, ghungroo, sitar over a tanpura drone, cards, coins, a chicken cluck for Phase 5), so there are no licences to track. `lib/sound.ts` plays them through `expo-audio`; `hooks/useGameAudio.ts` fires them on game events with the Bengali announcer (`lib/voiceLines.ts`), which uses a Bengali text-to-speech voice when the phone has one and Banglish otherwise. Settings has separate Sound effects and Bengali announcer switches; the table's mute button silences both. Recording script for real voices: `docs/VOICE_SCRIPT.md`. Background music is not done (optional, off by default in the plan).

- **Library:** `expo-audio` (SDK 54) with a small `SoundManager` that preloads, controls volume per channel (SFX / voice / music), and has a mute toggle.
- **SFX:** shuffle riffle, card deal flick, card slap on table, chip clink for bids, trick sweep, coin shower for points, tick-tock in the last 5 s of your turn, win fanfare.
- **Bengali voice lines** (replaces English TTS). Record 2–3 variants per event, picked at random so they don't get repetitive. Examples:
  - Your turn: "Ki re, chal de!" / "Tor daan, taratari!"
  - Big bid: "Baap re! Eto boro daak?"
  - Bid zero: "Bhoy peyechish naki?"
  - Trick won: "Jhakkas!" / "Dekhli to?"
  - Missed bid: "Hoilo na mama, hoilo na!"
  - Challenge thrown: "Challenge! Ebar dekhi koto dom!"
  - Game won: "Raja tumi!" · Last place: "Tui to dobe gechis!"
- **Where the audio comes from (your call):**
  1. **Record with your friends (recommended):** most authentic and free. I'll provide a script of every line, file names and recording tips.
  2. Hire a Bengali voice artist (Fiverr etc.) for cleaner audio.
  3. Bengali TTS (Google/Azure `bn-BD` voices) as a placeholder until recordings exist.
- SFX from a royalty-free library (e.g. Pixabay/Freesound CC0). Check each licence before shipping.
- **Optional background music:** soft tabla/sitar lo-fi loop, off by default.

---

## 6. Phase 4: Roast moments (slap, punch, nicknames)

> **Status 2026-12-18: built.** Server: `roast:hit` / `roast:nickname` / `roast:revenge` socket events, checked on the server (roast mode on, both at the table, target missed their bid or came last, preset actions and nicknames only, 8 hits/s per phone). Hit counts are kept per player and archived with the game. The results screen stays up 25 s when someone is roasted. Host switch: `POST /rooms/:id/roast`. 12 server tests. App: roast tab on the round results (opens 3.5 s after the scores), `components/game/RoastStage.tsx` (slap cheek mark, punch stars, flying chappal, tomato/egg splats, combo counter, nickname sheet, revenge), nicknames on the seat badges, a roast switch when creating a table and in the waiting room, the 12 s last-place ceremony, a "Roast hall of shame" and a shareable result card on the leaderboard. Six new synthesized sounds and four voice lines.

Friendly punishment for whoever missed their bid. It is **opt-in per room** ("Roast mode", default ON for private rooms), so it stays fun among friends and never surprises strangers.

### 6.1 After every round
- After the round summary, each player who **missed their bid** is shown in the **"Dhora Kheyechhe!" spotlight** for 8 seconds: their avatar is big and centred, with a playful nickname stamp.
- Everyone else gets a tray of actions they can spam-tap:
  - 👋 **Thappor** (slap): the avatar snaps sideways with a red cheek mark and a "THAAS!" sound
  - 👊 **Ghusi** (punch): squash and shake, stars spin round the head
  - 🩴 **Chappal**: a flip-flop flies in and bounces off (very Bengali, very funny)
  - 🍅 **Tomato** / 🥚 **Dim**: splat decal stays on the avatar until the next round
  - 🏷️ **Nickname**: pick a preset funny title ("Daak-er Raja", "Bid Master 0", "Golpo Shamrat", "Hero Alom of Card"…) that sticks to their name badge for the next round
- **Server:** a `roast:hit` socket event `{ targetId, type }`. Rate limit about 8 hits per second per sender. The server broadcasts each hit to the room, so every phone sees the same chaos. The server also counts hits per type, which feeds fun stats ("Most slapped: Karim, 143 times").
- The victim sees the hits land on their own avatar with the sounds. They can tap "😤 Revenge next round" (cosmetic only).
- If several players missed, show them in a quick carousel, or all at once in a grid if 3 or more missed.
- **Preset content only** (nicknames, actions). No free-text insults, which keeps the app store review safe and friendships intact. The host can disable it at any time.

### 6.2 End of game: last-place ceremony
- After the podium, the **last-place player** gets a 12-second ceremony: a spotlight, a "Shesh-er Raja" crown made of chappals, and all actions available with bigger effects (screen shake, combo counter "x25 COMBO!").
- A shareable **result card image** (podium + "Today's roast champion") to post in your WhatsApp or Messenger group.

---

## 7. Phase 5: Challenge mode

### 7.1 How I read your rules
(In your message, "harvest amount" = **bid amount**, and the "minus 5,500" example means **1,000 − 500 = 500**.)

**Flow:** after all bids are revealed and before the first card is played, there is a 15-second **challenge window**. A player (the **challenger**) taps an opponent's seat → **Challenge**. The opponent (the **target**) gets an *Accept / Decline* prompt with a 10 s timer.

The challenger is betting that the target **will not** make their bid.

| Target makes bid? | Challenger makes own bid? | Target gets | Challenger gets |
|---|---|---|---|
| ✅ yes (challenger **loses**) | ✅ yes | **2 × target's bid** | **0** (their own bid is forfeited) |
| ✅ yes (challenger **loses**) | ❌ no | **2 × target's bid** | **− challenger's bid** (deducted from their total) |
| ❌ no (challenger **wins**) | ✅ yes | ? *(see open questions)* | ? |
| ❌ no (challenger **wins**) | ❌ no | ? | ? |

### 7.2 Open questions (I need your answers before Phase 5)
1. **When the challenger wins** (target misses), what do they get? My suggestion: the challenger gets **their own bid + the target's bid**, and the target gets **− target's bid** (a mirror of the challenger's risk). This makes it a fair duel.
2. **If the target declines:** nothing happens? Or is declining a "chicken" penalty (e.g. a 0.5 × bid deduction, plus a chicken sound and nickname 🐔)?
3. **Limits:** one challenge per player per round? Can one target receive several challenges? (Suggestion: max 1 sent and 1 received per player per round.)
4. **Can the total go negative?** (Suggestion: yes, and show it in red. It makes the roast moments better.)
5. **Bid of 0:** can a 0-bid player be challenged? (Suggestion: no, because "making" a 0 bid is trivial.)

### 7.2a Decisions (answered 2026-12-18)
1. **Challenger wins** (the target misses): the challenger gets a bonus equal to the **target's bid**, on top of their normal result for their own bid (their bid if they made it, 0 if not). The target gets **minus their bid**.
2. **Declining:** no points lost. The decliner gets a chicken sound and the 🐔 nickname for that round.
3. **Limits:** each player can send at most 1 challenge and receive at most 1 challenge per round.
4. **Negative totals** are allowed and shown in red.
5. **A player who bid 0 cannot be challenged.**

Full scoring for one duel (C = challenger, T = target, b = bid):

| T makes bid? | C makes bid? | T gets | C gets |
|---|---|---|---|
| ✅ | ✅ | 2 × T.b | 0 |
| ✅ | ❌ | 2 × T.b | − C.b |
| ❌ | ✅ | − T.b | C.b + T.b |
| ❌ | ❌ | − T.b | T.b |

> **Status 2026-12-18: built.** Server: new `challenge` phase between bidding and play (15 s window, 10 s to answer, the window stretches to cover a pending answer, and play starts early once everyone taps Done). `POST /game/:roomId/challenge`, `/challenge/respond`, `/challenge/done`; host switch `POST /rooms/:id/challenge`. Scoring follows the table in 7.2a, adds up when a player is in two duels, and is saved per round (`duels`) in the round and game history. Away players and 0 bids can't be challenged; with nobody online the window is skipped. Tables made by older app versions have challenges off. 18 new server tests. App: `components/game/ChallengePanel.tsx` (opponent picker with stakes, incoming challenge prompt, duel list, VS clash), ⚔️ seat badges, 🐔 Murgi nickname for decliners, duel lines and red minus points on the round results and in history, challenge switches when creating a table and in the waiting room, five new voice lines.

### 7.3 Implementation
- Server: `GameState.challenges[] = { challengerId, targetId, status: pending|accepted|declined|expired, createdAt }`, plus a new sub-phase `challenge` between `bidding` and `playing`, using the same persisted-deadline sweeper as Phase 0. The autopilot auto-declines (or auto-accepts, as you prefer) for away players.
- A pure `calculateRoundResults(players, bids, collected, challenges)`, **fully unit-tested** against the table above, and stored in `RoundHistory` so history shows "won challenge vs Rahim (+800)".
- Client: a challenge sheet with seat picker. A "VS" duel banner across the table (two avatars clash with a lightning animation and voice line). During play, a small ⚔️ badge links the two seats. At round end the duel result is shown with a ×2 animation, or a red minus drain.

---

## 8. Phase 6: Other additions I recommend
- **Quick emotes during play** (🔥 😂 😭 🤡 + short Bengali voice reactions), rate-limited.
- **Bangla / English UI toggle** (i18n with `i18next`). The fonts from Phase 1 already support it.
- **Rematch** and **friends list** (recently played with), plus invite by link or QR.
- **Push notifications** (`expo-notifications`): "Your turn" when the app is backgrounded, and "Karim invited you to a table".
- **Crash and error reporting** (Sentry) and simple analytics (how often games end early, average game length), so you can see whether Phase 0 actually fixed the stalls.
- **Practice vs bots** offline mode. It reuses the Phase 0 autopilot, so it is almost free to add.
- Remove the robotic English TTS and the unused packages listed in 1.2.

**Status (Phase 6 built, December 2026):**
- **Emotes:** a 😄 button at the table opens 8 emotes. A bubble shows over your seat for everyone, with a chime and a short Bengali voice line. The server allows a burst of 3, then 1 a second, and only from players seated at that table.
- **Bangla / English:** a switch in Settings (EN | বাংলা), saved on the device. Translated: lobby, waiting room, game screen, challenge panel, results, settings, invites and the join screen. History, sign-in, sign-up and the rules were translated afterwards (see below). Bengali text automatically uses the Tiro Bangla font, with no letter-spacing and enough line height. Built with a small `t(en, bn)` helper instead of i18next (no extra package).
- **Rematch:** on the results screen. The first player creates a new table with the same settings; everyone else sees "Join X's rematch", gets an invite and can join without the password.
- **Recently played with and invites:** the waiting room's Invite opens a QR code, a share link (`/join/<code>`), and the people you played with recently, each with an Invite button. Invited players get an in-app banner, or a push if the app is closed, and skip the table password.
- **Push notifications:** "Your turn", "You've been challenged" and invites, sent only when the app is not on screen. Dead tokens are removed automatically. Needs a new build, and on Android the FCM credentials uploaded with `eas credentials`.
- **Practice vs bots:** from the lobby, 1 to 5 bots, using the same autopilot. Bots accept and throw challenges. It runs on the server, so it needs a connection (not offline).
- **Packages removed:** expo-location, expo-glass-effect, expo-symbols, zod, zod-validation-error, @tanstack/react-query.
- **Not done:** Sentry and analytics need your Sentry account and project key (DSN).
- **Also fixed:** joining a private table from the lobby compared the typed password with the stored hash on the phone, so it always failed. The server now checks it.
- **Socket identity (added after Phase 6):** the app now sends its sign-in token and a protocol version when the socket connects. A signed-in socket can only join its own invite channel and take its own seat, whatever id it sends. Old apps without a token are still let in until `REQUIRE_SOCKET_AUTH=true` is set on the server; turn that on once everyone has updated.
- **"Please update" (§9):** the app sends protocol version 1. Raising `MIN_PROTOCOL` on the server makes older apps show a "Time to update" screen instead of breaking mid-game. Android opens the Play Store page; iOS needs `EXPO_PUBLIC_IOS_STORE_URL` for a button.
- **Translation now also covers** history, sign-in and sign-up, and How to play (which now explains challenges and roast mode too). Only the terms and privacy pages stay in English.
- **Remaining suggestions, built afterwards:**
  - **Reconnecting banner:** a small "Reconnecting… the autopilot covers your turn" pill on every signed-in screen when the live connection has been down for more than 2.5 s.
  - **Bid hints:** while bidding, the panel shows roughly how many points your hand is worth and two tap-to-fill suggestions, "Safe" (what the autopilot would bid) and "Bold". Can be turned off in Settings.
  - **Background music:** a quiet 16-second tabla, sitar and drone loop (`assets/sounds/music.wav`, 689 KB, made by `scripts/generate-sounds.js`). Off by default, switched in Settings; pauses when the app is in the background and dips under voice lines.
  - **Podium confetti:** gold and ruby confetti when the results load (not for the last-place player, and not with reduced motion).
  - **Game analytics** (replaces the Sentry analytics idea): the server keeps one `GameStat` row per game (start, end, why it ended, players, bots, rounds, moves, and how many of them the autopilot played for absent humans). No names or scores. `GET /api/admin/stats?days=7` with header `x-admin-key: <ADMIN_KEY>` returns completion rate, games ended early by reason, average and median length, and the autopilot share. Off unless `ADMIN_KEY` is set.
  - **Still not done:** Sentry crash reporting (needs your account), the app icon and splash (needs your app.json), and host votes when the host is gone (host handover covers it).
- **Guided first game, profile stats and recorded voices (added later):**
  - **Guided game:** new players see a "New to Trick Master?" card in the lobby. "Teach me" starts a short practice game against two bots (10 cards, 2 rounds) with tips at each step: dealing, bidding, play, tricks and scores. Reaching the scores marks it done; Settings → "Play the guided game" brings the card back.
  - **Your stats** (lobby → chart button): win rate, podiums, best and average score, average finish, bids made and streaks, biggest bid made, duels won and lost, 🐔 declines, roasts taken, and your most frequent rival. Worked out on the server from finished games (`GET /api/profiles/stats`); practice games are counted separately. Declined challenges are now counted per game.
  - **Fixed:** an empty default for roast counts was written back on save and could wipe roast hits counted at the same moment.
  - **Recorded voices:** clips go in `assets/voice/bn/<line>/` (played first) or `assets/voice/en/<line>/`, each listed in `assets/voice/CREDITS.md`, then `node scripts/build-voice-clips.js`. Settings → "Phone voice" turns off the robotic fallback. A new recorded-only `roastHit` reaction plays now and then when a roast hit lands. No clips are in the app yet: no free-to-use Bangla meme voices were found online, so they need recording (see docs/VOICE_SCRIPT.md, "Meme and roast lines").

---

## 9. Order of work and rough size

| Phase | What | Depends on | Size |
|---|---|---|---|
| 0 | Engine reliability, autopilot, disconnect fix, tests | none | **M–L** (server-heavy) |
| 1 | Name, tokens, fonts, icon, card art | your name choice | S–M (+ art) |
| 2 | Screen redesign, game screen split, Reanimated/Skia motion | 1 | **L** |
| 3 | Sound manager, SFX, Bengali voice lines | recordings | S (code) + recording time |
| 4 | Roast moments + last-place ceremony | 0, 2, 3 | M |
| 5 | Challenge mode | 0, your answers in 7.2 | M |
| 6 | Emotes, i18n, rematch, notifications, Sentry, bots | 0–2 | M |

Suggested release split:
- **Brain-training branding (added later):** the app no longer calls itself "কার্ড খেলা". Taglines, the share card, sign-in/up, the lobby and invites now pitch a strategy game that trains your brain ("বুদ্ধির খেলা"). The stats screen opens with a Brain score from Prediction, Strategy and Nerve (`components/game/BrainSkills.tsx`, `lib/brainSkills.ts`). Store text is in `docs/STORE_LISTING.md`. Still yours: the app icon (playing cards, A and K, which reads as a casino card game) and the store name in app.json.
- **Audit fixes (added later):** each player now receives only their own hand (`viewFor` on the server) and only members can read a game. The app ignores updates for other tables and out-of-order states (`rev`). Names and table names are length-capped and checked for slurs in English, Banglish and Bangla. Joins can no longer overbook a table, and busy routes are rate-limited. Players can report a table or player and block players: lobby ⋯, the flag in Standings, long-press in the waiting room, and Settings → Blocked players. Crashes are sent to the server (`/api/admin/errors`). Requests time out with a clear message. Touch targets are at least 48 pt and text scaling is capped. Over-the-air updates are set up. The privacy policy and terms are rewritten in both languages (`lib/legal.ts`, published from `docs/`). The steps that need your accounts are in `docs/LAUNCH_SETUP.md`.
- **v2.0:** Phase 0 + 1 + 2 (stable and new look). Ship this to fix the stall bug quickly.
- **v2.1:** Phase 3 + 4 (the fun layer).
- **v2.2:** Phase 5 + 6.

Server and client must be released together for each version. Add a `protocolVersion` in the socket handshake so an old app shows "Please update" instead of breaking mid-game.

## 10. Decisions needed from you
1. App name (3.1): Card Adda / Daak / Haat Khela / your own.
2. Challenge rules in 7.2 (the five questions).
3. Voice audio source (5): record with friends / voice artist / TTS placeholder.
4. Should Roast mode default to ON for private rooms?
