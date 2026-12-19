// A Crown Rating tier as a small pill: icon and name (and the rating, if given).
import React from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { RText } from "@/components/royal";
import { useT } from "@/lib/i18n";
import { tierInfo, tierName, type Tier } from "@/lib/ratings";
import { fonts } from "@/theme/tokens";

export function TierBadge({ tier, rating, size = "md", style }: { tier: Tier; rating?: number; size?: "sm" | "md"; style?: StyleProp<ViewStyle> }) {
  const t = useT();
  const info = tierInfo(tier);
  const small = size === "sm";
  return (
    <View
      style={[styles.pill, small && styles.small, { borderColor: info.color + "66", backgroundColor: info.color + "1A" }, style]}
      accessibilityLabel={rating != null ? t(`${tierName(tier, t)}, rating ${rating}`, `${tierName(tier, t)}, রেটিং ${rating}`) : tierName(tier, t)}
    >
      <Ionicons name={info.icon} size={small ? 11 : 13} color={info.color} />
      <RText variant="label" style={[styles.text, small && styles.textSmall]} color={info.color}>
        {tierName(tier, t)}
        {rating != null ? ` · ${rating}` : ""}
      </RText>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1 },
  small: { paddingHorizontal: 7, paddingVertical: 2, gap: 4 },
  text: { fontSize: 12, fontFamily: fonts.bodyBold, letterSpacing: 0.3 },
  textSmall: { fontSize: 10.5 },
});
