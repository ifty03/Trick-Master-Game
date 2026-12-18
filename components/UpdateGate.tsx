import React, { useSyncExternalStore } from "react";
import { Linking, Platform, StyleSheet, View } from "react-native";
import Constants from "expo-constants";
import { GlassPanel, GoldText, Medallion, RoyalBackground, RoyalButton, RText } from "@/components/royal";
import { useT } from "@/lib/i18n";
import { updateRequiredStore } from "@/lib/socket";
import { palette, radius, space } from "@/theme/tokens";

/** Optional App Store link (EXPO_PUBLIC_IOS_STORE_URL); without it iOS players just get the message. */
const IOS_STORE_URL = process.env.EXPO_PUBLIC_IOS_STORE_URL;

function storeUrl(): string | null {
  if (Platform.OS === "android") {
    const pkg = Constants.expoConfig?.android?.package;
    return pkg ? `market://details?id=${pkg}` : null;
  }
  if (Platform.OS === "ios") return IOS_STORE_URL ?? null;
  return null;
}

/**
 * Covers the app with "Please update" when the server no longer accepts this
 * version, instead of letting games break halfway.
 */
export function UpdateGate({ children }: { children: React.ReactNode }) {
  const required = useSyncExternalStore(updateRequiredStore.subscribe, updateRequiredStore.get, updateRequiredStore.get);
  const t = useT();
  if (!required) return <>{children}</>;
  const url = storeUrl();
  return (
    <RoyalBackground>
      <View style={styles.wrap}>
        <GlassPanel radius={radius.xl} style={styles.card}>
          <Medallion size={64} glyph={<RText variant="heading" color={palette.gold200}>↑</RText>} />
          <GoldText variant="title" style={{ textAlign: "center" }}>
            {t("Time to update", "আপডেট করার সময়")}
          </GoldText>
          <RText color={palette.textSoft} align="center">
            {t(
              "This version of Trick Master can't join tables any more. Update the app to keep playing.",
              "Trick Master-এর এই সংস্করণ আর টেবিলে বসতে পারবে না। খেলতে অ্যাপটা আপডেট করো।",
            )}
          </RText>
          {url && (
            <RoyalButton
              label={t("Update now", "এখনই আপডেট করো")}
              onPress={() => Linking.openURL(url).catch(() => {})}
              style={{ alignSelf: "stretch" }}
            />
          )}
        </GlassPanel>
      </View>
    </RoyalBackground>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: "center", padding: space.xl },
  card: { padding: space.xl, gap: space.md, alignItems: "center" },
});
