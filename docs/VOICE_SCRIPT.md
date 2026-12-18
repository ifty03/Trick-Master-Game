# Trick Master: Bengali announcer recording script

Until recordings exist, the app speaks these lines with text-to-speech: in Bengali when the phone has a Bengali voice (most Android phones can download one under Settings → Text-to-speech), otherwise in Banglish with the phone's default voice. Real recordings sound far better, and each one replaces the text-to-speech for its line.

## How to record

- **Who:** 2–3 friends with different voices. Play it up, like a friend heckling across the table. Over-act a little.
- **Where:** a quiet room with soft furnishings (a bedroom or a car works well). Phone held 20–30 cm from the mouth, slightly to the side.
- **App:** the phone's voice recorder is fine. Leave about half a second of silence at the start and end.
- **Format:** `.m4a` (or `.mp3`), mono. Keep each clip under 2 seconds where you can.
- **Names:** recorded lines are **generic**: skip the player's name (e.g. say "Baap re! Eto boro daak?" rather than "Baap re! Rafi 120 daak dilo?").
- **Files:** put each clip in a folder named after its line, Bangla in `assets/voice/bn/<line>/`, English in `assets/voice/en/<line>/`. Any file name works, e.g. `assets/voice/bn/youWonTrick/rafi_1.m4a`. Add a row for every file to `assets/voice/CREDITS.md` (who recorded it, or where it came from and its licence), then run:

  ```
  node scripts/build-voice-clips.js
  ```

  The app plays a Bangla clip when the line has one, otherwise an English clip, otherwise the phone's voice (which can be turned off in Settings → Phone voice). Or send me the files and I'll add them.
- **Licence:** only your own recordings, or clips whose licence allows a commercial app (CC0, or one you bought). No clips from films, TV, songs or other people's videos: the owners can get the app removed from the stores.

Record **at least 2 takes** of each line (different readers or a different feel). The app picks one at random and never plays the same one twice in a row.

## The lines

