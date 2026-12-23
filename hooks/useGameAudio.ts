// Sound effects and the Bengali announcer for the game table. Compares each new
// game state with the previous one and plays what changed.
import { useEffect, useRef } from "react";
import type { GameState, Room, RoomPlayer } from "@/types/game";
import { playDeal, playSound, preloadSounds } from "@/lib/sound";
import { say } from "@/lib/voiceHelper";
import { SWEEP_DELAY_MS } from "@/components/game/RoyalTable";

/** Seconds left on your turn when the clock starts ticking. */
const TICK_FROM_S = 5;

export function useGameAudio(
  gameState: GameState | null,
  players: RoomPlayer[],
  myUserId: string,
  room: Room | null,
  /** Set while a won trick is shown before it sweeps away. */
  trickWinnerId: string | null,
) {
  const prevRef = useRef<GameState | null>(null);

  useEffect(() => {
    preloadSounds();
  }, []);

  const mySeat = players.find((p) => p.clerk_user_id === myUserId)?.seat_order;
  const nameOf = (uid: string) => players.find((p) => p.clerk_user_id === uid)?.username ?? "";

  // ── state changes ──
  useEffect(() => {
    if (!gameState) {
      prevRef.current = null;
      return;
    }
    const prev = prevRef.current;
    prevRef.current = gameState;
    const myTurn = (gs: GameState) =>
      mySeat !== undefined && gs.current_turn_seat === mySeat && (gs.phase === "bidding" || gs.phase === "playing");

    if (!prev) {
      // Arriving at the table (or coming back to it).
      if (myTurn(gameState)) {
        playSound("turn", { delayMs: 1500 });
        say(gameState.phase === "bidding" ? "yourTurnBid" : "yourTurnPlay");
      }
      return;
    }

    if (gameState.phase !== prev.phase) {
      switch (gameState.phase) {
        case "dealing": {
          const dealer = players.find((p) => p.seat_order === gameState.dealer_seat);
          if (dealer?.clerk_user_id === myUserId) say("youDeal");
          else if (dealer) say("otherDeals", { name: dealer.username });
          break;
        }
        case "bidding":
          // the cards were just shuffled and dealt
          playSound("shuffle");
          playDeal(room?.cards_per_player ?? 8);
          if (myTurn(gameState)) {
            playSound("turn", { delayMs: 1700 });
            setTimeout(() => say("yourTurnBid"), 1700);
          }
          break;
        case "challenge":
          playSound("combo");
          say("challengeOpen");
          break;
        case "playing":
          playSound("start");
          say("playStarts");
          if (myTurn(gameState)) playSound("turn", { delayMs: 1300, volume: 0.8 });
          break;
        case "scoring": {
          const bid = gameState.bids[myUserId];
          if (bid === null || bid === undefined) break;
          const made = (gameState.tricks_collected[myUserId] ?? 0) >= bid;
          playSound(made ? "win" : "miss");
          setTimeout(() => say(made ? "roundMade" : "roundMissed"), made ? 900 : 1300);
          break;
        }
        // "finished" plays on the leaderboard screen
      }
      return;
    }

    // ── challenges: new duels, answers ──
    if (gameState.phase === "challenge") {
      const before = new Map((prev.challenges ?? []).map((c) => [c.challenger_id, c.status]));
      for (const c of gameState.challenges ?? []) {
        const was = before.get(c.challenger_id);
        if (was === undefined) {
          playSound("punch");
          // The line for the target asks "will you take it?", which only old games still ask.
          if (c.target_id === myUserId && c.status === "pending") say("challengeYou", { name: nameOf(c.challenger_id) });
          else say("challengeThrown", { name: c.challenger_id === myUserId ? "Tumi" : nameOf(c.challenger_id), target: nameOf(c.target_id) });
        } else if (was === "pending" && c.status === "accepted") {
          playSound("slapHit");
          say("challengeAccepted");
        } else if (was === "pending" && c.status === "declined") {
          playSound("chicken");
          say("chickenOut", { name: nameOf(c.target_id) });
        }
      }
      return;
    }

    if (gameState.phase === "bidding") {
      // A bid was sealed.
      const fair = roundPoints(players.length, room?.cards_per_player ?? 0) / Math.max(1, players.length);
      for (const p of players) {
        const uid = p.clerk_user_id;
        const was = prev.bids[uid];
        const now = gameState.bids[uid];
        if ((was === null || was === undefined) && now !== null && now !== undefined) {
          playSound("seal");
          if (uid !== myUserId) {
            if (now === 0) say("zeroBid", { name: p.username });
            else if (fair > 0 && now >= fair * 1.6) say("bigBid", { name: p.username, bid: now });
          }
        }
      }
    }

    if (gameState.phase === "playing") {
      const before = prev.current_trick?.length ?? 0;
      const after = gameState.current_trick?.length ?? 0;
      if (after > before) {
        playSound("slap");
        const last = gameState.current_trick[after - 1];
        const top = (players.length * (room?.cards_per_player ?? 0)) * 5;
        if (last && last.clerk_user_id !== myUserId && top > 0 && last.card >= top * 0.85) {
          say("bigCard", { name: last.username, card: last.card });
        }
      }
    }

    // Your turn came round.
    if (myTurn(gameState) && !myTurn(prev)) {
      playSound("turn", { delayMs: trickWinnerId ? SWEEP_DELAY_MS + 900 : 150 });
      if (!trickWinnerId) say(gameState.phase === "bidding" ? "yourTurnBid" : "yourTurnPlay");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameState]);

  // ── a trick was won: it sweeps to the winner, then the coins land ──
  useEffect(() => {
    if (!trickWinnerId) return;
    playSound("sweep", { delayMs: SWEEP_DELAY_MS + 50 });
    playSound("coins", { delayMs: SWEEP_DELAY_MS + 450, volume: trickWinnerId === myUserId ? 1 : 0.55 });
    const t = setTimeout(() => {
      if (trickWinnerId === myUserId) say("youWonTrick");
      else say("otherWonTrick", { name: nameOf(trickWinnerId) });
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trickWinnerId]);

  // ── the clock ticks through the last seconds of your turn ──
  const deadline = gameState?.turn_deadline ? new Date(gameState.turn_deadline).getTime() : null;
  const isMyTurnNow =
    !!gameState && mySeat !== undefined && gameState.current_turn_seat === mySeat && (gameState.phase === "bidding" || gameState.phase === "playing");
  useEffect(() => {
    if (!isMyTurnNow || !deadline) return;
    let lastSecond = -1;
    const id = setInterval(() => {
      const left = (deadline - Date.now()) / 1000;
      const s = Math.ceil(left);
      if (left > 0 && s <= TICK_FROM_S && s !== lastSecond) {
        lastSecond = s;
        playSound("tick", { volume: s <= 2 ? 1 : 0.7 });
      }
      if (left <= 0) clearInterval(id);
    }, 100);
    return () => clearInterval(id);
  }, [isMyTurnNow, deadline]);
}

/** Total points dealt in a round: cards are worth 5, 10, 15 … up to 5 × cards in play. */
function roundPoints(playerCount: number, cardsEach: number) {
  const n = playerCount * cardsEach;
  return (5 * n * (n + 1)) / 2;
}
