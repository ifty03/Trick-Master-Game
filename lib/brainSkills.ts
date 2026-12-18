// The "brain skills" on the stats screen: three 0–100 scores the game trains,
// worked out from the player's own record, and their average as a brain score.

/** What GET /profiles/stats returns (CardGameServer src/services/statsService.ts). */
export interface PlayerStats {
  games: number;
  practiceGames: number;
  wins: number;
  winPercent: number | null;
  podiums: number;
  lastPlaces: number;
  bestScore: number | null;
  averageScore: number | null;
  averageFinish: number | null;
  rounds: number;
  bidsMade: number;
  bidPercent: number | null;
  bestBidStreak: number;
  currentBidStreak: number;
  zeroBidsMade: number;
  biggestBidMade: number | null;
  duelsWon: number;
  duelsLost: number;
  duelPoints: number;
  chickens: number;
  roastTaken: Record<string, number>;
  rival: { id: string; name: string; games: number; yourWins: number; theirWins: number } | null;
}

/** Three skills the game trains, each 0–100, from the player's own record. */
export function brainSkills(s: PlayerStats) {
  const duels = s.duelsWon + s.duelsLost;
  const skills = [
    // Prediction: how often your bid comes true.
    { key: "predict", value: s.bidPercent },
    // Strategy: how often you finish in the top three.
    { key: "strategy", value: s.games ? Math.round((100 * s.podiums) / s.games) : null },
    // Nerve: duels won, with a small penalty for every 🐔 decline.
    { key: "nerve", value: duels + s.chickens ? Math.round((100 * s.duelsWon) / (duels + s.chickens)) : null },
  ] as const;
  const known = skills.map((x) => x.value).filter((v): v is number => v != null);
  const score = known.length ? Math.round(known.reduce((a, b) => a + b, 0) / known.length) : null;
  return { skills, score };
}
