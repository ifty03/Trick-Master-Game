import { palette } from "@/theme/tokens";
import { Redirect, Stack } from "expo-router";
import { useAuth } from "@clerk/expo";
import { AuthProvider } from "@/context/AuthContext";
import { SignInWait } from "@/components/SignInWait";
import { InviteToast } from "@/components/InviteToast";
import { ConnectionBanner } from "@/components/ConnectionBanner";
import { useEffect } from "react";
import { startPushListeners } from "@/lib/push";
import { startMusic } from "@/lib/music";

export default function HomeLayout() {
  const { isSignedIn, isLoaded } = useAuth();
  useEffect(() => (isSignedIn ? startPushListeners() : undefined), [isSignedIn]);
  useEffect(() => (isSignedIn ? startMusic() : undefined), [isSignedIn]);

  if (!isLoaded) return <SignInWait />;
  if (!isSignedIn) return <Redirect href="/(auth)/sign-in" />;

  return (
    <AuthProvider>
      <Stack screenOptions={{ headerShown: false, animation: "fade_from_bottom", contentStyle: { backgroundColor: palette.night } }}>
        <Stack.Screen name="lobby" />
        <Stack.Screen name="room/[id]" />
        <Stack.Screen name="game/[id]" options={{ animation: "fade" }} />
        <Stack.Screen name="leaderboard/[id]" />
        <Stack.Screen name="history" />
        <Stack.Screen name="stats" />
        <Stack.Screen name="settings" />
        <Stack.Screen name="join/[code]" />
        <Stack.Screen name="friends" />
        <Stack.Screen name="rankings" />
        <Stack.Screen name="friend/[code]" />
        <Stack.Screen name="watch/[id]" />
      </Stack>
      <ConnectionBanner />
      <InviteToast />
    </AuthProvider>
  );
}
