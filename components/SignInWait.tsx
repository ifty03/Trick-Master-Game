import React, { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as Updates from "expo-updates";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LogoLoading, Rise, RoyalButton, RText } from "@/components/royal";
import { useT } from "@/lib/i18n";
import { palette, space } from "@/theme/tokens";

/** Sign-in usually answers at once; after this long there is probably no internet. */
const PATIENCE_MS = 4000;

/**
 * Shown while the app finds out who is signed in. That needs the internet, so
 * after a few seconds it offers an offline game instead of waiting forever.
 */
export function SignInWait() {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <View style={{ flex: 1 }}>
      <LogoLoading />
      {slow && (
        <View style={[styles.panel, { paddingBottom: insets.bottom + space.xl }]}>
          <Rise style={{ gap: space.md }}>
            <RText variant="bodySmall" color={palette.textSoft} align="center">
              {t("Can't connect right now. You can still play the bots without internet.", "এখন সংযোগ পাওয়া যাচ্ছে না। ইন্টারনেট ছাড়াই বটের সাথে খেলতে পারো।")}
            </RText>
            <RoyalButton
              label={t("Play offline", "ইন্টারনেট ছাড়া খেলো")}
              onPress={() => router.replace("/offline" as never)}
              icon={<Ionicons name="airplane-outline" size={16} color={palette.night} />}
            />
            {/* Sign-in doesn't retry by itself, so start the app again. */}
            <RoyalButton label={t("Try again", "আবার চেষ্টা করো")} variant="ghost" onPress={() => Updates.reloadAsync().catch(() => {})} />
          </Rise>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: space.xl },
});
