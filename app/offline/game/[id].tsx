// The same table as online. Friends nearby also see how the link to the host is.
import React from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { NearbyBanner } from "@/components/game/NearbyBanner";
import GameScreen from "../../(home)/game/[id]";

export default function OfflineGame() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <View style={{ flex: 1 }}>
      {/* A rematch replaces the game on this same route: start the screen afresh. */}
      <GameScreen key={id} />
      <NearbyBanner roomId={id} />
    </View>
  );
}
