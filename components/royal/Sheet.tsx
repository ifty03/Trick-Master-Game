import React, { useEffect, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { colors, gradients, motion, palette, radius, space } from "@/theme/tokens";
import { Caps, GoldText, RText } from "./Text";
import { useReducedMotion } from "./useReducedMotion";

/** Keeps the Modal mounted until the closing animation finishes. */
function usePresence(visible: boolean, progress: { value: number }, reduced: boolean, kind: "sheet" | "dialog") {
  const [mounted, setMounted] = useState(visible);
  useEffect(() => {
    if (visible) {
      setMounted(true);
      progress.value = reduced
        ? withTiming(1, { duration: 120 })
        : kind === "sheet"
          ? withSpring(1, { damping: 20, stiffness: 190, mass: 0.9 })
          : withSpring(1, { damping: 22, stiffness: 220 });
    } else if (mounted) {
      progress.value = withTiming(0, { duration: reduced ? 100 : 240, easing: Easing.in(Easing.cubic) }, (done) => {
        if (done) runOnJS(setMounted)(false);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  return mounted;
}

export interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  eyebrow?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Tap on the dimmed backdrop closes it (default true). */
  dismissable?: boolean;
}

/** Bottom sheet that springs up over a dimmed backdrop. */
export function Sheet({ visible, onClose, title, eyebrow, children, footer, dismissable = true }: SheetProps) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const p = useSharedValue(0);
  const mounted = usePresence(visible, p, reduced, "sheet");

  const scrim = useAnimatedStyle(() => ({ opacity: p.value }));
  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - p.value) * 520 }] }));

  if (!mounted) return null;
  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, scrim]}>
          <Pressable style={{ flex: 1 }} onPress={dismissable ? onClose : undefined} accessibilityLabel="Close" />
        </Animated.View>
        <View style={styles.sheetHost} pointerEvents="box-none">
          <Animated.View style={[styles.sheet, { paddingBottom: insets.bottom + space.lg }, sheet]}>
            <LinearGradient colors={[...gradients.sheet.colors]} style={StyleSheet.absoluteFill} />
            <View style={styles.sheetEdge} pointerEvents="none" />
            <View style={styles.handle} />
            {(title || eyebrow) && (
              <View style={styles.sheetHead}>
                {eyebrow && <Caps color={palette.gold300}>{eyebrow}</Caps>}
                {title && (
                  <GoldText variant="title" sheen={false}>
                    {title}
                  </GoldText>
                )}
              </View>
            )}
            <View style={styles.sheetBody}>{children}</View>
            {footer && <View style={styles.footer}>{footer}</View>}
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Centred card dialog that pops in (confirmations, passwords). */
export function Dialog({
  visible,
  onClose,
  title,
  message,
  icon,
  tone = "gold",
  children,
  footer,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  message?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  tone?: "gold" | "ruby";
  children?: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const reduced = useReducedMotion();
  const p = useSharedValue(0);
  const mounted = usePresence(visible, p, reduced, "dialog");
  const scrim = useAnimatedStyle(() => ({ opacity: p.value }));
  const card = useAnimatedStyle(() => ({
    opacity: Math.min(1, p.value * 1.6),
    transform: [{ scale: 0.88 + 0.12 * p.value }, { translateY: (1 - p.value) * 20 }],
  }));
  const accent = tone === "ruby" ? palette.rubyText : palette.gold300;

  if (!mounted) return null;
  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, scrim]}>
          <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" />
        </Animated.View>
        <View style={styles.dialogHost} pointerEvents="box-none">
          <Animated.View style={[styles.dialog, { borderColor: tone === "ruby" ? "rgba(255,107,134,0.35)" : colors.hairlineStrong }, card]}>
            <LinearGradient colors={[...gradients.sheet.colors]} style={StyleSheet.absoluteFill} />
            {icon && (
              <View style={[styles.dialogIcon, { borderColor: accent }]}>
                <Ionicons name={icon} size={24} color={accent} />
              </View>
            )}
            <RText variant="heading" align="center">
              {title}
            </RText>
            {message && (
              <RText variant="body" align="center" color={palette.textMuted}>
                {message}
              </RText>
            )}
            {children && <View style={{ alignSelf: "stretch", gap: space.md }}>{children}</View>}
            {footer && <View style={styles.dialogFooter}>{footer}</View>}
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** − value + control with springy number changes. */
export function Stepper({
  value,
  onChange,
  min,
  max,
  step = 1,
  suffix,
}: {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
}) {
  const bump = useSharedValue(1);
  const numStyle = useAnimatedStyle(() => ({ transform: [{ scale: bump.value }] }));
  const set = (v: number) => {
    const next = Math.max(min, Math.min(max, v));
    if (next === value) return;
    Haptics.selectionAsync().catch(() => {});
    bump.value = 1.18;
    bump.value = withSpring(1, motion.springBouncy);
    onChange(next);
  };
  return (
    <View style={styles.stepper}>
      <StepButton icon="remove" onPress={() => set(value - step)} disabled={value <= min} label="Decrease" />
      <Animated.View style={[styles.stepValue, numStyle]}>
        <RText variant="number" style={{ fontSize: 26, lineHeight: 30 }} color={palette.gold200}>
          {value}
        </RText>
        {suffix && <Caps style={{ fontSize: 8 }}>{suffix}</Caps>}
      </Animated.View>
      <StepButton icon="add" onPress={() => set(value + step)} disabled={value >= max} label="Increase" />
    </View>
  );
}

