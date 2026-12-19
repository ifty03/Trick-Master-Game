# ChatGPT image prompts: Trick Master

**Pitch:** a card game that trains your brain. Every image should say *card game* at first glance, with the brain or strategy as the twist.

Paste each prompt into ChatGPT as it is; the shared style is already included. When an image is ready, save it at the path under **Put it at**, or send it to me and I'll put it in place. Keep `assets/images/icon.png` as a 1024×1024 PNG: app.json already points there for the icon, splash, Android icon and favicon.

**Shared style:** *Royal Mughal luxury style, deep maroon-to-black background (#3A0F1D to #12040A), polished gold metal (#F0D08A highlights, #9C6A26 shadows), soft warm glow, subtle jali lattice pattern, premium, modern, clean.*

**Cards: show them, the way this game uses them.** Trick Master's cards are numbered (5, 10, 15 … 100), so prefer **gold-edged cards showing big numbers** over aces and kings. That way the images match the real game, and the app looks like a skill game rather than poker.

**Never in any image:** poker chips, coins, money, dice, roulette, slot machines, "casino" or "jackpot" words, alcohol. They put the app under gambling rules in both stores.

---

## 1. App icon (most important)

**Put it at:** `assets/images/icon.png`. **Size:** 1024×1024 PNG, square, no transparency.

```
Design a premium mobile app icon for "Trick Master", a card game that trains your brain.

Subject: a fan of three elegant playing cards, slightly tilted, with deep maroon faces and polished gold edges. The front card shows a big gold number "100". A glowing gold brain, seen from the top with clearly defined folds, rises from behind the cards, as if the cards are powered by the mind. A thin gold ring frames the whole emblem.

Style: Royal Mughal luxury style, deep maroon-to-black radial background (#3A0F1D center to #12040A edges), polished gold metal (#F0D08A highlights, #9C6A26 shadows), soft warm glow behind the brain, very subtle jali lattice in the background, premium, modern, clean.

Rules: square 1024x1024, full-bleed background (no transparency, no rounded corners, the store rounds them). No words, no letters (the number on the card is fine). No aces, kings or suit symbols, no poker chips, coins or dice. Keep every important detail inside the central 66% so it survives Android's circle crop. It must read clearly at 48x48 pixels: bold shapes, strong contrast, no fine clutter.
```

If ChatGPT adds words or makes it busy, reply: *"Remove all text except the number. Make the cards and brain bigger and simpler."*

**Other ideas for the same prompt** (replace the "Subject" paragraph):
- *A single tall gold-edged card standing upright; on its face, instead of a number, a glowing gold brain. A small Mughal crown sits on top of the card.*
- *A gold brain whose folds are made of overlapping small playing cards, like a mosaic.*
- *Two gold-edged cards crossed like an "X", with a glowing gold brain in the center where they meet.*
- *A hand of five fanned gold cards, and above them a gold thought bubble containing a lightbulb.*

## 2. Android adaptive icon foreground (optional, sharper on Android)

**Size:** 1024×1024 PNG **with a transparent background**. Send it to me: I'll add it and point app.json at it, since that file holds your own edits.

```
Same emblem as the app icon (gold-edged cards with the glowing gold brain and the gold ring), but ONLY the emblem on a fully transparent background. No background color, no glow outside the ring, no words. Keep everything inside the central 60% of a 1024x1024 canvas.
```

## 3. Splash screen

**Size:** 1284×2778 PNG (portrait). Send it to me and I'll wire it in. For now the splash reuses the icon.

```
Mobile app splash screen, portrait 1284x2778. Deep maroon-to-black background (#3A0F1D to #12040A) with a very subtle gold jali lattice pattern fading toward the edges. A few gold-edged playing cards with big gold numbers (25, 60, 100) drift softly in the background, slightly blurred. In the exact center, the app emblem: a fan of gold-edged cards with a glowing gold brain rising behind them, about 35% of the screen width. Below it, an elegant gold serif wordmark "Trick Master" and under that a small line "The card game that trains your brain". Lots of empty space, premium Royal Mughal style. No chips, coins or dice, no other text.
```

## 4. Google Play feature graphic

**Size:** 1024×500 PNG or JPG. Upload it in Play Console → Store listing → Graphics.

```
Google Play feature graphic, exactly 1024x500, landscape. Left side: elegant gold serif wordmark "Trick Master" with the tagline "The card game that trains your brain" beneath it. Right side: a round royal table seen at an angle, with gold-edged playing cards showing big numbers fanned across it, and three or four stylish silhouettes of friends around it, one confidently laying down a card. A glowing gold brain emblem floats above the table. Royal Mughal luxury style, deep maroon-to-black background, subtle jali lattice, polished gold accents, premium and modern. Keep all text inside the middle 80%. No poker chips, coins, dice or money.
```

Bangla tagline: **"কার্ডে খেলো, বুদ্ধি বাড়াও"** ("Play cards, grow your brain"). ChatGPT often misspells Bengali letters, so check every letter. Or ask it to leave the space empty and I'll add the Bangla text myself.

## 5. Store screenshot backgrounds

**Size:** 1290×2796 (portrait). These go behind real app screenshots. Send them to me and I'll place the screenshots and captions on top (captions are in `docs/STORE_LISTING.md`).

```
Vertical background for an app store screenshot, 1290x2796. Deep maroon-to-black gradient (#3A0F1D to #12040A), subtle gold jali lattice pattern, a soft gold glow behind the middle where a phone screenshot will sit. Two or three gold-edged playing cards with big gold numbers float near the corners, partly cut off by the edge and slightly blurred. Faint gold sparkles near the top. Empty top 20% for a caption. No text, no phone, no chips or coins. Royal Mughal luxury style.
```

Then reply: *"Make 6 variations, with the cards in different corners."*

## 6. Promo picture for social media and WhatsApp

**Size:** 1080×1080.

```
Square 1080x1080 social media post for "Trick Master", a card game that trains your brain. Four young Bangladeshi friends at a cozy adda night around a round table covered with gold-edged numbered playing cards. One friend triumphantly slaps down the winning card, another covers their face in mock shame, the others laugh. A glowing gold brain emblem floats above the table. Warm maroon and gold lighting, Royal Mughal interior details (arches, jali screens), premium cinematic look. Headline in elegant gold serif: "Who's the real mastermind?" No poker chips, coins, money, dice or alcohol.
```

---

### Quick checklist before you use an image

- It looks like a card game at first glance, and the brain is still clear.
- Cards show numbers, not aces or kings, to match the real game.
- No chips, coins, money or dice anywhere.
- The icon has no words, and you can recognize it at fingertip size.
- It uses the same maroon and gold as the app.
- Any Bangla text is spelled correctly.
