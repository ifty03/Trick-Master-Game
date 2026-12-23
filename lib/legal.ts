// Terms and privacy policy, in English and Bangla. The same text is published at
// docs/privacy.html and docs/terms.html for the store listings: keep them in step.

export const LEGAL_UPDATED = { en: "Last updated 18 December 2026", bn: "সর্বশেষ হালনাগাদ ১৮ ডিসেম্বর ২০২৬" };

/** Public copies, for "Read on the web" and the store listings. */
export const PRIVACY_URL = process.env.EXPO_PUBLIC_PRIVACY_URL ?? "https://ifty03.github.io/Trick-Master-Game/privacy.html";
export const TERMS_URL = process.env.EXPO_PUBLIC_TERMS_URL ?? "https://ifty03.github.io/Trick-Master-Game/terms.html";
export const SUPPORT_EMAIL = process.env.EXPO_PUBLIC_SUPPORT_EMAIL ?? "";

export interface LegalSection {
  title: [string, string];
  body: [string, string];
}

export const PRIVACY: LegalSection[] = [
  {
    title: ["What we collect", "আমরা কী সংগ্রহ করি"],
    body: [
      "Your account: email address, username and profile picture, through our sign-in provider Clerk (including Google sign-in if you use it). Your games: tables you create or join, bids, cards played, scores, roasts and challenges, and the stats worked out from them. Your phone's push notification token, if you allow notifications. Crash reports: the error, the screen, your phone type and the app version. Reports you send, and the players you block.",
      "তোমার অ্যাকাউন্ট: ইমেইল, ইউজারনেম ও প্রোফাইল ছবি, আমাদের সাইন-ইন সেবা Clerk-এর মাধ্যমে (Google দিয়ে ঢুকলে সেটাও)। তোমার খেলা: যে টেবিল খোলো বা যোগ দাও, ডাক, খেলা কার্ড, স্কোর, রোস্ট ও চ্যালেঞ্জ, আর সেগুলো থেকে হিসাব করা পরিসংখ্যান। নোটিফিকেশন চালু করলে ফোনের পুশ টোকেন। ক্র্যাশ রিপোর্ট: সমস্যাটা, কোন স্ক্রিন, ফোনের ধরন ও অ্যাপের সংস্করণ। তোমার পাঠানো রিপোর্ট আর যাদের ব্লক করেছ।",
    ],
  },
  {
    title: ["How we use it", "কীভাবে ব্যবহার করি"],
    body: [
      "Only to run the game: to sign you in, seat you at tables, show standings, history and stats, send invites and \"your turn\" notifications, fix crashes, and act on reports. No ads, no tracking across other apps, and we never sell your data.",
      "শুধু খেলা চালাতে: সাইন ইন, টেবিলে বসানো, অবস্থান, ইতিহাস ও পরিসংখ্যান দেখানো, আমন্ত্রণ ও \"তোমার পালা\" নোটিফিকেশন পাঠানো, ক্র্যাশ ঠিক করা আর রিপোর্টের ব্যবস্থা নেওয়া। কোনো বিজ্ঞাপন নেই, অন্য অ্যাপে তোমাকে অনুসরণ করা হয় না, আর তোমার তথ্য কখনো বিক্রি করা হয় না।",
    ],
  },
  {
    title: ["What other players see", "অন্য খেলোয়াড়েরা কী দেখে"],
    body: [
      "Your username and picture, your bids and scores at tables you play, and your name in the results of games you played. In a game with friends nearby, the name you type goes only to the phones at that table, not to our servers. They never see your email, and nobody sees your cards until you play them.",
      "তোমার ইউজারনেম ও ছবি, যে টেবিলে খেলো সেখানে তোমার ডাক ও স্কোর, আর তোমার খেলা গেমের ফলাফলে তোমার নাম। পাশের বন্ধুদের সাথে খেললে তোমার লেখা নাম শুধু ওই টেবিলের ফোনগুলোতে যায়, আমাদের সার্ভারে না। তোমার ইমেইল কেউ দেখে না, আর কার্ড না খেলা পর্যন্ত কেউ তোমার কার্ড দেখে না।",
    ],
  },
  {
    title: ["Who handles it for us", "কারা আমাদের হয়ে তথ্য রাখে"],
    body: [
      "Clerk (sign-in), MongoDB Atlas (database), Render (game server) and Expo (push notifications and app updates). They process data only to provide these services.",
      "Clerk (সাইন-ইন), MongoDB Atlas (ডেটাবেস), Render (গেম সার্ভার) আর Expo (পুশ নোটিফিকেশন ও অ্যাপ আপডেট)। তারা শুধু এই সেবা দিতে তথ্য ব্যবহার করে।",
    ],
  },
  {
    title: ["How long we keep it", "কতদিন রাখি"],
    body: [
      "Crash reports: 30 days. Everything else: until you delete your account. Delete your account in Settings and we remove your profile, push tokens, block list and seats at open tables. Your name stays in the results of games you already played, because those results belong to the other players too.",
      "ক্র্যাশ রিপোর্ট: ৩০ দিন। বাকি সব: অ্যাকাউন্ট মুছে না ফেলা পর্যন্ত। সেটিংস থেকে অ্যাকাউন্ট মুছলে তোমার প্রোফাইল, পুশ টোকেন, ব্লক তালিকা আর খোলা টেবিলের আসন মুছে যায়। আগে খেলা গেমের ফলাফলে তোমার নাম থেকে যায়, কারণ সেই ফলাফল অন্য খেলোয়াড়দেরও।",
    ],
  },
  {
    title: ["Children", "শিশুরা"],
    body: [
      "Trick Master is not meant for children under 13, and we don't knowingly collect their data.",
      "Trick Master ১৩ বছরের কম বয়সীদের জন্য নয়, আর আমরা জেনেশুনে তাদের তথ্য সংগ্রহ করি না।",
    ],
  },
];

