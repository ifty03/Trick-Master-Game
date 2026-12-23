import { Stack, usePathname, useRouter } from "expo-router";
import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { startMusic } from "@/lib/music";
import { guestGame, hasEnded, sessionAwake, useSession } from "@/lib/nearby/session";
import { palette } from "@/theme/tokens";

/** Offline play: no account and no server, so nothing here waits for sign-in. */
export default function OfflineLayout() {
  useEffect(() => startMusic(), []);
  useNearbyTable();
  return (
    <Stack screenOptions={{ headerShown: false, animation: "fade_from_bottom", contentStyle: { backgroundColor: palette.night } }}>
      <Stack.Screen name="index" />
      {/* Swiping back would leave the table without asking. */}
      <Stack.Screen name="nearby" options={{ gestureEnabled: false }} />
      <Stack.Screen name="game/[id]" options={{ animation: "fade" }} />
      <Stack.Screen name="results/[id]" />
    </Stack>
  );
}

/** Takes guests where the host's phone says: into the game, or out of a closed table. */
function useNearbyTable() {
  const router = useRouter();
  const path = usePathname();
  const pathRef = useRef(path);
  useEffect(() => {
    pathRef.current = path;
  }, [path]);
  const session = useSession();
  const game = guestGame(session);
  const open = !!session;

  useEffect(() => {
    if (!game) return;
    const to = `/offline/game/${game}`;
    if (pathRef.current === to) return;
    // From the waiting room the game goes on top; from the last results it takes their place.
    if (/^\/offline\/(game|results)\//.test(pathRef.current)) router.replace(to as never);
    else router.push(to as never);
  }, [game, router]);

  useEffect(() => {
    // Closed in the middle of a game: back to the first page, which says why.
    if (!open && hasEnded() && /^\/offline\/game\//.test(pathRef.current)) router.dismissTo("/offline/nearby" as never);
  }, [open, router]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") sessionAwake();
    });
    return () => sub.remove();
  }, []);
}
