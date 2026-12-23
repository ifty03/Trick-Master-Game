import { palette } from "@/theme/tokens";
import { Redirect, Stack } from "expo-router";
import { useAuth } from "@clerk/expo";
import { SignInWait } from "@/components/SignInWait";

export default function AuthLayout() {
  const { isSignedIn, isLoaded } = useAuth();

  if (!isLoaded) return <SignInWait />;

  if (isSignedIn) {
    return <Redirect href="/(home)/lobby" />;
  }

  return (
    <Stack screenOptions={{ headerShown: false, animation: "fade_from_bottom", contentStyle: { backgroundColor: palette.night } }}>
      <Stack.Screen name="sign-in" />
      <Stack.Screen name="sign-up" />
    </Stack>
  );
}