function StepButton({
  icon,
  onPress,
  disabled,
  label,
}: {
  icon: "add" | "remove";
  onPress: () => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => [styles.stepBtn, { opacity: disabled ? 0.35 : pressed ? 0.7 : 1 }]}
    >
      <Ionicons name={icon} size={20} color={palette.gold300} />
    </Pressable>
  );
}

/** Round glass icon button (header actions). */
export function IconButton({
  icon,
  onPress,
  label,
  badge,
  style,
  size = 42,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  label: string;
  badge?: boolean;
  style?: StyleProp<ViewStyle>;
  size?: number;
}) {
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      // At least a 48 pt touch area, however small the button looks.
      hitSlop={Math.max(6, Math.ceil((48 - size) / 2))}
      style={({ pressed }) => [
        styles.iconBtn,
        { width: size, height: size, borderRadius: size / 2, transform: [{ scale: pressed ? 0.92 : 1 }] },
        style,
      ]}
    >
      <Ionicons name={icon} size={size * 0.48} color={palette.gold200} />
      {badge && <View style={styles.iconBadge} />}
    </Pressable>
  );
}

/** Screen title row: back button, centred title, optional right action. */
export function ScreenHeader({
  title,
  eyebrow,
  onBack,
  right,
}: {
  title: string;
  eyebrow?: string;
  onBack?: () => void;
  right?: React.ReactNode;
}) {
  return (
    <View style={styles.header}>
      <View style={styles.headerSide}>{onBack && <IconButton icon="chevron-back" onPress={onBack} label="Back" />}</View>
      <View style={styles.headerCenter}>
        {eyebrow && <Caps color={palette.gold300}>{eyebrow}</Caps>}
        <GoldText variant="heading" sheen={false} numberOfLines={1}>
          {title}
        </GoldText>
      </View>
      <View style={[styles.headerSide, { alignItems: "flex-end" }]}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { backgroundColor: "rgba(10,2,6,0.72)" },
  sheetHost: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    maxHeight: "92%",
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    overflow: "hidden",
    paddingHorizontal: space.xl,
  },
  sheetEdge: {
    ...StyleSheet.absoluteFillObject,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: colors.hairlineStrong,
  },
  handle: {
    alignSelf: "center",
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(227,195,132,0.35)",
    marginTop: 10,
    marginBottom: space.md,
  },
  sheetHead: { gap: 2, marginBottom: space.lg },
  sheetBody: { flexShrink: 1 },
  footer: { flexDirection: "row", gap: space.md, marginTop: space.lg },
  dialogHost: { flex: 1, alignItems: "center", justifyContent: "center", padding: space.xxl },
  dialog: {
    width: "100%",
    maxWidth: 360,
    borderRadius: 26,
    borderWidth: 1,
    overflow: "hidden",
    padding: space.xxl,
    alignItems: "center",
    gap: space.md,
  },
  dialogIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.25)",
  },
  dialogFooter: { flexDirection: "row", gap: space.md, alignSelf: "stretch", marginTop: space.sm },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: "rgba(10,2,6,0.4)",
    padding: 6,
    gap: 4,
  },
  stepBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(227,195,132,0.08)",
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  // Shrinks on narrow phones and large display sizes, so two steppers fit side by side.
  stepValue: { alignItems: "center", flex: 1, minWidth: 0 },
  iconBtn: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.05)",
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  iconBadge: {
    position: "absolute",
    top: 8,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: palette.rubyText,
    borderWidth: 1.5,
    borderColor: palette.night,
  },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: space.lg, paddingVertical: space.sm, gap: space.sm },
  headerSide: { width: 52 },
  headerCenter: { flex: 1, alignItems: "center" },
});
