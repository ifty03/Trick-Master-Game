// The announcer's lines. Each event has a few variants, picked at random.
//   bn    – Bengali script, spoken by a Bengali text-to-speech voice when the phone has one
//   roman – the same line in Banglish, spoken by the default voice when it doesn't
// {name}, {bid} and {card} are filled in when spoken.
//
// Recorded clips replace text-to-speech for a line: put them in
// assets/voice/bn/<line>/ or assets/voice/en/<line>/ and run
// scripts/build-voice-clips.js (see docs/VOICE_SCRIPT.md). Recorded clips are
// generic, so they leave out the player's name.

export type VoiceLine =
  | "yourTurnBid"
  | "yourTurnPlay"
  | "youDeal"
  | "otherDeals"
  | "bigBid"
  | "zeroBid"
  | "playStarts"
  | "bigCard"
  | "youWonTrick"
  | "otherWonTrick"
  | "roundMade"
  | "roundMissed"
  | "gameWon"
  | "lastPlace"
  | "gameOver"
  | "roastStart"
  | "nicknameGiven"
  | "revenge"
  | "lastPlaceCeremony"
  | "challengeOpen"
  | "challengeThrown"
  | "challengeYou"
  | "challengeAccepted"
  | "chickenOut"
  | "emoteFire"
  | "emoteLaugh"
  | "emoteCry"
  | "emoteClown"
  | "emoteClap"
  | "emoteAngry"
  | "emoteThink"
  | "emotePray"
  /** A short reaction when a roast hit lands. Recorded clips only: never spoken by the phone. */
  | "roastHit";

export interface LineSet {
  bn: string[];
  roman: string[];
  /** English, for players who chose English (the voice and the phone's speech). */
  en: string[];
}

