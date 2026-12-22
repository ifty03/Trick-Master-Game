import { palette } from "@/theme/tokens";
import { useFonts } from "expo-font";
import { appFonts } from "@/theme/fonts";
import { ClerkProvider, useAuth } from "@clerk/expo";
import { tokenCache } from "@clerk/expo/token-cache";
import { Redirect, Stack, usePathname } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import React, { useCallback, useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ErrorBoundary } from "@/components/ErrorBoundary";
import { Opening } from "@/components/Opening";
import { LogoLoading } from "@/components/royal";
import { UpdateGate } from "@/components/UpdateGate";
import { installCrashReporting, reportError, setCrashScreen } from "@/lib/crashReport";

SplashScreen.preventAutoHideAsync();
installCrashReporting();

const publishableKey =
  process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ??
  process.env.EXPO_PUBLIC_VITE_CLERK_PUBLISHABLE_KEY ??
  "";

function RootLayoutNav() {
  const { isLoaded } = useAuth();
  const pathname = usePathname();
  // The dev-only design gallery doesn't need sign-in (and web has no secure storage).
  const skipAuthWait = __DEV__ && pathname === "/design-preview";

  useEffect(() => {
    setCrashScreen(pathname);
  }, [pathname]);

  if (!isLoaded && !skipAuthWait) {
    return <LogoLoading />;
  }

  return (
    <Stack screenOptions={{ headerShown: false, animation: "fade_from_bottom", contentStyle: { backgroundColor: palette.night } }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(home)" />
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(appFonts);

  // The phone's own opening screen stays until the animation can take over from it.
  const hideSplash = useCallback(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  if (!fontsLoaded && !fontError) return null;

  return (
    <ClerkProvider
      publishableKey={publishableKey}
      tokenCache={tokenCache}
    >
      <SafeAreaProvider>
        <ErrorBoundary onError={(error, stack) => reportError(error, { kind: "boundary", fatal: true, extra: stack })}>
            <GestureHandlerRootView style={{ flex: 1 }}>
              <UpdateGate>
                <RootLayoutNav />
              </UpdateGate>
            </GestureHandlerRootView>
        </ErrorBoundary>
        <Opening onReady={hideSplash} />
      </SafeAreaProvider>
    </ClerkProvider>
  );
}
