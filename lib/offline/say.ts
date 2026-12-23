// The rules and the nearby link speak English. On a phone set to Bangla,
// this turns what they say into Bangla just before it is shown.
import { languagePref } from "@/lib/prefs";

const BN: Record<string, string> = {
  "Not your turn": "এখন তোমার পালা না",
  "Not your turn to bid": "এখন তোমার ডাকার পালা না",
  "Not in bidding phase": "ডাকার সময় শেষ",
  "Not in dealing phase": "কার্ড বাঁটা হয়ে গেছে",
  "Not in playing phase": "এখন কার্ড খেলার সময় না",
  "Not in the challenge window": "চ্যালেঞ্জের সময় শেষ",
  "Game is not in scoring phase": "পরের রাউন্ড শুরু হয়ে গেছে",
  "Bid must be a non-negative whole number": "ডাক শূন্য বা তার বেশি পূর্ণ সংখ্যা হতে হবে",
  "Card not in your hand": "এই কার্ড তোমার হাতে নেই",
  "Challenges are closed": "চ্যালেঞ্জের সময় শেষ",
  "That player is not in this game": "ও এই খেলায় নেই",
  "You can't challenge yourself": "নিজেকে চ্যালেঞ্জ করা যায় না",
  "You already threw a challenge this round": "এই রাউন্ডে তুমি আগেই চ্যালেঞ্জ করেছ",
  "No challenge to answer": "উত্তর দেওয়ার মতো চ্যালেঞ্জ নেই",
  "Too late: the challenge expired": "দেরি হয়ে গেছে, চ্যালেঞ্জের সময় শেষ",
  "You are not in this game": "তুমি এই খেলায় নেই",
  "Game not found": "খেলাটা পাওয়া গেল না",
  "A table needs at least 2 players": "টেবিলে অন্তত ২ জন লাগবে",
  "Only the host can do this": "এটা শুধু হোস্ট করতে পারে",
  "Only the host can start the game": "খেলা শুধু হোস্ট শুরু করতে পারে",
  "A game is already running": "একটা খেলা চলছে",
  "You need at least one more player or a bot": "আরেকজন খেলোয়াড় বা একটা বট লাগবে",
  "Reconnecting to the host's phone…": "হোস্টের ফোনে আবার যুক্ত হচ্ছে…",
  "The host's phone didn't answer": "হোস্টের ফোন সাড়া দেয়নি",
  "The table is closed": "টেবিল বন্ধ হয়ে গেছে",
  "This table is closed": "টেবিল বন্ধ হয়ে গেছে",
  "This isn't available offline": "এটা ইন্টারনেট ছাড়া চলে না",
  "That didn't work": "হলো না, আবার চেষ্টা করো",
};

/** Messages with a player's name in them. */
const BN_NAMED: [RegExp, (name: string) => string][] = [
  [/^(.+) bid 0 and can't be challenged$/, (n) => `${n} শূন্য ডেকেছে, তাই চ্যালেঞ্জ করা যাবে না`],
  [/^(.+) is away and can't be challenged$/, (n) => `${n} এখন নেই, তাই চ্যালেঞ্জ করা যাবে না`],
  [/^You challenged (.+) last round\. Pick someone else$/, (n) => `গত রাউন্ডে ${n}-কে চ্যালেঞ্জ করেছ। এবার অন্য কাউকে বেছে নাও`],
  [/^(.+) has already been challenged$/, (n) => `${n}-কে আগেই চ্যালেঞ্জ করা হয়েছে`],
];

export function say(message: string): string {
  if (languagePref.get() !== "bn") return message;
  if (BN[message]) return BN[message];
  for (const [re, bn] of BN_NAMED) {
    const m = re.exec(message);
    if (m) return bn(m[1]);
  }
  return message;
}
