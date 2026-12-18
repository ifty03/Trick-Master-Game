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
}

export const LINES: Record<VoiceLine, LineSet> = {
  yourTurnBid: {
    bn: ["তোমার ডাক কত?", "ডাক দাও, দেখি কত সাহস!"],
    roman: ["Tomar daak koto?", "Daak dao, dekhi koto shahosh!"],
  },
  yourTurnPlay: {
    bn: ["কি রে, চাল দে!", "তোর দান, তাড়াতাড়ি!", "এবার তোমার চাল।"],
    roman: ["Ki re, chaal de!", "Tor daan, taratari!", "Ebar tomar chaal."],
  },
  youDeal: {
    bn: ["এবার তুমি তাস বাটো!", "তাস বাটো, নিজেরে ভালো তাস দিও!"],
    roman: ["Ebar tumi taash bato!", "Taash bato, nijere bhalo taash dio!"],
  },
  otherDeals: {
    bn: ["{name} তাস বাটছে।"],
    roman: ["{name} taash batchhe."],
  },
  bigBid: {
    bn: ["বাপ রে! {name} {bid} ডাক দিল?", "{name}, এত বড় ডাক?"],
    roman: ["Baap re! {name} {bid} daak dilo?", "{name}, eto boro daak?"],
  },
  zeroBid: {
    bn: ["{name} শূন্য? ভয় পেয়েছিস নাকি?", "শূন্য ডাক! {name} ভয় পেয়েছে!"],
    roman: ["{name} shunno? Bhoy peyechhish naki?", "Shunno daak! {name} bhoy peyechhe!"],
  },
  playStarts: {
    bn: ["ডাক শেষ, খেলা শুরু!", "চলো, যুদ্ধ শুরু!"],
    roman: ["Daak shesh, khela shuru!", "Cholo, juddho shuru!"],
  },
  bigCard: {
    bn: ["{name} মারল {card}! ধামাকা!", "ওরে বাবা, {card}!"],
    roman: ["{name} marlo {card}! Dhamaka!", "Ore baba, {card}!"],
  },
  youWonTrick: {
    bn: ["ঝাক্কাস!", "দেখলি তো?", "এইটা আমার!"],
    roman: ["Jhakkas!", "Dekhli to?", "Eita amar!"],
  },
  otherWonTrick: {
    bn: ["{name} নিয়ে গেল!", "{name} এর দখলে।"],
    roman: ["{name} niye gelo!", "{name} er dokhole."],
  },
  roundMade: {
    bn: ["সাবাশ! ডাক মিলে গেছে!", "দারুণ খেলা!"],
    roman: ["Shabash! Daak mile gechhe!", "Darun khela!"],
  },
  roundMissed: {
    bn: ["হইলো না মামা, হইলো না!", "আহা রে, ডাক মিলল না।"],
    roman: ["Hoilo na mama, hoilo na!", "Aha re, daak millo na."],
  },
  gameWon: {
    bn: ["রাজা তুমি!", "চ্যাম্পিয়ন! সবাইকে হারিয়ে দিলে!"],
    roman: ["Raja tumi!", "Champion! Shobai ke hariye dile!"],
  },
  lastPlace: {
    bn: ["তুই তো ডুবে গেছিস!", "পরের বার, মামা, পরের বার!"],
    roman: ["Tui to dube gechhish!", "Porer bar, mama, porer bar!"],
  },
  roastStart: {
    bn: ["ধরা খেয়েছে!", "ধরো ওকে!"],
    roman: ["Dhora kheyechhe!", "Dhoro oke!"],
  },
  nicknameGiven: {
    bn: ["এই যে, আমাদের {nick} আসছে!", "আজ থেকে নাম {nick}!"],
    roman: ["Ei je, amader {nick} aschhe!", "Aaj theke naam {nick}!"],
  },
  revenge: {
    bn: ["প্রতিশোধ নেবো!", "দাঁড়া, দেখাচ্ছি মজা!"],
    roman: ["Protishodh nebo!", "Dara, dekhachhi moja!"],
  },
  lastPlaceCeremony: {
    bn: ["শেষের রাজাকে সবাই সালাম করো!", "এই হলো আজকের শেষের রাজা!"],
    roman: ["Shesh-er Raja ke shobai salam koro!", "Ei holo aajker Shesh-er Raja!"],
  },
  challengeOpen: {
    bn: ["চ্যালেঞ্জ দেওয়ার সময়!", "কে কাকে ধরবে?"],
    roman: ["Challenge dewar shomoy!", "Ke kake dhorbe?"],
  },
  challengeThrown: {
    bn: ["{name} চ্যালেঞ্জ দিল {target}কে!"],
    roman: ["{name} challenge dilo {target} ke!"],
  },
  challengeYou: {
    bn: ["{name} তোকে চ্যালেঞ্জ দিয়েছে! নিবি?", "সাহস আছে? {name} ডাকছে!"],
    roman: ["{name} toke challenge diyechhe! Nibi?", "Shahosh achhe? {name} dakchhe!"],
  },
  challengeAccepted: {
    bn: ["লড়াই শুরু!", "এবার দেখা যাবে কে আসল ওস্তাদ!"],
    roman: ["Lorai shuru!", "Ebar dekha jabe ke ashol ostad!"],
  },
  chickenOut: {
    bn: ["{name} মুরগি! পালিয়ে গেল!", "কক কক কক! {name} ভয় পেয়েছে!"],
    roman: ["{name} murgi! Paliye gelo!", "Kok kok kok! {name} bhoy peyechhe!"],
  },
  // Quick emotes: short reactions, spoken for other players' emotes.
  emoteFire: { bn: ["আগুন!", "জ্বলছে!"], roman: ["Agun!", "Jolchhe!"] },
  emoteLaugh: { bn: ["হা হা হা!", "মজা পাইলাম!"], roman: ["Ha ha ha!", "Moja pailam!"] },
  emoteCry: { bn: ["হায় হায়!", "কান্না পাচ্ছে!"], roman: ["Hay hay!", "Kanna pachchhe!"] },
  emoteClown: { bn: ["জোকার!", "সার্কাস চলছে!"], roman: ["Joker!", "Circus cholchhe!"] },
  emoteClap: { bn: ["দারুণ!", "সাবাশ!"], roman: ["Darun!", "Shabash!"] },
  emoteAngry: { bn: ["মেজাজ খারাপ!", "রাগ উঠছে!"], roman: ["Mejaj kharap!", "Rag uthchhe!"] },
  emoteThink: { bn: ["হুম্‌ম…", "ভাবতে দাও!"], roman: ["Hummm…", "Bhabte dao!"] },
  emotePray: { bn: ["দোয়া করো!", "আল্লাহ বাঁচাও!"], roman: ["Doa koro!", "Allah bachao!"] },
  gameOver: {
    bn: ["খেলা শেষ! {name} জিতল!"],
    roman: ["Khela shesh! {name} jitlo!"],
  },
  roastHit: { bn: ["উফ!", "লাগছে রে!"], roman: ["Uff!", "Lagche re!"] },
};

/** Lines that only play when a recording exists (too frequent for the phone's voice). */
export const RECORDED_ONLY: ReadonlySet<VoiceLine> = new Set<VoiceLine>(["roastHit"]);


export function fillLine(text: string, vars: Record<string, string | number> = {}) {
  return text.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
}