export const LINES: Record<VoiceLine, LineSet> = {
  yourTurnBid: {
    bn: ["তোমার ডাক কত?", "ডাক দাও, দেখি কত সাহস!"],
    roman: ["Tomar daak koto?", "Daak dao, dekhi koto shahosh!"],
    en: ["Your call. How many?", "Time to bid. Show some nerve!"],
  },
  yourTurnPlay: {
    bn: ["কি রে, চাল দে!", "তোর দান, তাড়াতাড়ি!", "এবার তোমার চাল।"],
    roman: ["Ki re, chaal de!", "Tor daan, taratari!", "Ebar tomar chaal."],
    en: ["Your move!", "Come on, play a card!", "Your turn."],
  },
  youDeal: {
    bn: ["এবার তুমি কার্ড বাটো!", "কার্ড বাটো, নিজেরে ভালো কার্ড দিও!"],
    roman: ["Ebar tumi card bato!", "Card bato, nijere bhalo card dio!"],
    en: ["You're dealing!", "Deal them out. Keep the good ones!"],
  },
  otherDeals: {
    bn: ["{name} কার্ড বাটছে।", "কার্ড বাটা হচ্ছে।"],
    roman: ["{name} card batchhe.", "Card bata hochchhe."],
    en: ["{name} is dealing.", "Cards are coming out!"],
  },
  bigBid: {
    bn: ["বাপ রে! {name} {bid} ডাক দিল?", "{name}, এত বড় ডাক?", "বাপ রে, এত বড় ডাক!"],
    roman: ["Baap re! {name} {bid} daak dilo?", "{name}, eto boro daak?", "Baap re, eto boro daak!"],
    en: ["Whoa! {name} bid {bid}?", "That's a big bid!"],
  },
  zeroBid: {
    bn: ["{name} শূন্য? ভয় পেয়েছিস নাকি?", "শূন্য ডাক! {name} ভয় পেয়েছে!", "শূন্য ডাক! ভয় পেল নাকি?"],
    roman: ["{name} shunno? Bhoy peyechhish naki?", "Shunno daak! {name} bhoy peyechhe!", "Shunno daak! Bhoy pelo naki?"],
    en: ["{name} bid zero? Scared?", "Zero! Playing it safe!"],
  },
  playStarts: {
    bn: ["ডাক শেষ, খেলা শুরু!", "চলো, যুদ্ধ শুরু!"],
    roman: ["Daak shesh, khela shuru!", "Cholo, juddho shuru!"],
    en: ["Bids are in. Let's play!", "Game on!"],
  },
  bigCard: {
    bn: ["{name} মারল {card}! ধামাকা!", "ওরে বাবা, {card}!", "ওরে বাবা, কী কার্ড!"],
    roman: ["{name} marlo {card}! Dhamaka!", "Ore baba, {card}!", "Ore baba, ki card!"],
    en: ["{name} played {card}! Boom!", "Whoa, what a card!"],
  },
  youWonTrick: {
    bn: ["ঝাক্কাস!", "দেখলি তো?", "এইটা আমার!"],
    roman: ["Jhakkas!", "Dekhli to?", "Eita amar!"],
    en: ["Nice!", "Got it!", "That one's yours!"],
  },
  otherWonTrick: {
    bn: ["{name} নিয়ে গেল!", "{name} এর দখলে।", "নিয়ে গেল!"],
    roman: ["{name} niye gelo!", "{name} er dokhole.", "Niye gelo!"],
    en: ["{name} takes it!", "Taken!"],
  },
  roundMade: {
    bn: ["সাবাশ! ডাক মিলে গেছে!", "দারুণ খেলা!"],
    roman: ["Shabash! Daak mile gechhe!", "Darun khela!"],
    en: ["Spot on! Bid made!", "Great round!"],
  },
  roundMissed: {
    bn: ["হইলো না মামা, হইলো না!", "আহা রে, ডাক মিলল না।"],
    roman: ["Hoilo na mama, hoilo na!", "Aha re, daak millo na."],
    en: ["So close! Missed it.", "Oh no, not this time."],
  },
  gameWon: {
    bn: ["রাজা তুমি!", "চ্যাম্পিয়ন! সবাইকে হারিয়ে দিলে!"],
    roman: ["Raja tumi!", "Champion! Shobai ke hariye dile!"],
    en: ["You're the king!", "Champion! You beat them all!"],
  },
  lastPlace: {
    bn: ["তুই তো ডুবে গেছিস!", "পরের বার, মামা, পরের বার!"],
    roman: ["Tui to dube gechhish!", "Porer bar, mama, porer bar!"],
    en: ["Ouch, last place!", "Next time, next time!"],
  },
  roastStart: {
    bn: ["ধরা খেয়েছে!", "ধরো ওকে!"],
    roman: ["Dhora kheyechhe!", "Dhoro oke!"],
    en: ["Got caught!", "Get them!"],
  },
  nicknameGiven: {
    bn: ["এই যে, আমাদের {nick} আসছে!", "আজ থেকে নাম {nick}!", "নতুন নাম পাওয়া গেল!"],
    roman: ["Ei je, amader {nick} aschhe!", "Aaj theke naam {nick}!", "Notun naam pawa gelo!"],
    en: ["Here comes our {nick}!", "New nickname unlocked!"],
  },
  revenge: {
    bn: ["প্রতিশোধ নেবো!", "দাঁড়া, দেখাচ্ছি মজা!"],
    roman: ["Protishodh nebo!", "Dara, dekhachhi moja!"],
    en: ["I'll get my revenge!", "Just you wait!"],
  },
  lastPlaceCeremony: {
    bn: ["শেষের রাজাকে সবাই সালাম করো!", "এই হলো আজকের শেষের রাজা!"],
    roman: ["Shesh-er Raja ke shobai salam koro!", "Ei holo aajker Shesh-er Raja!"],
    en: ["All hail the King of Last Place!", "Here's today's King of Last Place!"],
  },
  challengeOpen: {
    bn: ["চ্যালেঞ্জ দেওয়ার সময়!", "কে কাকে ধরবে?"],
    roman: ["Challenge dewar shomoy!", "Ke kake dhorbe?"],
    en: ["Challenge time!", "Who will call out whom?"],
  },
  challengeThrown: {
    bn: ["{name} চ্যালেঞ্জ দিল {target}কে!", "চ্যালেঞ্জ দেওয়া হলো!"],
    roman: ["{name} challenge dilo {target} ke!", "Challenge dewa holo!"],
    en: ["{name} challenges {target}!", "A challenge has been thrown!"],
  },
  challengeYou: {
    bn: ["{name} তোকে চ্যালেঞ্জ দিয়েছে! নিবি?", "সাহস আছে? {name} ডাকছে!", "তোমাকে চ্যালেঞ্জ দিয়েছে! নেবে?"],
    roman: ["{name} toke challenge diyechhe! Nibi?", "Shahosh achhe? {name} dakchhe!", "Tomake challenge diyechhe! Nebe?"],
    en: ["{name} challenged you! Accept?", "You've been challenged!"],
  },
  challengeAccepted: {
    bn: ["লড়াই শুরু!", "এবার দেখা যাবে কে আসল ওস্তাদ!"],
    roman: ["Lorai shuru!", "Ebar dekha jabe ke ashol ostad!"],
    en: ["It's on!", "Now we'll see who's the real master!"],
  },
  chickenOut: {
    bn: ["{name} মুরগি! পালিয়ে গেল!", "কক কক কক! {name} ভয় পেয়েছে!", "কক কক কক! ভয় পেয়ে পালালো!"],
    roman: ["{name} murgi! Paliye gelo!", "Kok kok kok! {name} bhoy peyechhe!", "Kok kok kok! Bhoy peye palalo!"],
    en: ["{name} chickened out!", "Bawk bawk! Too scared!"],
  },
  // Quick emotes: short reactions, spoken for other players' emotes.
  emoteFire: { bn: ["আগুন!", "জ্বলছে!"], roman: ["Agun!", "Jolchhe!"], en: ["On fire!", "Hot hot hot!"] },
  emoteLaugh: { bn: ["হা হা হা!", "মজা পাইলাম!"], roman: ["Ha ha ha!", "Moja pailam!"], en: ["Ha ha ha!", "That's hilarious!"] },
  emoteCry: { bn: ["হায় হায়!", "কান্না পাচ্ছে!"], roman: ["Hay hay!", "Kanna pachchhe!"], en: ["Oh no!", "I could cry!"] },
  emoteClown: { bn: ["জোকার!", "সার্কাস চলছে!"], roman: ["Joker!", "Circus cholchhe!"], en: ["What a clown!", "Circus time!"] },
  emoteClap: { bn: ["দারুণ!", "সাবাশ!"], roman: ["Darun!", "Shabash!"], en: ["Brilliant!", "Well played!"] },
  emoteAngry: { bn: ["মেজাজ খারাপ!", "রাগ উঠছে!"], roman: ["Mejaj kharap!", "Rag uthchhe!"], en: ["Not happy!", "Grrr!"] },
  emoteThink: { bn: ["হুম্‌ম…", "ভাবতে দাও!"], roman: ["Hummm…", "Bhabte dao!"], en: ["Hmmm…", "Let me think!"] },
  emotePray: { bn: ["দোয়া করো!", "আল্লাহ বাঁচাও!"], roman: ["Doa koro!", "Allah bachao!"], en: ["Fingers crossed!", "Please, please!"] },
  gameOver: {
    bn: ["খেলা শেষ! {name} জিতল!", "খেলা শেষ!"],
    roman: ["Khela shesh! {name} jitlo!", "Khela shesh!"],
    en: ["Game over! {name} wins!", "That's the game!"],
  },
  roastHit: { bn: ["উফ!", "লাগছে রে!"], roman: ["Uff!", "Lagche re!"], en: ["Oof!", "Ouch!"] },
};

/** Lines that only play when a recording exists (too frequent for the phone's voice). */
export const RECORDED_ONLY: ReadonlySet<VoiceLine> = new Set<VoiceLine>(["roastHit"]);


export function fillLine(text: string, vars: Record<string, string | number> = {}) {
  return text.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
}