| Line (file name) | When it plays | Say (Bengali) | Banglish | Feel |
|---|---|---|---|---|
| `yourTurnBid` | Your turn to bid | তোমার ডাক কত? · ডাক দাও, দেখি কত সাহস! | Tomar daak koto? · Daak dao, dekhi koto shahosh! | teasing |
| `yourTurnPlay` | Your turn to play a card | কি রে, চাল দে! · তোর দান, তাড়াতাড়ি! · এবার তোমার চাল। | Ki re, chaal de! · Tor daan, taratari! · Ebar tomar chaal. | impatient friend |
| `youDeal` | You're the dealer | এবার তুমি তাস বাটো! · তাস বাটো, নিজেরে ভালো তাস দিও! | Ebar tumi taash bato! · Taash bato, nijere bhalo taash dio! | sly |
| `otherDeals` | Someone else deals | তাস বাটছে। | (name) taash batchhe. | flat |
| `bigBid` | Someone bids big | বাপ রে! এত বড় ডাক? | Baap re! Eto boro daak? | shocked |
| `zeroBid` | Someone bids zero | শূন্য? ভয় পেয়েছিস নাকি? | Shunno? Bhoy peyechhish naki? | mocking |
| `playStarts` | Bidding over, play begins | ডাক শেষ, খেলা শুরু! · চলো, যুদ্ধ শুরু! | Daak shesh, khela shuru! · Cholo, juddho shuru! | announcer, big |
| `bigCard` | Someone plays a huge card | ওরে বাবা! ধামাকা! | Ore baba! Dhamaka! | excited |
| `youWonTrick` | You win a trick | ঝাক্কাস! · দেখলি তো? · এইটা আমার! | Jhakkas! · Dekhli to? · Eita amar! | cocky |
| `otherWonTrick` | Someone else wins a trick | নিয়ে গেল! · ওর দখলে। | Niye gelo! · Or dokhole. | grudging |
| `roundMade` | You made your bid | সাবাশ! ডাক মিলে গেছে! · দারুণ খেলা! | Shabash! Daak mile gechhe! · Darun khela! | proud |
| `roundMissed` | You missed your bid | হইলো না মামা, হইলো না! · আহা রে, ডাক মিলল না। | Hoilo na mama, hoilo na! · Aha re, daak millo na. | pitying, comic |
| `gameWon` | You won the game | রাজা তুমি! · চ্যাম্পিয়ন! সবাইকে হারিয়ে দিলে! | Raja tumi! · Champion! Shobai ke hariye dile! | royal herald |
| `lastPlace` | You came last | তুই তো ডুবে গেছিস! · পরের বার, মামা, পরের বার! | Tui to dube gechhish! · Porer bar, mama, porer bar! | roasting |
| `gameOver` | The game ends (you didn't win) | খেলা শেষ! | Khela shesh! | announcer |

Change any line to how your group really talks: edit the same line in `lib/voiceLines.ts` so the text-to-speech matches.

## Meme and roast lines (record these first)

Folder: `assets/voice/bn/<line>/` (or `en/`). The text is a starting point: say it however is funniest in your group. These lines carry the jokes, so a real voice makes the biggest difference here.

| Line (folder) | When it plays | Say (Bengali) | Banglish |
|---|---|---|---|
| `roastStart` | Roast round begins | ধরা খেয়েছে! | Dhora kheyechhe! |
| `roastHit` | A slap/chappal/egg lands (short reaction, 0.5–1 s) | উফ! | Uff! |
| `nicknameGiven` | Someone gets a nickname | এই যে, আমাদের {nick} আসছে! | Ei je, amader {nick} aschhe! |
| `revenge` | Someone swears revenge | প্রতিশোধ নেবো! | Protishodh nebo! |
| `lastPlaceCeremony` | Last-place ceremony | শেষের রাজাকে সবাই সালাম করো! | Shesh-er Raja ke shobai salam koro! |
| `lastPlace` | You came last | তুই তো ডুবে গেছিস! | Tui to dube gechhish! |
| `roundMissed` | You missed your bid | হইলো না মামা, হইলো না! | Hoilo na mama, hoilo na! |
| `bigBid` | Someone bids big | বাপ রে! {name} {bid} ডাক দিল? | Baap re! {name} {bid} daak dilo? |
| `zeroBid` | Someone bids 0 | {name} শূন্য? ভয় পেয়েছিস নাকি? | {name} shunno? Bhoy peyechhish naki? |
| `challengeThrown` | A challenge is thrown | {name} চ্যালেঞ্জ দিল {target}কে! | {name} challenge dilo {target} ke! |
| `challengeYou` | You are challenged | {name} তোকে চ্যালেঞ্জ দিয়েছে! নিবি? | {name} toke challenge diyechhe! Nibi? |
| `challengeAccepted` | Challenge accepted | লড়াই শুরু! | Lorai shuru! |
| `chickenOut` | Challenge declined (🐔) | {name} মুরগি! পালিয়ে গেল! | {name} murgi! Paliye gelo! |
| `emoteFire` | 🔥 emote | আগুন! | Agun! |
| `emoteLaugh` | 😂 emote | হা হা হা! | Ha ha ha! |
| `emoteCry` | 😭 emote | হায় হায়! | Hay hay! |
| `emoteClown` | 🤡 emote | জোকার! | Joker! |
| `emoteClap` | 👏 emote | দারুণ! | Darun! |
| `emoteAngry` | 😡 emote | মেজাজ খারাপ! | Mejaj kharap! |
| `emoteThink` | 🤔 emote | হুম্‌ম… | Hummm… |
| `emotePray` | 🙏 emote | দোয়া করো! | Doa koro! |

## Coming in later phases

- **Phase 4, roast moments:** slap / punch reactions and nickname call-outs ("Ei je, amader ___ aschhe!").
- **Phase 5, challenges:** "Challenge! Ebar dekhi koto dom!", plus the 🐔 chicken line for a declined challenge ("Murgi! Bhoy peye palali?"). The chicken *sound* is already in `assets/sounds/chicken.wav`.
