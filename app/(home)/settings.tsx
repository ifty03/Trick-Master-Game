import React, { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useAuth, useUser } from "@clerk/expo";
import * as ImagePicker from "expo-image-picker";
import * as Haptics from "expo-haptics";
import Constants from "expo-constants";
import { useVoiceSettings } from "@/lib/voiceHelper";
import { bidHintsPref, musicPref, phoneVoicePref, reduceMotionPref, soundEffectsPref, tutorialDonePref, usePref } from "@/lib/prefs";
import { useLang, useT } from "@/lib/i18n";
import { playSound } from "@/lib/sound";
import { say } from "@/lib/voiceHelper";
import { apiFetch } from "@/lib/api";
import UserProfileWrapper from "@/components/UserProfileWrapper";
import {
  Avatar,
  Caps,
  Dialog,
  GlassPanel,
  GoldText,
  JaliPattern,
  Rise,
  RoyalBackground,
  RoyalButton,
  RText,
  ScreenHeader,
  Sheet,
  Toggle,
} from "@/components/royal";
import { colors, palette, radius, space } from "@/theme/tokens";
import { unregisterPush } from "@/lib/push";

export default function SettingsScreen() {
  const t = useT();
  const [lang, setLang] = useLang();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useUser();
  const { signOut } = useAuth();

  const { isMuted, setMuted } = useVoiceSettings();
  const [reduceMotion, setReduceMotion] = usePref(reduceMotionPref);
  const [music, setMusic] = usePref(musicPref);
  const [bidHints, setBidHints] = usePref(bidHintsPref);
  const [phoneVoice, setPhoneVoice] = usePref(phoneVoicePref);
  const [soundFx, setSoundFx] = usePref(soundEffectsPref);

  const [updatingAvatar, setUpdatingAvatar] = useState(false);

  // Alert State
  const [alertConfig, setAlertConfig] = useState<{
    visible: boolean;
    type: "success" | "error" | "info";
    title: string;
    message: string;
  }>({
    visible: false,
    type: "info",
    title: "",
    message: "",
  });

  const showAlert = (type: "success" | "error" | "info", title: string, message: string) => {
    setAlertConfig({ visible: true, type, title, message });
  };

  const handlePickAvatar = async () => {
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permissionResult.granted) {
      showAlert("error", t("Permission denied", "অনুমতি নেই"), t("We need access to your photos to upload a profile picture.", "প্রোফাইল ছবির জন্য তোমার ছবিগুলো দেখার অনুমতি লাগবে।"));
      return;
    }

    const pickerResult = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.2,
      base64: true,
    });

    if (pickerResult.canceled || !pickerResult.assets?.[0]) {
      return;
    }

    setUpdatingAvatar(true);
    try {
      const asset = pickerResult.assets[0];
      if (!asset.base64) {
        throw new Error("Failed to retrieve image data");
      }

      const mimeType = asset.mimeType || "image/jpeg";
      const fileData = `data:${mimeType};base64,${asset.base64}`;

      await user?.setProfileImage({ file: fileData });

      const updatedEmail = user?.emailAddresses[0]?.emailAddress || "";
      const updatedUsername = user?.firstName || user?.username || "Player";

      await apiFetch("/profiles/sync", {
        method: "POST",
        body: JSON.stringify({
          username: updatedUsername,
          email: updatedEmail,
          avatarUrl: user?.imageUrl,
        }),
      });

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showAlert("success", t("Done", "হয়ে গেছে"), t("Profile image updated.", "প্রোফাইল ছবি বদলানো হয়েছে।"));
    } catch (e: any) {
      console.error("Avatar update error:", e);
      showAlert("error", t("Error", "সমস্যা"), e?.message || t("Failed to update profile image", "প্রোফাইল ছবি বদলানো গেল না"));
    } finally {
      setUpdatingAvatar(false);
    }
  };

  // Modal Visibility States
  const [rulesVisible, setRulesVisible] = useState(false);
  const [termsVisible, setTermsVisible] = useState(false);
  const [privacyVisible, setPrivacyVisible] = useState(false);
  const [deleteVisible, setDeleteVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const email = user?.emailAddresses[0]?.emailAddress ?? "Guest Session";
  const emailPrefix = user?.emailAddresses[0]?.emailAddress?.split("@")[0] || "";
  const username = user?.firstName || user?.username || emailPrefix || "Player";

  const handleToggleVoice = (value: boolean) => {
    // Note: voice mute state is stored as "isMuted". So if voice is ENABLED, isMuted is FALSE.
    setMuted(!value);
    if (value) say("youWonTrick"); // a sample, so you hear what it sounds like
  };

  const handleToggleSounds = (value: boolean) => {
    setSoundFx(value);
    if (value) playSound("turn");
  };

  const handleLogout = async () => {
    try {
      await unregisterPush();
      await signOut();
      router.replace("/(auth)/sign-in");
    } catch (err) {
      console.error("Logout error:", err);
    }
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      // 1) Clean up server-side data while still authenticated
      await apiFetch("/profiles/me", { method: "DELETE" });
      // 2) Delete the Clerk auth account (also ends the session)
      await user?.delete();
      setDeleteVisible(false);
      router.replace("/(auth)/sign-in");
    } catch (e: any) {
      console.error("Delete account error:", e);
      setDeleting(false);
      setDeleteVisible(false);
      showAlert("error", t("Error", "সমস্যা"), e?.message || t("Failed to delete account. Please try again.", "অ্যাকাউন্ট মোছা গেল না। আবার চেষ্টা করো।"));
    }
  };

  return (
    <RoyalBackground>
      <View style={{ flex: 1, paddingTop: insets.top }}>
        <ScreenHeader title={t("Settings", "সেটিংস")} onBack={() => router.back()} />

        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 40 }]}
          showsVerticalScrollIndicator={false}
        >
          {/* Profile */}
          <Rise delay={60}>
            <GlassPanel radius={26} style={styles.profile}>
              <JaliPattern opacity={0.06} spacing={14} />
              <Pressable
                onPress={handlePickAvatar}
                disabled={updatingAvatar}
                accessibilityLabel="Change profile picture"
                style={styles.avatarWrap}
              >
                <Avatar name={username} uri={user?.imageUrl} size={84} />
                <View style={styles.cameraBadge}>
                  {updatingAvatar ? (
                    <ActivityIndicator size="small" color={colors.textOnGold} />
                  ) : (
                    <Ionicons name="camera" size={13} color={colors.textOnGold} />
                  )}
                </View>
              </Pressable>
              <GoldText variant="title" align="center" sheen={false}>
                {username}
              </GoldText>
              <RText variant="bodySmall" color={palette.textMuted} numberOfLines={1}>
                {email}
              </RText>
            </GlassPanel>
          </Rise>

          <Rise delay={120}>
            <UserProfileWrapper />
          </Rise>

          <Rise delay={160} style={styles.section}>
            <Caps style={styles.sectionLabel}>{t("Game", "খেলা")}</Caps>
            <GlassPanel radius={radius.xl}>
              <Row
                icon="language-outline"
                label={t("Language", "ভাষা")}
                sub={t("English or Bangla", "ইংরেজি বা বাংলা")}
                right={
                  <View style={styles.langSwitch} accessibilityRole="radiogroup">
                    {(["en", "bn"] as const).map((l) => (
                      <Pressable
                        key={l}
                        onPress={() => setLang(l)}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: lang === l }}
                        accessibilityLabel={l === "en" ? "English" : "Bangla"}
                        style={[styles.langOpt, lang === l && styles.langOptOn]}
                      >
                        <RText variant="label" style={{ fontSize: 12 }} color={lang === l ? palette.night : palette.gold200}>
                          {l === "en" ? "EN" : "বাংলা"}
                        </RText>
                      </Pressable>
                    ))}
                  </View>
                }
              />
              <View style={styles.divider} />
              <Row
                icon="musical-notes-outline"
                label={t("Sound effects", "সাউন্ড")}
                sub={t("Tabla, cards, coins and bells", "তবলা, তাস, পয়সা আর ঘণ্টা")}
                right={<Toggle value={soundFx} onChange={handleToggleSounds} />}
              />
              <View style={styles.divider} />
              <Row
                icon="headset-outline"
                label={t("Background music", "পেছনের সুর")}
                sub={t("Soft tabla and sitar while you play", "খেলার সময় হালকা তবলা আর সেতার")}
                right={<Toggle value={music} onChange={setMusic} />}
              />
              <View style={styles.divider} />
              <Row
                icon="mic-outline"
                label={t("Bengali announcer", "বাংলা ধারাভাষ্য")}
                sub={t("Calls your turn, big bids and tricks", "তোমার পালা, বড় ডাক আর হাত জেতা বলে দেয়")}
                right={<Toggle value={!isMuted} onChange={handleToggleVoice} />}
              />
              <View style={styles.divider} />
              <Row
                icon="phone-portrait-outline"
                label={t("Phone voice", "ফোনের কণ্ঠ")}
                sub={t("Read lines aloud when there's no recording", "রেকর্ডিং না থাকলে ফোনের কণ্ঠে বলবে")}
                right={<Toggle value={phoneVoice} onChange={setPhoneVoice} />}
              />
              <View style={styles.divider} />
              <Row
                icon="bulb-outline"
                label={t("Bid hints", "ডাকের পরামর্শ")}
                sub={t("Safe and bold bids from your hand", "তোমার হাত দেখে নিরাপদ আর সাহসী ডাক")}
                right={<Toggle value={bidHints} onChange={setBidHints} />}
              />
              <View style={styles.divider} />
              <Row
                icon="sparkles-outline"
                label={t("Reduce motion", "কম অ্যানিমেশন")}
                sub={t("Calmer animations and fewer effects", "শান্ত অ্যানিমেশন, কম ইফেক্ট")}
                right={<Toggle value={reduceMotion} onChange={setReduceMotion} />}
              />
            </GlassPanel>
          </Rise>

          <Rise delay={200} style={styles.section}>
            <Caps style={styles.sectionLabel}>{t("Help & legal", "সাহায্য ও নিয়মকানুন")}</Caps>
            <GlassPanel radius={radius.xl}>
              <Row icon="book-outline" label={t("How to play", "কীভাবে খেলবে")} sub={t("Bidding, tricks and scoring", "ডাক, হাত আর স্কোর")} onPress={() => setRulesVisible(true)} />
              <View style={styles.divider} />
              <Row
                icon="school-outline"
                label={t("Play the guided game", "শেখার খেলা খেলো")}
                sub={t("A short game against bots, with tips", "টিপস সহ বটের সাথে ছোট খেলা")}
                onPress={() => {
                  tutorialDonePref.set(false);
                  router.back(); // the lobby shows the guided-game card again
                }}
              />
              <View style={styles.divider} />
              <Row icon="document-text-outline" label={t("Terms & conditions", "শর্তাবলি")} onPress={() => setTermsVisible(true)} />
              <View style={styles.divider} />
              <Row icon="shield-checkmark-outline" label={t("Privacy policy", "গোপনীয়তা নীতি")} onPress={() => setPrivacyVisible(true)} />
            </GlassPanel>
          </Rise>

          <Rise delay={240} style={styles.section}>
            <Caps style={styles.sectionLabel}>{t("Account", "অ্যাকাউন্ট")}</Caps>
            <GlassPanel radius={radius.xl}>
              <Row icon="log-out-outline" label={t("Sign out", "সাইন আউট")} onPress={handleLogout} />
              <View style={styles.divider} />
              <Row
                icon="trash-outline"
                label={t("Delete account", "অ্যাকাউন্ট মুছে ফেলো")}
                sub={t("Permanently removes your account and data", "তোমার অ্যাকাউন্ট ও তথ্য চিরতরে মুছে যাবে")}
                danger
                onPress={() => setDeleteVisible(true)}
              />
            </GlassPanel>
          </Rise>

          <RText variant="bodySmall" color={palette.textFaint} align="center" style={{ marginTop: space.md }}>
            Trick Master · version {Constants.expoConfig?.version ?? "—"}
          </RText>
        </ScrollView>
      </View>

      <Sheet
        visible={rulesVisible}
        onClose={() => setRulesVisible(false)}
        eyebrow={t("Rules of the table", "টেবিলের নিয়ম")}
        title={t("How to play", "কীভাবে খেলবে")}
      >
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.doc}>
          <DocSection title={t("The deck", "তাস")}>
            {t(
              "Every card is a number in steps of 5 (5, 10, 15 …). There are no suits: the higher number is always stronger.",
              "প্রতিটা তাস ৫-এর ঘরের একটা সংখ্যা (৫, ১০, ১৫ …)। কোনো রং নেই: বড় সংখ্যাই সবসময় জোরালো।",
            )}
          </DocSection>
          <DocSection title={t("1 · Deal", "১ · বাটা")}>
            {t(
              "The dealer shuffles and deals everyone the same number of cards. The dealer moves one seat each round.",
              "যে বাটে সে তাস মিশিয়ে সবাইকে সমান তাস দেয়। প্রতি রাউন্ডে বাটার পালা এক আসন সরে।",
            )}
          </DocSection>
          <DocSection title={t("2 · Bid", "২ · ডাক")}>
            {t(
              "Look at your hand and bid how many points you think you will collect. Bids stay sealed until everyone has bid.",
              "হাত দেখে ডাকো, কত পয়েন্ট তুলতে পারবে বলে মনে হয়। সবার ডাক শেষ না হওয়া পর্যন্ত ডাক গোপন থাকে।",
            )}
          </DocSection>
          <DocSection title={t("3 · Play", "৩ · খেলা")}>
            {t(
              "The player after the dealer leads. Everyone plays one card; the highest card wins the trick and its winner collects the sum of all cards in it, then leads the next trick.",
              "বাটার পরের জন প্রথম তাস দেয়। সবাই একটা করে তাস দেয়; সবচেয়ে বড় তাস হাত জেতে, জয়ী ওই হাতের সব তাসের যোগফল পায় আর পরের হাত শুরু করে।",
            )}
          </DocSection>
          <DocSection title={t("4 · Score", "৪ · স্কোর")}>
            {t(
              "Collect at least your bid and you score your bid. Fall short and you score 0 for the round. Highest total after the last round wins.",
              "ডাকের সমান বা বেশি তুললে ডাকের পয়েন্ট পাবে। কম হলে ওই রাউন্ডে ০। শেষ রাউন্ডের পর যার মোট সবচেয়ে বেশি, সে জেতে।",
            )}
          </DocSection>
          <DocSection title={t("Challenges ⚔️ (if the table has them on)", "চ্যালেঞ্জ ⚔️ (টেবিলে চালু থাকলে)")}>
            {t(
              "After the bids you can challenge one player you think will miss. If they accept and make their bid, they score double and you lose your bid. If they miss, you gain their bid and they lose it. If they decline, nobody loses points, but they are the 🐔 Murgi for the round.",
              "ডাকের পর যে পারবে না মনে হয়, তাকে চ্যালেঞ্জ দিতে পারো। সে নিয়ে ডাক মেলালে দ্বিগুণ পাবে, তোমার ডাক যাবে। না মেলালে তার ডাকের পয়েন্ট তুমি পাবে, সে হারাবে। না নিলে কারও পয়েন্ট যাবে না, কিন্তু ওই রাউন্ডে সে 🐔 মুরগি।",
            )}
          </DocSection>
          <DocSection title={t("Roast mode 🩴 (if the table has it on)", "রোস্ট মোড 🩴 (টেবিলে চালু থাকলে)")}>
            {t(
              "Miss your bid and the others can slap you, throw a chappal and give you a nickname for the rest of the game. It never changes the score.",
              "ডাক মেলাতে না পারলে বাকিরা থাপ্পড় মারতে, চপ্পল ছুড়তে আর খেলার বাকি সময়ের জন্য নতুন নাম দিতে পারে। স্কোরে কোনো প্রভাব নেই।",
            )}
          </DocSection>
          <DocSection title={t("If someone drops out", "কেউ চলে গেলে")}>
            {t(
              "Their seat stays at the table. After a short wait an autopilot plays for them until they come back, so the game never stalls.",
              "তার আসন টেবিলেই থাকে। একটু পরে অটোপাইলট তার হয়ে খেলে, যতক্ষণ না সে ফেরে, তাই খেলা কখনো আটকে থাকে না।",
            )}
          </DocSection>
        </ScrollView>
      </Sheet>

      <Sheet visible={termsVisible} onClose={() => setTermsVisible(false)} eyebrow="Last updated June 2026" title="Terms & conditions">
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.doc}>
          <RText color={palette.textSoft}>
            Welcome to Trick Master. By creating an account and playing multiplayer matches, you agree to these terms.
          </RText>
          <DocSection title="Account security">
            Accounts are managed through Clerk authentication. Keep your sign-in details private. Abuse, hacking or attempts to disrupt the
            service lead to immediate account termination.
          </DocSection>
          <DocSection title="Limitation of liability">
            The game is provided as-is and as-available. We are not liable for network latency, server downtime, disconnections or lost
            game statistics.
          </DocSection>
        </ScrollView>
      </Sheet>

      <Sheet visible={privacyVisible} onClose={() => setPrivacyVisible(false)} eyebrow="Last updated June 2026" title="Privacy policy">
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.doc}>
          <RText color={palette.textSoft}>Your privacy matters. This policy describes what we collect and how we protect it.</RText>
          <DocSection title="What we collect">
            We sync your email address and username from Clerk to create your profile and show standings. This data is used only to run
            matches and display results.
          </DocSection>
          <DocSection title="Third-party services">
            We do not sell, trade or share profile data. Authentication (Clerk) and the database (MongoDB Atlas) handle data under their own
            compliance policies.
          </DocSection>
        </ScrollView>
      </Sheet>

      <Dialog
        visible={deleteVisible}
        onClose={() => !deleting && setDeleteVisible(false)}
        tone="ruby"
        icon="warning-outline"
        title={t("Delete your account?", "অ্যাকাউন্ট মুছবে?")}
        message={t(
          "This permanently deletes your account and profile, and a bot takes your seat in any game you're in. This can't be undone.",
          "এতে তোমার অ্যাকাউন্ট ও প্রোফাইল চিরতরে মুছে যাবে, আর চলমান খেলায় তোমার জায়গায় বট খেলবে। এটা আর ফেরানো যাবে না।",
        )}
        footer={
          <>
            <RoyalButton label={t("Cancel", "বাতিল")} variant="ghost" onPress={() => setDeleteVisible(false)} disabled={deleting} style={{ flex: 1 }} />
            <RoyalButton label={t("Delete", "মুছে ফেলো")} variant="ruby" onPress={handleDeleteAccount} loading={deleting} style={{ flex: 1 }} />
          </>
        }
      />

      <Dialog
        visible={alertConfig.visible}
        onClose={() => setAlertConfig((prev) => ({ ...prev, visible: false }))}
        tone={alertConfig.type === "error" ? "ruby" : "gold"}
        icon={alertConfig.type === "success" ? "checkmark-circle-outline" : alertConfig.type === "error" ? "alert-circle-outline" : "information-circle-outline"}
        title={alertConfig.title}
        message={alertConfig.message}
        footer={
          <RoyalButton label="OK" onPress={() => setAlertConfig((prev) => ({ ...prev, visible: false }))} style={{ flex: 1 }} />
        }
      />
    </RoyalBackground>
  );
}

