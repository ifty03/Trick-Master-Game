// "How strong is my hand?" A bid hint for the bidding panel. Same estimate the
// server's autopilot uses (CardGameServer src/lib/autopilot.ts chooseBid).
//
// Every card is a multiple of 5 and the highest card in a trick wins it, so a
// card's chance of winning depends on how many higher cards the others hold.

export interface BidHint {
  /** Expected points from this hand. */
  expected: number;
  /** A bid you will usually make (what the autopilot bids). */
  safe: number;
  /** A bid you make only if things go your way. */
  bold: number;
  /** Cards that are very likely to win their trick. */
  sureWinners: number;
}

const round5 = (n: number) => Math.max(0, Math.floor(n / 5) * 5);

export function bidHint(hand: number[], playerCount: number): BidHint | null {
  if (!hand.length || playerCount < 2) return null;
  const cardsPerPlayer = hand.length; // hints are shown before anyone has played
  const deckSize = playerCount * cardsPerPlayer;
  const maxCard = deckSize * 5;
  const mine = new Set(hand);
  const unseen = deckSize - hand.length;
  const opponents = playerCount - 1;

  let expected = 0;
  let sureWinners = 0;
  for (const card of hand) {
    let higherElsewhere = 0;
    for (let v = card + 5; v <= maxCard; v += 5) if (!mine.has(v)) higherElsewhere++;
    const pWin = Math.pow(1 - higherElsewhere / Math.max(1, unseen), opponents);
    if (pWin >= 0.8) sureWinners++;
    expected += pWin * (card + opponents * (card / 2));
  }
  return { expected: Math.round(expected), safe: round5(expected * 0.7), bold: round5(expected * 1.05), sureWinners };
}
