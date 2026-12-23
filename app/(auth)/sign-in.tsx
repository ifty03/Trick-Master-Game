import React, { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { useOAuth, useSignIn } from "@clerk/expo";
import { AppleSignInButton } from "@/components/AppleSignInButton";
import { Link, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import { Ionicons } from "@expo/vector-icons";
import { AuthShell, Divider, ErrorBanner, Field, RoyalBackground, RoyalButton, RText } from "@/components/royal";
import { palette } from "@/theme/tokens";
import { tNow, useT } from "@/lib/i18n";

WebBrowser.maybeCompleteAuthSession();


export default function SignInScreen() {
  const t = useT();
  const { signIn, errors, fetchStatus } = useSignIn();
  const { startOAuthFlow } = useOAuth({ strategy: "oauth_google" });
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState("");
  const [generalError, setGeneralError] = useState<string | null>(null);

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

  const handleSignIn = async () => {
    if (!signIn) return;
    setGeneralError(null);
    try {
      // Step 1: Create the sign-in attempt with email
      const res = await signIn.create({ identifier: email });
      if (res.error) {
        console.error("sign-in create error:", JSON.stringify(res.error));
        setGeneralError(res.error.longMessage || res.error.message || tNow("Sign in failed.", "সাইন ইন হলো না।"));
        return;
      }

      // Step 2: Authenticate password
      const passRes = await signIn.password({ password });
      if (passRes.error) {
        console.error("sign-in password error:", JSON.stringify(passRes.error));
        setGeneralError(passRes.error.longMessage || passRes.error.message || tNow("Sign in failed.", "সাইন ইন হলো না।"));
        return;
      }

      // Step 3: Check status and finalize or request verification
      if (signIn.status === "complete") {
        const finalizeRes = await signIn.finalize();
        if (finalizeRes.error) {
          setGeneralError(finalizeRes.error.longMessage || finalizeRes.error.message || tNow("Failed to finalize session.", "সেশন শুরু করা গেল না।"));
        } else {
          router.replace("/(home)/lobby");
        }
      } else if (signIn.status === "needs_client_trust" || signIn.status === "needs_second_factor") {
        const emailCodeFactor = signIn.supportedSecondFactors?.find(
          (f) => f.strategy === "email_code"
        );
        if (emailCodeFactor) {
          const sendRes = await signIn.mfa.sendEmailCode();
          if (sendRes.error) {
            setGeneralError(sendRes.error.longMessage || sendRes.error.message || tNow("Failed to send code.", "কোড পাঠানো গেল না।"));
          }
        } else {
          const phoneCodeFactor = signIn.supportedSecondFactors?.find(
            (f) => f.strategy === "phone_code"
          );
          if (phoneCodeFactor) {
            const sendRes = await signIn.mfa.sendPhoneCode();
            if (sendRes.error) {
              setGeneralError(sendRes.error.longMessage || sendRes.error.message || tNow("Failed to send SMS code.", "SMS কোড পাঠানো গেল না।"));
            }
          } else {
            setGeneralError(tNow("This account needs a sign-in method the app doesn't support yet.", "এই অ্যাকাউন্টের যাচাইয়ের উপায়টা অ্যাপে এখনো নেই।"));
          }
        }
      } else {
        setGeneralError(`Authentication required: ${signIn.status}`);
      }
    } catch (e: any) {
      console.error("sign-in exception:", e);
      setGeneralError(e?.message || tNow("Sign in failed. Please try again.", "সাইন ইন হলো না। আবার চেষ্টা করো।"));
    }
  };

  const handleVerify = async () => {
    if (!signIn) return;
    setGeneralError(null);
    try {
      const emailCodeFactor = signIn.supportedSecondFactors?.find(
        (f) => f.strategy === "email_code"
      );
      const phoneCodeFactor = signIn.supportedSecondFactors?.find(
        (f) => f.strategy === "phone_code"
      );

      let res;
      if (emailCodeFactor) {
        res = await signIn.mfa.verifyEmailCode({ code });
      } else if (phoneCodeFactor) {
        res = await signIn.mfa.verifyPhoneCode({ code });
      } else {
        setGeneralError(tNow("No supported MFA verification strategy found.", "যাচাইয়ের কোনো সমর্থিত উপায় পাওয়া যায়নি।"));
        return;
      }

      if (res.error) {
        setGeneralError(res.error.longMessage || res.error.message || tNow("Verification failed.", "যাচাই হলো না।"));
        return;
      }
      if (signIn.status === "complete") {
        const finalizeRes = await signIn.finalize();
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
    if (!signIn) return;
    setGeneralError(null);
    try {
      const emailCodeFactor = signIn.supportedSecondFactors?.find(
        (f) => f.strategy === "email_code"
      );
      const phoneCodeFactor = signIn.supportedSecondFactors?.find(
        (f) => f.strategy === "phone_code"
      );

      let res;
      if (emailCodeFactor) {
        res = await signIn.mfa.sendEmailCode();
      } else if (phoneCodeFactor) {
        res = await signIn.mfa.sendPhoneCode();
      } else {
        setGeneralError(tNow("No supported MFA verification strategy found.", "যাচাইয়ের কোনো সমর্থিত উপায় পাওয়া যায়নি।"));
        return;
      }

      if (res.error) {
        setGeneralError(res.error.longMessage || res.error.message || tNow("Failed to resend code.", "আবার কোড পাঠানো গেল না।"));
      }
    } catch (e: any) {
      console.error("resend code exception:", e);
      setGeneralError(e?.message || tNow("Failed to resend code.", "আবার কোড পাঠানো গেল না।"));
    }
  };

  const handleStartOver = async () => {
    if (!signIn) return;
    setGeneralError(null);
    setCode("");
    try {
      await signIn.reset();
    } catch (e: any) {
      console.error("reset exception:", e);
    }
  };
  const busy = fetchStatus === "fetching";

  if (!signIn) {
    return (
      <RoyalBackground style={{ alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator color={palette.gold300} size="large" />
      </RoyalBackground>
    );
  }

  if (signIn.status === "needs_client_trust" || signIn.status === "needs_second_factor") {
    return (
      <AuthShell icon="mail-open-outline" eyebrow={t("One more step", "আর এক ধাপ")} title={t("Check your email", "ইমেইল দেখো")} subtitle={t(`Enter the code we sent to ${email}`, `${email}-এ পাঠানো কোডটা দাও`)}>
        <Field
          code
          value={code}
          onChangeText={setCode}
          placeholder="••••••"
          keyboardType="number-pad"
          maxLength={6}
          autoFocus
          error={errors?.fields?.code?.message}
        />
        <ErrorBanner message={generalError} />
        <RoyalButton label={t("Verify", "যাচাই করো")} onPress={handleVerify} disabled={!code} loading={busy} />
        <View style={styles.linkRow}>
          <TextLink label={t("Resend code", "আবার কোড পাঠাও")} onPress={handleResendCode} disabled={busy} />
          <TextLink label={t("Start over", "আবার শুরু করো")} onPress={handleStartOver} disabled={busy} />
        </View>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={t("Welcome back", "আবার স্বাগতম")}
      subtitle={t("Sign in and put your brain to work", "সাইন ইন করো, মগজ খাটাও")}
      footer={
        <View style={styles.footerRow}>
          <RText color={palette.textMuted}>{t("New here? ", "নতুন? ")}</RText>
          <Link href="/(auth)/sign-up" asChild>
            <Pressable hitSlop={8}>
              <RText variant="label" color={palette.gold300}>
                {t("Create an account", "অ্যাকাউন্ট খোলো")}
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
        error={errors?.fields?.identifier?.message}
      />
      <Field
        label={t("Password", "পাসওয়ার্ড")}
        icon="lock-closed-outline"
        password
        value={password}
        onChangeText={setPassword}
        placeholder="••••••••"
        autoComplete="password"
        onSubmitEditing={handleSignIn}
        error={errors?.fields?.password?.message}
      />
      <ErrorBanner message={generalError} />
      <RoyalButton label={t("Continue", "এগিয়ে যাও")} onPress={handleSignIn} disabled={!email || !password} loading={busy} />
      <Divider label={t("or", "অথবা")} />
      <AppleSignInButton mode="sign-in" onError={setGeneralError} />
      <RoyalButton
        label={t("Continue with Google", "Google দিয়ে এগোও")}
        variant="ghost"
        onPress={onSelectAuth}
        icon={<Ionicons name="logo-google" size={16} color={palette.gold300} />}
      />
      <RoyalButton
        label={t("Play offline with bots", "ইন্টারনেট ছাড়া বটের সাথে খেলো")}
        variant="glass"
        height={44}
        onPress={() => router.push("/offline" as never)}
        icon={<Ionicons name="airplane-outline" size={15} color={palette.gold200} />}
      />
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
