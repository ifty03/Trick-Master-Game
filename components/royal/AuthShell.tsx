import React from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { palette, space } from "@/theme/tokens";
import { RoyalBackground } from "./Background";
import { GlassPanel } from "./GlassPanel";
import { ArchOutline } from "./Ornaments";
import { Logo } from "./Logo";
import { Medallion } from "./Medallion";
import { Rise } from "./Motion";
import { Caps, GoldText, RText } from "./Text";

/**
 * Layout for sign-in, sign-up and verification: the logo (or an icon in
 * a drawn arch), title and a glass form card, all rising in one after another.
 */
export function AuthShell({
  eyebrow,
  title,
  subtitle,
  icon,
  children,
  footer,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <RoyalBackground>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingTop: insets.top + 28, paddingBottom: insets.bottom + 28 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.hero, !icon && { paddingTop: 0 }]}>
            {icon ? (
              <>
                <ArchOutline width={170} height={150} style={styles.arch} />
                <Rise delay={250}>
                  <Medallion size={84} icon={icon} />
                </Rise>
              </>
            ) : (
              <Rise delay={120}>
                <Logo width={210} />
              </Rise>
            )}
            <Rise delay={420} style={[styles.titles, !icon && { marginTop: 16 }]}>
              {eyebrow && <Caps color={palette.gold300}>{eyebrow}</Caps>}
              <GoldText variant="title" align="center">
                {title}
              </GoldText>
              {subtitle && (
                <RText variant="body" align="center" color={palette.textMuted}>
                  {subtitle}
                </RText>
              )}
            </Rise>
          </View>

          <Rise delay={560}>
            <GlassPanel radius={24} style={styles.card}>
              {children}
            </GlassPanel>
          </Rise>

          {footer && (
            <Rise delay={700} style={styles.footer}>
              {footer}
            </Rise>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </RoyalBackground>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingHorizontal: space.xl, justifyContent: "center", gap: space.xl },
  hero: { alignItems: "center", paddingTop: 48 },
  arch: { position: "absolute", top: 0 },
  titles: { alignItems: "center", gap: 4, marginTop: 30 },
  card: { padding: space.xl, gap: space.lg },
  footer: { alignItems: "center" },
});
