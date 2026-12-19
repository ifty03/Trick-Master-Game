// Sign in with Apple (iOS only). App Review guideline 4.8: an app that offers
// Google sign-in must also offer Sign in with Apple, just as prominently.

import React, { useEffect, useState } from "react";
import { Platform, StyleSheet } from "react-native";
import * as AppleAuthentication from "expo-apple-authentication";
import { useSignInWithApple } from "@clerk/expo/apple";
import { useRouter } from "expo-router";
import { radius } from "@/theme/tokens";
import { tNow } from "@/lib/i18n";

export function AppleSignInButton({ mode, onError }: { mode: "sign-in" | "sign-up"; onError: (message: string | null) => void }) {
  const { startAppleAuthenticationFlow } = useSignInWithApple();
  const router = useRouter();
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    if (Platform.OS !== "ios") return;
    AppleAuthentication.isAvailableAsync()
      .then(setAvailable)
      .catch(() => setAvailable(false));
  }, []);

  if (!available) return null;

  const onPress = async () => {
    onError(null);
    try {
      const { createdSessionId, setActive } = await startAppleAuthenticationFlow();
      if (createdSessionId && setActive) {
        await setActive({ session: createdSessionId });
        router.replace("/(home)/lobby");
      }
    } catch (err: unknown) {
      // Closing Apple's sheet is not an error.
      if ((err as { code?: string })?.code === "ERR_REQUEST_CANCELED") return;
      console.error("Apple sign-in error", err);
      onError(tNow("Couldn't sign in with Apple. Please try again.", "Apple দিয়ে ঢোকা গেল না। আবার চেষ্টা করো।"));
    }
  };

  return (
    <AppleAuthentication.AppleAuthenticationButton
      buttonType={mode === "sign-up" ? AppleAuthentication.AppleAuthenticationButtonType.SIGN_UP : AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
      buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
      cornerRadius={radius.lg}
      style={styles.button}
      onPress={onPress}
    />
  );
}

const styles = StyleSheet.create({
  button: { width: "100%", height: 48 },
});