export const TERMS: LegalSection[] = [
  {
    title: ["The game", "খেলা"],
    body: [
      "Trick Master is a free card game of skill and strategy. There is no real money, betting or prizes, and nothing in the game can be bought or cashed out.",
      "Trick Master একটি বিনামূল্যের দক্ষতা ও কৌশলের কার্ডের খেলা। এতে কোনো আসল টাকা, বাজি বা পুরস্কার নেই, আর খেলার কিছুই কেনা বা টাকায় ভাঙানো যায় না।",
    ],
  },
  {
    title: ["Be a good player", "ভালো খেলোয়াড় হও"],
    body: [
      "Roasts are for fun between friends. No hateful, sexual or threatening usernames or table names, no harassment, and no cheating or hacking. Report anyone who breaks this (lobby: ⋯ on a table; in a game: the flag in Standings; waiting room: long-press a player), and block them if you like. We may rename or remove tables and accounts that break these rules.",
      "রোস্ট বন্ধুদের মজার জন্য। ঘৃণা, যৌন বা হুমকিমূলক ইউজারনেম বা টেবিলের নাম চলবে না, কাউকে হয়রানি নয়, প্রতারণা বা হ্যাকিং নয়। কেউ নিয়ম ভাঙলে রিপোর্ট করো (লবি: টেবিলের ⋯; খেলায়: অবস্থানে পতাকা; অপেক্ষার ঘর: খেলোয়াড়কে চেপে ধরো), চাইলে ব্লক করো। নিয়ম ভাঙা টেবিল ও অ্যাকাউন্ট আমরা বদলে বা মুছে দিতে পারি।",
    ],
  },
  {
    title: ["Your account", "তোমার অ্যাকাউন্ট"],
    body: [
      "Keep your sign-in private. You can delete your account at any time in Settings.",
      "তোমার সাইন-ইন তথ্য গোপন রাখো। সেটিংস থেকে যেকোনো সময় অ্যাকাউন্ট মুছতে পারো।",
    ],
  },
  {
    title: ["No guarantees", "কোনো নিশ্চয়তা নেই"],
    body: [
      "The game is provided as it is. We work to keep it running and fair, but can't promise it will always be available or free of mistakes, and we aren't liable for lost games or scores.",
      "খেলাটি যেমন আছে তেমনই দেওয়া হচ্ছে। আমরা এটা চালু ও ন্যায্য রাখতে চেষ্টা করি, তবে সবসময় চালু বা নির্ভুল থাকবে এমন নিশ্চয়তা দিতে পারি না, আর হারানো খেলা বা স্কোরের দায় নিই না।",
    ],
  },
];
