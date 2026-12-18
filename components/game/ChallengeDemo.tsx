// Gallery demo for the challenge window: a fake table where the others answer
// on their own, so every state of the panel can be seen without a server.
import React, { useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { RoyalButton } from "@/components/royal";
import { space } from "@/theme/tokens";
import type { Challenge, GameState, RoomPlayer } from "@/types/game";
import { ChallengePanel } from "./ChallengePanel";

const ME = "me";
const mk = (id: string, name: string, seat: number, status: RoomPlayer["status"] = "online"): RoomPlayer => ({
  id,
  room_id: "demo",
  clerk_user_id: id,
  username: name,
  seat_order: seat,
  status,
  joined_at: "",
});
const PLAYERS = [mk(ME, "You", 1), mk("rafi", "Rafi", 2), mk("sami", "Sami", 3), mk("nadia", "Nadia", 4), mk("tania", "Tania", 5, "autopilot")];
const BIDS = { [ME]: 30, rafi: 45, sami: 25, nadia: 0, tania: 20 };

export function ChallengeDemo() {
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [ready, setReady] = useState<string[]>([]);
  const deadline = useRef(new Date(Date.now() + 15000).toISOString());
  const now = () => new Date().toISOString();
  const later = (ms: number) => new Date(Date.now() + ms).toISOString();

  const gameState = useMemo<GameState>(
    () => ({
      id: "demo",
      room_id: "demo",
      current_round: 2,
      dealer_seat: 5,
      current_turn_seat: 1,
      phase: "challenge",
      hands: {},
      bids: BIDS,
      bids_revealed: true,
      tricks_collected: {},
      current_trick: [],
      scores: {},
      updated_at: "",
      turn_deadline: deadline.current,
      ready_players: ready,
      challenges,
    }),
    [challenges, ready],
  );

  const answer = (targetId: string, status: Challenge["status"]) =>
    setChallenges((cs) => cs.map((c) => (c.target_id === targetId && c.status === "pending" ? { ...c, status } : c)));

  return (
    <View style={{ gap: space.md, minHeight: 560 }}>
      <ChallengePanel
        gameState={gameState}
        players={PLAYERS}
        myUserId={ME}
        onThrow={(target) => {
          setChallenges((cs) => [...cs, { challenger_id: ME, target_id: target, status: "pending", created_at: now(), expires_at: later(10000) }]);
          // The target answers after a moment: Rafi always takes the duel, others chicken out.
          setTimeout(() => answer(target, target === "rafi" ? "accepted" : "declined"), 1600);
        }}
        onAnswer={(accept) => answer(ME, accept ? "accepted" : "declined")}
        onDone={() => setReady((r) => [...r, ME])}
      />
      <View style={{ flexDirection: "row", gap: space.sm, paddingHorizontal: space.md }}>
        <RoyalButton
          label="Get challenged"
          variant="glass"
          height={40}
          style={{ flex: 1 }}
          onPress={() =>
            setChallenges((cs) =>
              cs.some((c) => c.target_id === ME)
                ? cs
                : [...cs, { challenger_id: "sami", target_id: ME, status: "pending", created_at: now(), expires_at: later(10000) }],
            )
          }
        />
        <RoyalButton
          label="Reset"
          variant="ghost"
          height={40}
          onPress={() => {
            deadline.current = new Date(Date.now() + 15000).toISOString();
            setChallenges([]);
            setReady([]);
          }}
        />
      </View>
    </View>
  );
}
