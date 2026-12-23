import { Stack } from "expo-router";
import { useEffect } from "react";
import { startMusic } from "@/lib/music";
import { palette } from "@/theme/tokens";

/** Offline play: no account and no server, so nothing here waits for sign-in. */
export default function OfflineLayout() {
  useEffect(() => startMusic(), []);
  return (
    <Stack screenOptions={{ headerShown: false, animation: "fade_from_bottom", contentStyle: { backgroundColor: palette.night } }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="game/[id]" options={{ animation: "fade" }} />
      <Stack.Screen name="results/[id]" />
    </Stack>
  );
}
