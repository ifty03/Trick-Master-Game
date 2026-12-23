// Play the bots with no internet: set up a game, continue a saved one, or look
// back at the offline games on this phone.
import React, { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth, useUser } from "@clerk/expo";
import { useFocusEffect, useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BotLevelPicker } from "@/components/BotLevelPicker";
import { Caps, Field, GlassPanel, Rise, RoyalBackground, RoyalButton, RText, ScreenHeader, Stepper, Toggle } from "@/components/royal";
import { useT } from "@/lib/i18n";
import { localMe, offlineHistory, savedTable, startOffline, type OfflineResult } from "@/lib/offline";
import { botLevelPref, deviceKeyPref, offlineNamePref, usePref } from "@/lib/prefs";
import { palette, radius, space } from "@/theme/tokens";

type Saved = NonNullable<Awaited<ReturnType<typeof savedTable>>>;

export default function OfflineScreen() {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isSignedIn } = useAuth();
  const { user } = useUser();
  const [name, setName] = usePref(offlineNamePref);
  const [botLevel, setBotLevel] = usePref(botLevelPref);
  const [bots, setBots] = useState(3);
  const [rounds, setRounds] = useState(3);
  const [roast, setRoast] = useState(true);
  const [challenges, setChallenges] = useState(true);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [history, setHistory] = useState<OfflineResult[]>([]);

  useFocusEffect(
    useCallback(() => {
      let on = true;
      Promise.all([savedTable(), offlineHistory(), deviceKeyPref.ready]).then(([s, h]) => {
        if (!on) return;
        setSaved(s);
        setHistory(h);
      });
      return () => {
        on = false;
      };
    }, []),
  );

  const start = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    const id = startOffline({
      username: name.trim() || user?.firstName || user?.username || t("Player", "খেলোয়াড়"),
      bots,
      cardsPerPlayer: 10,
      totalRounds: rounds,
      botLevel,
      roastMode: roast,
      challengeMode: challenges,
    });
    router.push(`/offline/game/${id}` as never);
  };

  const back = () => {
    if (router.canGoBack()) router.back();
    else router.replace(isSignedIn ? "/(home)/lobby" : "/");
  };

  return (
    <RoyalBackground>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: insets.top + space.md, paddingBottom: insets.bottom + space.xxl, paddingHorizontal: space.lg, gap: space.lg }}
      >
        <ScreenHeader eyebrow={t("No internet needed", "ইন্টারনেট লাগবে না")} title={t("Play offline", "অফলাইনে খেলো")} onBack={back} />

        {saved && (
          <Rise>
            <GlassPanel radius={radius.xl} borderColor={palette.gold500} style={styles.panel}>
              <Caps color={palette.gold300}>{t("Saved game", "রাখা খেলা")}</Caps>
              <RText variant="bodySmall" color={palette.textSoft}>
                {t(
                  `Round ${saved.engine.currentRound} of ${saved.options.totalRounds}, against ${saved.players.length - 1} bots`,
                  `রাউন্ড ${saved.engine.currentRound} / ${saved.options.totalRounds}, ${saved.players.length - 1} জন বটের সাথে`,
                )}
              </RText>
              <RoyalButton label={t("Continue", "চালিয়ে যাও")} onPress={() => router.push(`/offline/game/${saved.id}` as never)} />
            </GlassPanel>
          </Rise>
        )}

        <Rise>
          <GlassPanel radius={radius.xl} style={styles.panel}>
            <Caps color={palette.gold300}>{t("Friends beside you", "পাশের বন্ধুরা")}</Caps>
            <RText variant="bodySmall" color={palette.textSoft}>
              {t("Play together on the same Wi-Fi or one phone's hotspot. No internet needed.", "একই ওয়াইফাই বা একজনের হটস্পটে একসাথে খেলো। ইন্টারনেট লাগবে না।")}
            </RText>
            <RoyalButton
              label={t("Play with friends nearby", "পাশের বন্ধুদের সাথে খেলো")}
              variant="glass"
              onPress={() => router.push("/offline/nearby" as never)}
              icon={<Ionicons name="people-outline" size={16} color={palette.gold200} />}
            />
          </GlassPanel>
        </Rise>

        <Rise index={1}>
          <GlassPanel radius={radius.xl} style={styles.panel}>
            <Caps color={palette.gold300}>{t("Play the bots", "বটের সাথে খেলো")}</Caps>
            <Field
              label={t("Your name", "তোমার নাম")}
              icon="person-outline"
              value={name}
              onChangeText={setName}
              placeholder={user?.firstName ?? t("Player", "খেলোয়াড়")}
              maxLength={20}
              autoCorrect={false}
            />
            <View style={styles.row}>
              <View style={{ flex: 1, gap: 7 }}>
                <Caps>{t("Bots", "বট")}</Caps>
                <Stepper value={bots} onChange={setBots} min={1} max={5} />
              </View>
              <View style={{ flex: 1, gap: 7 }}>
                <Caps>{t("Rounds", "রাউন্ড")}</Caps>
                <Stepper value={rounds} onChange={setRounds} min={1} max={10} />
              </View>
            </View>
            <BotLevelPicker value={botLevel} onChange={setBotLevel} />
            <View style={styles.row}>
              <RText variant="label" style={{ flex: 1 }}>{t("Roast mode 🩴", "রোস্ট মোড 🩴")}</RText>
              <Toggle value={roast} onChange={setRoast} />
            </View>
            <View style={styles.row}>
              <RText variant="label" style={{ flex: 1 }}>{t("Challenges ⚔️", "চ্যালেঞ্জ ⚔️")}</RText>
              <Toggle value={challenges} onChange={setChallenges} />
            </View>
            <RoyalButton label={t("Deal me in", "শুরু করো")} variant={saved ? "ghost" : undefined} onPress={start} />
            <RText variant="bodySmall" color={palette.textMuted} align="center">
              {saved
                ? t("A new game replaces your saved one.", "নতুন খেলা শুরু করলে রাখা খেলাটা মুছে যাবে।")
                : t("Offline games don't change your rating or the leaderboard.", "অফলাইন খেলা তোমার রেটিং বা লিডারবোর্ড বদলায় না।")}
            </RText>
          </GlassPanel>
        </Rise>

        {(__DEV__ || process.env.EXPO_PUBLIC_NEARBY_TEST === "1") && (
          <RoyalButton
            label={t("Test nearby connection", "কাছের ফোনের সংযোগ টেস্ট")}
            variant="glass"
            height={44}
            onPress={() => router.push("/offline/nearby-test" as never)}
            icon={<Ionicons name="wifi" size={15} color={palette.gold200} />}
          />
        )}

        {history.length > 0 && (
          <Rise index={2} style={{ gap: space.sm }}>
            <Caps color={palette.gold300}>{t("Offline games on this phone", "এই ফোনের অফলাইন খেলা")}</Caps>
            {history.map((h) => {
              const mine = h.state.scores[localMe(h.id)] ?? 0;
              // Same order as the results page, ties included.
              const order = [...h.players].sort((a, b) => (h.state.scores[b.clerk_user_id] ?? 0) - (h.state.scores[a.clerk_user_id] ?? 0));
              const rank = 1 + order.findIndex((p) => p.clerk_user_id === localMe(h.id));
              const friends = h.players.filter((p) => p.clerk_user_id !== localMe(h.id) && !p.clerk_user_id.startsWith("bot:")).map((p) => p.username);
              const bots = h.players.filter((p) => p.clerk_user_id.startsWith("bot:")).length;
              const against = [...friends, ...(bots ? [t(bots === 1 ? "1 bot" : `${bots} bots`, `${bots} বট`)] : [])].join(", ");
              return (
                <Pressable key={h.id} accessibilityRole="button" onPress={() => router.push(`/offline/results/${h.id}?past=1` as never)}>
                  <GlassPanel radius={radius.lg} style={styles.past}>
                    <Ionicons name={rank === 1 ? "trophy" : "trophy-outline"} size={18} color={rank === 1 ? palette.gold300 : palette.textMuted} />
                    <View style={{ flex: 1 }}>
                      <RText variant="label">{t(`Place ${rank} of ${h.players.length}`, `${h.players.length} জনে ${rank} নম্বর`)}</RText>
                      <RText variant="bodySmall" color={palette.textMuted} numberOfLines={2}>
                        {`${new Date(h.finishedAt).toLocaleDateString()} · ${against}`}
                      </RText>
                    </View>
                    <RText variant="number" color={palette.gold200}>{mine.toLocaleString()}</RText>
                  </GlassPanel>
                </Pressable>
              );
            })}
          </Rise>
        )}
      </ScrollView>
    </RoyalBackground>
  );
}

const styles = StyleSheet.create({
  panel: { padding: space.lg, gap: space.lg },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  past: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md },
});
