// Dev-only: the round table with sample players, stepping through a round so
// the seals, countdown ring, played cards and trick sweep can be checked
// without a server. Used by app/design-preview.tsx.
import React, { useMemo, useState } from "react";
import { EmoteBar } from "./EmoteBar";
import { emoteOf } from "@/lib/emotes";
import { View } from "react-native";
import type { GameState, RoomPlayer } from "@/types/game";
import { RoyalButton, RText } from "@/components/royal";
import { palette, space } from "@/theme/tokens";
import { RoyalTable } from "./RoyalTable";

const NAMES = ["You", "Nadia", "Rafi", "Sami", "Tania"];
const players: RoomPlayer[] = NAMES.map((n, i) => ({
  id: `p${i}`,
  room_id: "demo",
  clerk_user_id: `u${i}`,
  username: n,
  seat_order: i + 1,
  status: i === 3 ? "autopilot" : "online",
  joined_at: new Date().toISOString(),
}));
const CARDS = [45, 60, 25, 35, 50];

type Step = "bidding" | "sealed" | "playing" | "full" | "won";
const STEPS: Step[] = ["bidding", "sealed", "playing", "full", "won"];

export function TablePreview() {
  const [step, setStep] = useState<Step>("bidding");
  const [tick, setTick] = useState(0);
  // Emotes: yours show over your seat; a friend answers a moment later.
  const [emotes, setEmotes] = useState<Record<string, { char: string; key: number }>>({});
  const showEmote = (uid: string, id: string) => {
    const e = emoteOf(id);
    if (!e) return;
    const key = Date.now() + Math.random();
    setEmotes((m) => ({ ...m, [uid]: { char: e.char, key } }));
    setTimeout(() => setEmotes((m) => (m[uid]?.key === key ? (({ [uid]: _x, ...rest }) => rest)(m) : m)), 2600);
  };

  const state = useMemo<GameState>(() => {
    const now = Date.now();
    const bids: Record<string, number | null> = {};
    players.forEach((p, i) => (bids[p.clerk_user_id] = step === "bidding" && i > 1 ? null : [40, 60, 20, 35, 50][i]));
    const played = step === "playing" ? 3 : step === "full" || step === "won" ? 5 : 0;
    return {
      id: "demo",
      room_id: "demo",
      current_round: 2,
      dealer_seat: 5,
      current_turn_seat: step === "bidding" ? 3 : step === "playing" ? 4 : 1,
      phase: step === "bidding" || step === "sealed" ? "bidding" : "playing",
      hands: {},
      bids,
      bids_revealed: !(step === "bidding" || step === "sealed"),
      tricks_collected: { u0: 45, u1: 60, u2: 0, u3: 35, u4: 10 },
      current_trick: players.slice(0, played).map((p, i) => ({
        clerk_user_id: p.clerk_user_id,
        username: p.username,
        seat_order: p.seat_order,
        card: CARDS[i],
      })),
      scores: { u0: 120, u1: 95, u2: 140, u3: 60, u4: 80 },
      updated_at: new Date(now).toISOString(),
      turn_deadline: new Date(now + 15000).toISOString(),
    };
    // tick forces a fresh countdown when replaying
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, tick]);

  const next = () => {
    setStep((s) => STEPS[(STEPS.indexOf(s) + 1) % STEPS.length]);
    setTick((t) => t + 1);
  };

  return (
    <View style={{ alignItems: "center", gap: space.md }}>
      <View style={{ alignSelf: "stretch", alignItems: "center", minHeight: 360 }}>
      <RoyalTable
        key={step === "bidding" ? `t${tick}` : "table"}
        players={players}
        gameState={state}
        myUserId="u0"
        winnerId={step === "won" ? "u1" : null}
        turnActive={step !== "won"}
        size={300}
        emotes={emotes}
      />
      <EmoteBar
        onSend={(id) => {
          showEmote("u0", id);
          setTimeout(() => showEmote("u2", id === "laugh" ? "clown" : "laugh"), 900);
        }}
      />
      </View>
      <RText variant="bodySmall" color={palette.textMuted}>
        Step: {step}
      </RText>
      <RoyalButton label="Next step" variant="glass" onPress={next} style={{ alignSelf: "stretch" }} />
    </View>
  );
}
