import React, { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { useOAuth, useSignUp } from "@clerk/expo";
import { AppleSignInButton } from "@/components/AppleSignInButton";
import { Link, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import { Ionicons } from "@expo/vector-icons";
import { AuthShell, Divider, ErrorBanner, Field, RoyalBackground, RoyalButton, RText } from "@/components/royal";
import { palette } from "@/theme/tokens";
import { tNow, useT } from "@/lib/i18n";
import { PRIVACY_URL, TERMS_URL } from "@/lib/legal";

WebBrowser.maybeCompleteAuthSession();


export default function SignUpScreen() {
  const t = useT();
  const { signUp, errors, fetchStatus } = useSignUp();
  const { startOAuthFlow } = useOAuth({ strategy: "oauth_google" });
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [verificationCode, setVerificationCode] = useState("");
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const onSelectAuth = async () => {
    try {
      const { createdSessionId, signIn: oauthSignIn, signUp: oauthSignUp, setActive: oauthSetActive } = await startOAuthFlow({
        redirectUrl: Linking.createURL("/oauth-callback", { scheme: "trickmaster" })
      });
      if (createdSessionId && oauthSetActive) {
        await oauthSetActive({ session: createdSessionId });
        router.replace("/(home)/lobby");
      }
    } catch (err: any) {
      console.error("OAuth error", err);
      const errMsg = err?.message || String(err);
      if (errMsg.includes("No matching browser activity") || errMsg.includes("openBrowserAsync")) {
        setGeneralError(tNow("No web browser detected on this device. Please install or enable a web browser (e.g., Google Chrome) to use Google Sign In.", "এই ডিভাইসে কোনো ব্রাউজার পাওয়া যায়নি। Google দিয়ে ঢুকতে একটা ব্রাউজার (যেমন Google Chrome) চালু করো।"));
      } else {
        setGeneralError(tNow("Failed to authenticate with Google", "Google দিয়ে ঢোকা গেল না"));
      }
    }
  };

  const handleSignUp = async () => {
    if (!signUp) return;
    setGeneralError(null);
    try {
      const res = await signUp.create({
        emailAddress: email,
        password,
      });
      if (res.error) {
        console.error("sign-up error:", JSON.stringify(res.error));
        setGeneralError(res.error.longMessage || res.error.message || tNow("Sign up failed.", "সাইন আপ হলো না।"));
        return;
      }
      const sendRes = await signUp.verifications.sendEmailCode();
      if (sendRes.error) {
        setGeneralError(sendRes.error.longMessage || sendRes.error.message || tNow("Failed to send verification code.", "যাচাই কোড পাঠানো গেল না।"));
        return;
      }
      setVerifying(true);
    } catch (e: any) {
      console.error("sign-up exception:", e);
      setGeneralError(e?.message || tNow("Sign up failed. Please try again.", "সাইন আপ হলো না। আবার চেষ্টা করো।"));
    }
  };

  const handleVerify = async () => {
    if (!signUp) return;
    setGeneralError(null);
    try {
      const res = await signUp.verifications.verifyEmailCode({
        code: verificationCode,
      });
      if (res.error) {
        setGeneralError(res.error.longMessage || res.error.message || tNow("Verification failed.", "যাচাই হলো না।"));
        return;
      }
      if (signUp.status === "complete") {
        const finalizeRes = await signUp.finalize();
        if (finalizeRes.error) {
          setGeneralError(finalizeRes.error.longMessage || finalizeRes.error.message || tNow("Failed to finalize session.", "সেশন শুরু করা গেল না।"));
        } else {
          router.replace("/(home)/lobby");
        }
      }
    } catch (e: any) {
      console.error("verify exception:", e);
      setGeneralError(e?.message || tNow("Verification failed.", "যাচাই হলো না।"));
    }
  };

  const handleResendCode = async () => {
    if (!signUp) return;
    setGeneralError(null);
    try {
      const res = await signUp.verifications.sendEmailCode();
      if (res.error) {
        setGeneralError(res.error.longMessage || res.error.message || tNow("Failed to resend code.", "আবার কোড পাঠানো গেল না।"));
      }
    } catch (e: any) {
      console.error("resend code exception:", e);
      setGeneralError(e?.message || tNow("Failed to resend code.", "আবার কোড পাঠানো গেল না।"));
    }
  };

  const handleStartOver = async () => {
    if (!signUp) return;
    setGeneralError(null);
    setVerifying(false);
    setVerificationCode("");
    try {
      await signUp.reset();
    } catch (e: any) {
      console.error("Reset signup error:", e);
    }
  };
  const busy = fetchStatus === "fetching";

  if (!signUp) {
    return (
      <RoyalBackground style={{ alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator color={palette.gold300} size="large" />
      </RoyalBackground>
    );
  }

  if (
    verifying &&
    signUp.status === "missing_requirements" &&
    signUp.unverifiedFields?.includes("email_address") &&
    signUp.missingFields?.length === 0
  ) {
    return (
      <AuthShell icon="mail-open-outline" eyebrow={t("Almost there", "প্রায় হয়ে গেছে")} title={t("Check your email", "ইমেইল দেখো")} subtitle={t(`Enter the code we sent to ${email}`, `${email}-এ পাঠানো কোডটা দাও`)}>
        <Field
          code
          value={verificationCode}
          onChangeText={setVerificationCode}
          placeholder="••••••"
          keyboardType="number-pad"
          maxLength={6}
          autoFocus
          error={errors?.fields?.code?.message}
        />
        <ErrorBanner message={generalError} />
        <RoyalButton label={t("Verify", "যাচাই করো")} onPress={handleVerify} disabled={!verificationCode} loading={busy} />
        <View style={styles.linkRow}>
          <TextLink label={t("Resend code", "আবার কোড পাঠাও")} onPress={handleResendCode} disabled={busy} />
          <TextLink label={t("Start over", "আবার শুরু করো")} onPress={handleStartOver} disabled={busy} />
        </View>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      eyebrow={t("Join the court", "দরবারে এসো")}
      title={t("Create your account", "অ্যাকাউন্ট খোলো")}
      subtitle={t("Train your brain. Outsmart your friends.", "মগজের ব্যায়াম করো, বন্ধুদের বুদ্ধিতে হারাও।")}
      footer={
        <View style={styles.footerRow}>
          <RText color={palette.textMuted}>{t("Already playing? ", "আগেই খেলছ? ")}</RText>
          <Link href="/(auth)/sign-in" asChild>
            <Pressable hitSlop={8}>
              <RText variant="label" color={palette.gold300}>
                {t("Sign in", "সাইন ইন")}
              </RText>
            </Pressable>
          </Link>
        </View>
      }
    >
      <Field
        label={t("Email", "ইমেইল")}
        icon="mail-outline"
        value={email}
        onChangeText={setEmail}
        placeholder="you@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        error={errors?.fields?.emailAddress?.message}
      />
      <Field
        label={t("Password", "পাসওয়ার্ড")}
        icon="lock-closed-outline"
        password
        value={password}
        onChangeText={setPassword}
        placeholder={t("At least 8 characters", "অন্তত ৮ অক্ষর")}
        autoComplete="new-password"
        onSubmitEditing={handleSignUp}
        error={errors?.fields?.password?.message}
      />
      <ErrorBanner message={generalError} />
      <RoyalButton label={t("Create account", "অ্যাকাউন্ট খোলো")} onPress={handleSignUp} disabled={!email || !password} loading={busy} />
      <Divider label={t("or", "অথবা")} />
      <AppleSignInButton mode="sign-up" onError={setGeneralError} />
      <RoyalButton
        label={t("Continue with Google", "Google দিয়ে এগোও")}
        variant="ghost"
        onPress={onSelectAuth}
        icon={<Ionicons name="logo-google" size={16} color={palette.gold300} />}
      />
      <RText variant="bodySmall" color={palette.textMuted} align="center">
        {t("By creating an account you agree to the ", "অ্যাকাউন্ট খুললে তুমি ")}
        <RText variant="bodySmall" color={palette.gold300} onPress={() => WebBrowser.openBrowserAsync(TERMS_URL).catch(() => {})}>
          {t("Terms", "শর্তাবলি")}
        </RText>
        {t(" and ", " ও ")}
        <RText variant="bodySmall" color={palette.gold300} onPress={() => WebBrowser.openBrowserAsync(PRIVACY_URL).catch(() => {})}>
          {t("Privacy policy", "গোপনীয়তা নীতি")}
        </RText>
        {t(". No abusive names or behaviour.", " মেনে নিচ্ছ। কোনো আপত্তিকর নাম বা আচরণ চলবে না।")}
      </RText>
      <View nativeID="clerk-captcha" />
    </AuthShell>
  );
}

function TextLink({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} hitSlop={8} style={{ opacity: disabled ? 0.5 : 1 }}>
      <RText variant="label" color={palette.gold300}>
        {label}
      </RText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  linkRow: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 4 },
  footerRow: { flexDirection: "row", alignItems: "center" },
});
