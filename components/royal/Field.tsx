import React, { forwardRef, useState } from "react";
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { colors, fonts, motion, palette, radius } from "@/theme/tokens";
import { Caps, RText } from "./Text";

export interface FieldProps extends TextInputProps {
  label?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  error?: string | null;
  /** Adds a show/hide eye button and hides the text by default. */
  password?: boolean;
  /** Large centred digits (verification codes, bids). */
  code?: boolean;
}

/** Text field: dark inset, gold ring that brightens on focus, error line. */
export const Field = forwardRef<TextInput, FieldProps>(function Field(
  { label, icon, error, password, code, style, onFocus, onBlur, ...rest },
  ref
) {
  const [hidden, setHidden] = useState(true);
  const focus = useSharedValue(0);
  const ring = useAnimatedStyle(() => ({
    borderColor: error
      ? palette.rubyText
      : focus.value > 0.5
        ? palette.gold300
        : "rgba(227,195,132,0.22)",
    shadowOpacity: focus.value * 0.35,
  }));

  return (
    <View style={styles.group}>
      {label && <Caps style={styles.label}>{label}</Caps>}
      <Animated.View style={[styles.box, code && styles.codeBox, ring]}>
        {icon && <Ionicons name={icon} size={17} color={palette.textMuted} style={styles.icon} />}
        <TextInput
          maxFontSizeMultiplier={1.35}
          ref={ref}
          placeholderTextColor={palette.textFaint}
          selectionColor={palette.gold300}
          secureTextEntry={password ? hidden : rest.secureTextEntry}
          onFocus={(e) => {
            focus.value = withTiming(1, { duration: motion.fast });
            onFocus?.(e);
          }}
          onBlur={(e) => {
            focus.value = withTiming(0, { duration: motion.fast });
            onBlur?.(e);
          }}
          style={[styles.input, code && styles.codeInput, !icon && { paddingLeft: 16 }, password && { paddingRight: 46 }, style]}
          {...rest}
        />
        {password && (
          <Pressable
            onPress={() => setHidden((h) => !h)}
            hitSlop={10}
            style={styles.eye}
            accessibilityLabel={hidden ? "Show password" : "Hide password"}
          >
            <Ionicons name={hidden ? "eye-outline" : "eye-off-outline"} size={19} color={palette.textMuted} />
          </Pressable>
        )}
      </Animated.View>
      {!!error && (
        <RText variant="bodySmall" color={colors.danger} style={styles.error}>
          {error}
        </RText>
      )}
    </View>
  );
});

/** Ruby banner for a form-level error. */
export function ErrorBanner({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <View style={styles.banner} accessibilityRole="alert">
      <Ionicons name="alert-circle" size={16} color={palette.rubyText} />
      <RText variant="bodySmall" color={palette.rubyMist} style={{ flex: 1 }}>
        {message}
      </RText>
    </View>
  );
}

/** Hairline divider with a small centred label and gold diamond. */
export function Divider({ label }: { label?: string }) {
  return (
    <View style={styles.dividerRow}>
      <View style={styles.dividerLine} />
      {label ? <Caps>{label}</Caps> : <View style={styles.diamond} />}
      <View style={styles.dividerLine} />
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 7 },
  label: { marginLeft: 2 },
  box: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 50,
    borderRadius: radius.md,
    borderWidth: 1,
    backgroundColor: "rgba(10,2,6,0.45)",
    shadowColor: palette.gold300,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
  },
  codeBox: { minHeight: 64 },
  icon: { marginLeft: 14 },
  input: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 12,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 15,
  },
  codeInput: {
    textAlign: "center",
    fontFamily: fonts.displayBold,
    fontSize: 30,
    letterSpacing: 10,
    paddingLeft: 12,
  },
  eye: { position: "absolute", right: 14 },
  error: { marginLeft: 2 },
  banner: {
    flexDirection: "row",
    gap: 8,
    alignItems: "flex-start",
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: "rgba(142,27,54,0.25)",
    borderWidth: 1,
    borderColor: "rgba(255,107,134,0.35)",
  },
  dividerRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.hairline },
  diamond: { width: 6, height: 6, backgroundColor: palette.gold400, transform: [{ rotate: "45deg" }] },
});