function Row({
  icon,
  label,
  sub,
  right,
  onPress,
  danger,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  sub?: string;
  right?: React.ReactNode;
  onPress?: () => void;
  danger?: boolean;
}) {
  const tint = danger ? palette.rubyText : palette.gold300;
  const content = (
    <View style={styles.row}>
      <View style={[styles.rowIcon, { borderColor: danger ? "rgba(255,107,134,0.4)" : colors.hairlineStrong }]}>
        <Ionicons name={icon} size={18} color={tint} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <RText variant="label" color={danger ? palette.rubyText : colors.text} style={{ fontSize: 14 }}>
          {label}
        </RText>
        {sub && (
          <RText variant="bodySmall" color={palette.textMuted}>
            {sub}
          </RText>
        )}
      </View>
      {right ?? (onPress && <Ionicons name="chevron-forward" size={16} color={palette.textFaint} />)}
    </View>
  );
  if (!onPress) return content;
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [pressed && { backgroundColor: "rgba(227,195,132,0.06)" }]}
    >
      {content}
    </Pressable>
  );
}

function DocSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 4 }}>
      <RText variant="heading" style={{ fontSize: 19 }} color={palette.gold200}>
        {title}
      </RText>
      <RText color={palette.textSoft} style={{ lineHeight: 21 }}>
        {children}
      </RText>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: space.xl, paddingTop: space.md, gap: space.xl },
  profile: { alignItems: "center", paddingVertical: space.xxl, paddingHorizontal: space.xl, gap: 4 },
  avatarWrap: { marginBottom: space.md },
  cameraBadge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: palette.gold300,
    borderWidth: 2,
    borderColor: palette.night,
    alignItems: "center",
    justifyContent: "center",
  },
  section: { gap: space.sm },
  sectionLabel: { marginLeft: space.xs },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingVertical: 14 },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.2)",
  },
  divider: { height: 1, backgroundColor: colors.divider, marginLeft: 66 },
  langSwitch: { flexDirection: "row", gap: 2, padding: 3, borderRadius: 999, borderWidth: 1, borderColor: colors.hairline },
  langOpt: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  langOptOn: { backgroundColor: palette.gold300 },
  doc: { gap: space.lg, paddingBottom: space.lg },
});
