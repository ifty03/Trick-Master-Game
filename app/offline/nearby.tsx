// Play with friends beside you, with no internet: open a table on one phone,
// find it from the others, and wait together until the host starts.
import React, { useCallback, useEffect, useState } from "react";
import { AppState, BackHandler, ScrollView, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useUser } from "@clerk/expo";
import { useFocusEffect, useRouter } from "expo-router";
import { useKeepAwake } from "expo-keep-awake";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BotLevelPicker } from "@/components/BotLevelPicker";
import { NearbyHelp } from "@/components/NearbyHelp";
import { Avatar, Caps, Dialog, Field, GlassPanel, IconButton, Rise, RoyalBackground, RoyalButton, RText, ScreenHeader, Stepper, Toggle } from "@/components/royal";
import { useT } from "@/lib/i18n";
import { localAddresses, NEARBY_VERSION, type TableAd } from "@/lib/nearby/link";
import { nearbyNative } from "@/lib/nearby/native";
import {
  changeSettings,
  DEFAULT_SETTINGS,
  endNearby,
  findTables,
  joinTable,
  lastTable,
  leaveSession,
  openTable,
  rejoinLast,
  removeMember,
  reopenTable,
  savedNearby,
  startNearby,
  takeEnded,
  useSession,
  type EndReason,
  type LastTable,
  type SessionState,
  type TableInfo,
} from "@/lib/nearby/session";
import { MAX_PLAYERS } from "@/lib/offline/table";
import { say } from "@/lib/offline/say";
import { offlineNamePref, usePref } from "@/lib/prefs";
import { palette, radius, space } from "@/theme/tokens";

export default function NearbyScreen() {
  useKeepAwake();
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const session = useSession();
  const [asking, setAsking] = useState(false);
  const [help, setHelp] = useState(false);
  const [notice, setNotice] = useState<EndReason | null>(null);
  const open = !!session;

  // Why the last table closed, whether it happened here or during the game.
  useFocusEffect(
    useCallback(() => {
      if (open) setNotice(null);
      else {
        const why = takeEnded();
        if (why) setNotice(why);
      }
    }, [open]),
  );

  const back = useCallback(() => {
    if (open) setAsking(true);
    else if (router.canGoBack()) router.back();
    else router.replace("/offline" as never);
  }, [open, router]);
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        back();
        return true;
      });
      return () => sub.remove();
    }, [back]),
  );

  const notices: Record<EndReason, string> = {
    closed: t("The host closed the table.", "হোস্ট টেবিল বন্ধ করেছে।"),
    lost: t("Couldn't reach the host's phone. Check that you are on the same Wi-Fi or hotspot.", "হোস্টের ফোন পাওয়া গেল না। একই ওয়াইফাই বা হটস্পটে আছো কি না দেখো।"),
    version: t("The host has a different app version. Update both phones to the same one.", "হোস্টের অ্যাপের ভার্সন আলাদা। দুই ফোনে একই ভার্সন নাও।"),
    playing: t("That table is in the middle of a game. Join when it ends.", "ওই টেবিলে খেলা চলছে। শেষ হলে যোগ দাও।"),
    full: t("That table is full.", "ওই টেবিলে আর জায়গা নেই।"),
    removed: t("The host removed you from the table.", "হোস্ট তোমাকে টেবিল থেকে সরিয়েছে।"),
  };

  return (
    <RoyalBackground>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: insets.top + space.md, paddingBottom: insets.bottom + space.xxl, paddingHorizontal: space.lg, gap: space.lg }}
      >
        <ScreenHeader
          eyebrow={t("No internet needed", "ইন্টারনেট লাগবে না")}
          title={session?.hostName ? t(`${session.hostName}'s table`, `${session.hostName}-এর টেবিল`) : t("Friends nearby", "পাশের বন্ধুরা")}
          onBack={back}
          right={<IconButton icon="help" label={t("How to play nearby", "পাশাপাশি খেলার নিয়ম")} onPress={() => setHelp(true)} />}
        />
        {!nearbyNative ? (
          <GlassPanel radius={radius.xl} style={styles.panel}>
            <RText color={palette.textSoft}>
              {t("This app version can't connect to phones nearby. Please install the newest version.", "এই ভার্সনে পাশের ফোনে যুক্ত হওয়া যায় না। নতুন ভার্সন ইনস্টল করো।")}
            </RText>
          </GlassPanel>
        ) : session ? (
          <Waiting session={session} onLeave={() => setAsking(true)} />
        ) : (
          <Finder notice={notice ? notices[notice] : null} onAct={() => setNotice(null)} onHelp={() => setHelp(true)} />
        )}
      </ScrollView>

      <NearbyHelp visible={help} onClose={() => setHelp(false)} />

      <Dialog
        visible={asking && open}
        onClose={() => setAsking(false)}
        tone="ruby"
        icon="exit-outline"
        title={session?.role === "host" ? t("Close the table?", "টেবিল বন্ধ করবে?") : t("Leave the table?", "টেবিল ছেড়ে যাবে?")}
        message={
          session?.role === "host"
            ? session.playing
              ? t("Everyone will be disconnected. The game stays saved on this phone, so you can continue it later.", "সবাই বিচ্ছিন্ন হয়ে যাবে। খেলাটা এই ফোনে রাখা থাকবে, পরে চালিয়ে যেতে পারবে।")
              : t("Everyone here will be disconnected.", "এখানে থাকা সবাই বিচ্ছিন্ন হয়ে যাবে।")
            : t("You can join again while the table is open.", "টেবিল খোলা থাকলে আবার যোগ দিতে পারবে।")
        }
        footer={
          <>
            <RoyalButton label={t("Stay", "থাকছি")} variant="ghost" onPress={() => setAsking(false)} style={{ flex: 1 }} />
            <RoyalButton
              label={session?.role === "host" ? t("Close", "বন্ধ করো") : t("Leave", "ছেড়ে যাও")}
              variant="ruby"
              onPress={() => {
                setAsking(false);
                leaveSession().catch(() => {});
              }}
              style={{ flex: 1 }}
            />
          </>
        }
      />
    </RoyalBackground>
  );
}

/** Not at a table yet: open one, or look for a friend's. */
function Finder({ notice, onAct, onHelp }: { notice: string | null; onAct: () => void; onHelp: () => void }) {
  const t = useT();
  const { user } = useUser();
  const [name, setName] = usePref(offlineNamePref);
  const [busy, setBusy] = useState<"host" | "search" | "reopen" | "rejoin" | null>(null);
  const [saved, setSaved] = useState<Awaited<ReturnType<typeof savedNearby>>>(null);
  const [last, setLast] = useState<LastTable | null>(null);
  const [found, setFound] = useState<TableAd<TableInfo>[] | null>(null);
  const [typed, setTyped] = useState("");
  const [typing, setTyping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(true);
  const me = name.trim() || user?.firstName || user?.username || t("Player", "খেলোয়াড়");

  useEffect(() => {
    const look = () =>
      nearbyNative
        ?.getAddresses()
        .then((a) => setConnected(localAddresses(a).length > 0))
        .catch(() => {});
    look();
    // Wi-Fi or the hotspot is switched on from the phone's settings.
    const sub = AppState.addEventListener("change", (s) => s === "active" && look());
    return () => sub.remove();
  }, []);

  useEffect(() => {
    let on = true;
    Promise.all([savedNearby(), lastTable()]).then(([s, l]) => {
      if (!on) return;
      setSaved(s);
      setLast(l);
    });
    return () => {
      on = false;
    };
  }, []);

  const cantOpen = () => setError(t("Couldn't open a table. Close the app fully and try again.", "টেবিল খোলা গেল না। অ্যাপ পুরো বন্ধ করে আবার চেষ্টা করো।"));

  const reopen = async () => {
    if (!nearbyNative || busy) return;
    onAct();
    setError(null);
    setBusy("reopen");
    try {
      if (await reopenTable(nearbyNative)) return;
      setSaved(null);
    } catch {
      cantOpen();
    }
    setBusy(null);
  };

  const rejoin = async () => {
    if (!nearbyNative || busy || !last) return;
    onAct();
    setError(null);
    setBusy("rejoin");
    const ok = await rejoinLast(nearbyNative, me).catch(() => false);
    if (ok) return;
    setBusy(null);
    setError(
      t(
        `${last.hostName}'s table isn't here. Get on the same Wi-Fi or hotspot, and ask ${last.hostName} to continue the game.`,
        `${last.hostName}-এর টেবিল পাওয়া গেল না। একই ওয়াইফাই বা হটস্পটে আসো, আর ${last.hostName}-কে খেলাটা চালিয়ে যেতে বলো।`,
      ),
    );
  };

  const host = async () => {
    if (!nearbyNative || busy) return;
    onAct();
    setError(null);
    setBusy("host");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    try {
      await openTable(nearbyNative, me, DEFAULT_SETTINGS);
    } catch {
      cantOpen();
      setBusy(null);
    }
  };

  const search = async () => {
    if (!nearbyNative || busy) return;
    onAct();
    setError(null);
    setBusy("search");
    try {
      setFound(await findTables(nearbyNative));
    } catch {
      setFound([]);
    } finally {
      setBusy(null);
    }
  };

  const join = (address: string) => {
    if (!nearbyNative) return;
    onAct();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    joinTable(nearbyNative, address.trim(), me).catch(() => {});
  };

  return (
    <>
      {(notice || error) && (
        <GlassPanel radius={radius.lg} borderColor={palette.rubySoft} style={styles.notice}>
          <Ionicons name="information-circle-outline" size={18} color={palette.rubySoft} />
          <RText variant="bodySmall" style={{ flex: 1 }}>{error ?? notice}</RText>
        </GlassPanel>
      )}

      {last && (
        <Rise>
          <GlassPanel radius={radius.xl} borderColor={palette.gold500} style={styles.panel}>
            <Caps color={palette.gold300}>{t("You were in a game", "তুমি একটা খেলায় ছিলে")}</Caps>
            <RText variant="bodySmall" color={palette.textSoft}>
              {t(`Your seat at ${last.hostName}'s table is kept.`, `${last.hostName}-এর টেবিলে তোমার জায়গা রাখা আছে।`)}
            </RText>
            <RoyalButton label={t("Get back in", "খেলায় ফেরো")} onPress={rejoin} loading={busy === "rejoin"} />
          </GlassPanel>
        </Rise>
      )}

      {saved && (
        <Rise>
          <GlassPanel radius={radius.xl} borderColor={palette.gold500} style={styles.panel}>
            <Caps color={palette.gold300}>{t("Unfinished game", "অসমাপ্ত খেলা")}</Caps>
            <RText variant="bodySmall" color={palette.textSoft}>
              {saved.friends.length
                ? t(`Round ${saved.round} of ${saved.rounds}, with ${saved.friends.join(", ")}`, `রাউন্ড ${saved.round} / ${saved.rounds}, সাথে ${saved.friends.join(", ")}`)
                : t(`Round ${saved.round} of ${saved.rounds}`, `রাউন্ড ${saved.round} / ${saved.rounds}`)}
            </RText>
            <RoyalButton label={t("Open it again", "আবার খোলো")} onPress={reopen} loading={busy === "reopen"} />
            <RText variant="bodySmall" color={palette.textMuted} align="center">
              {t("Starting another game at a new table replaces this one.", "নতুন টেবিলে আরেকটা খেলা শুরু করলে এটা মুছে যাবে।")}
            </RText>
          </GlassPanel>
        </Rise>
      )}

      <Rise>
        <GlassPanel radius={radius.xl} style={styles.panel}>
          <Caps color={palette.gold300}>{t("1. Get on the same network", "১. একই নেটওয়ার্কে আসো")}</Caps>
          <RText variant="bodySmall" color={palette.textSoft}>
            {t(
              "Everyone joins the same Wi-Fi, or one of you turns on their hotspot and the others connect to it. It works without internet, and the game uses no data.",
              "সবাই একই ওয়াইফাইতে যুক্ত হও, অথবা একজন হটস্পট চালু করো আর বাকিরা তাতে যুক্ত হও। ইন্টারনেট ছাড়াই চলে, খেলায় কোনো ডেটা লাগে না।",
            )}
          </RText>
          {!connected && (
            <View style={styles.row}>
              <Ionicons name="wifi-outline" size={16} color={palette.rubySoft} />
              <RText variant="bodySmall" color={palette.rubySoft} style={{ flex: 1 }}>
                {t("This phone isn't on a Wi-Fi or hotspot yet.", "এই ফোন এখনো কোনো ওয়াইফাই বা হটস্পটে নেই।")}
              </RText>
            </View>
          )}
          <Field
            label={t("Your name", "তোমার নাম")}
            icon="person-outline"
            value={name}
            onChangeText={setName}
            placeholder={user?.firstName ?? t("Player", "খেলোয়াড়")}
            maxLength={20}
            autoCorrect={false}
          />
        </GlassPanel>
      </Rise>

      <Rise index={1}>
        <GlassPanel radius={radius.xl} style={styles.panel}>
          <Caps color={palette.gold300}>{t("2. One opens, the others join", "২. একজন খোলো, বাকিরা যোগ দাও")}</Caps>
          <RoyalButton label={t("Open a table", "টেবিল খোলো")} onPress={host} loading={busy === "host"} />
          <RoyalButton
            label={t("Find a friend's table", "বন্ধুর টেবিল খোঁজো")}
            variant="glass"
            onPress={search}
            loading={busy === "search"}
            icon={<Ionicons name="search" size={16} color={palette.gold200} />}
          />
          {found?.map((a) => {
            const other = a.version !== NEARBY_VERSION;
            const full = !a.info.playing && a.info.players >= MAX_PLAYERS;
            return (
              <View key={a.address} style={styles.row}>
                <Avatar name={a.info.name} size={40} />
                <View style={{ flex: 1 }}>
                  <RText variant="label">{t(`${a.info.name}'s table`, `${a.info.name}-এর টেবিল`)}</RText>
                  <RText variant="bodySmall" color={palette.textMuted}>
                    {other
                      ? t("Different app version", "অ্যাপের ভার্সন আলাদা")
                      : a.info.playing
                        ? t("Playing now", "খেলা চলছে")
                        : t(`${a.info.players} here`, `${a.info.players} জন আছে`)}
                  </RText>
                </View>
                {/* Someone who dropped out of a running game can still get back in. */}
                <RoyalButton label={a.info.playing ? t("Rejoin", "আবার ঢোকো") : t("Join", "যোগ দাও")} height={42} disabled={other || full} onPress={() => join(a.address)} />
              </View>
            );
          })}
          {found?.length === 0 && (
            <>
              <RText variant="bodySmall" color={palette.textMuted}>
                {t(
                  "No table found. Check that your friend has opened one and that you are on the same network.",
                  "কোনো টেবিল পাওয়া যায়নি। বন্ধু টেবিল খুলেছে কি না আর তোমরা একই নেটওয়ার্কে আছো কি না দেখো।",
                )}
              </RText>
              <RoyalButton label={t("What can I try?", "কী করতে পারি?")} variant="glass" height={42} onPress={onHelp} />
            </>
          )}
          {typing ? (
            <>
              <Field
                label={t("The number on the host's screen", "হোস্টের স্ক্রিনের নম্বর")}
                icon="keypad-outline"
                value={typed}
                onChangeText={setTyped}
                placeholder="192.168.0.12"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="numbers-and-punctuation"
              />
              <RoyalButton label={t("Join", "যোগ দাও")} variant="ghost" disabled={!/^\d{1,3}(\.\d{1,3}){3}$/.test(typed.trim())} onPress={() => join(typed)} />
            </>
          ) : (
            found && <RoyalButton label={t("Type the number instead", "নম্বর লিখে যোগ দাও")} variant="ghost" height={42} onPress={() => setTyping(true)} />
          )}
        </GlassPanel>
      </Rise>
    </>
  );
}

/** At a table, between games. */
function Waiting({ session, onLeave }: { session: SessionState; onLeave: () => void }) {
  const t = useT();
  const router = useRouter();
  const [address, setAddress] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { settings: s, members } = session;
  const host = session.role === "host";
  const here = members.filter((m) => m.online).length;

  useEffect(() => {
    if (!host) return;
    const look = () =>
      nearbyNative
        ?.getAddresses()
        .then((a) => setAddress(localAddresses(a).map((x) => x.address).join("  ·  ")))
        .catch(() => {});
    look();
    const sub = AppState.addEventListener("change", (x) => x === "active" && look());
    return () => sub.remove();
  }, [host]);

  if (session.status === "connecting") {
    return (
      <GlassPanel radius={radius.xl} style={styles.panel}>
        <RText align="center">{t("Joining the table…", "টেবিলে যোগ দিচ্ছি…")}</RText>
        <RoyalButton label={t("Cancel", "বাতিল")} variant="ghost" onPress={() => leaveSession().catch(() => {})} />
      </GlassPanel>
    );
  }

  const start = () => {
    setError(null);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    try {
      router.push(`/offline/game/${startNearby()}` as never);
    } catch (e) {
      setError(say(e instanceof Error ? e.message : String(e)));
    }
  };
  const maxBots = Math.max(0, Math.min(5, MAX_PLAYERS - members.length));
  const bots = Math.min(s.bots, maxBots);

  return (
    <>
      <Rise>
        <GlassPanel radius={radius.xl} style={styles.panel}>
          <View style={styles.row}>
            <Caps color={palette.gold300} style={{ flex: 1 }}>{t("At the table", "টেবিলে আছে")}</Caps>
            <RText variant="number" color={palette.gold200}>{`${here}/${MAX_PLAYERS}`}</RText>
          </View>
          {members.map((m) => (
            <View key={m.id} style={styles.row}>
              <Avatar name={m.name} size={40} status={m.online ? undefined : "away"} />
              <View style={{ flex: 1 }}>
                <RText variant="label">{m.id === session.me ? t(`${m.name} (you)`, `${m.name} (তুমি)`) : m.name}</RText>
                {(m.id === session.hostId || !m.online) && (
                  <RText variant="bodySmall" color={palette.textMuted}>
                    {!m.online ? t("Reconnecting…", "আবার যুক্ত হচ্ছে…") : t("Host", "হোস্ট")}
                  </RText>
                )}
              </View>
              {host && m.id !== session.me && (
                <IconButton icon="close" size={34} label={t(`Remove ${m.name}`, `${m.name}-কে সরাও`)} onPress={() => removeMember(m.id)} />
              )}
            </View>
          ))}
          {host && !!address && (
            <RText variant="bodySmall" color={palette.textMuted}>
              {t(`If a friend can't find this table, they can type: ${address}`, `বন্ধু টেবিল খুঁজে না পেলে এই নম্বর লিখতে বলো: ${address}`)}
            </RText>
          )}
          {host && !address && (
            <RText variant="bodySmall" color={palette.rubySoft}>
              {t("This phone isn't on a Wi-Fi or hotspot, so friends can't join yet.", "এই ফোন কোনো ওয়াইফাই বা হটস্পটে নেই, তাই বন্ধুরা এখনো যোগ দিতে পারবে না।")}
            </RText>
          )}
        </GlassPanel>
      </Rise>

      <Rise index={1}>
        <GlassPanel radius={radius.xl} style={styles.panel}>
          <Caps color={palette.gold300}>{session.playing ? t("Unfinished game", "অসমাপ্ত খেলা") : t("Game", "খেলা")}</Caps>
          {host && session.playing ? (
            <>
              <RText variant="bodySmall" color={palette.textSoft}>
                {here < members.length
                  ? t("Wait for your friends to get back in, or continue and let bots cover for them until they do.", "বন্ধুরা ফেরা পর্যন্ত অপেক্ষা করো, অথবা চালিয়ে যাও, ওরা না ফেরা পর্যন্ত বট খেলবে।")
                  : t("Everyone is back. The game continues where it stopped.", "সবাই ফিরে এসেছে। খেলা যেখানে থেমেছিল সেখান থেকেই চলবে।")}
              </RText>
              <RoyalButton label={t("Continue the game", "খেলা চালিয়ে যাও")} onPress={() => router.push(`/offline/game/${session.gameId}` as never)} />
              <RoyalButton
                label={t("End it and save the scores", "শেষ করো ও স্কোর রাখো")}
                variant="ghost"
                height={44}
                onPress={() => {
                  const id = session.gameId;
                  endNearby();
                  router.push(`/offline/results/${id}` as never);
                }}
              />
            </>
          ) : host ? (
            <>
              <View style={styles.row}>
                <View style={{ flex: 1, gap: 7 }}>
                  <Caps>{t("Cards each", "জনপ্রতি কার্ড")}</Caps>
                  <Stepper value={s.cardsPerPlayer} onChange={(v) => changeSettings({ cardsPerPlayer: v })} min={10} max={15} />
                </View>
                <View style={{ flex: 1, gap: 7 }}>
                  <Caps>{t("Rounds", "রাউন্ড")}</Caps>
                  <Stepper value={s.totalRounds} onChange={(v) => changeSettings({ totalRounds: v })} min={1} max={20} />
                </View>
              </View>
              <View style={{ gap: 7 }}>
                <Caps>{t("Add bots", "বট যোগ করো")}</Caps>
                <Stepper value={bots} onChange={(v) => changeSettings({ bots: v })} min={0} max={maxBots} />
              </View>
              {bots > 0 && <BotLevelPicker value={s.botLevel} onChange={(v) => changeSettings({ botLevel: v })} />}
              <View style={styles.row}>
                <RText variant="label" style={{ flex: 1 }}>{t("Roast mode 🩴", "রোস্ট মোড 🩴")}</RText>
                <Toggle value={s.roastMode} onChange={(v) => changeSettings({ roastMode: v })} />
              </View>
              <View style={styles.row}>
                <RText variant="label" style={{ flex: 1 }}>{t("Challenges ⚔️", "চ্যালেঞ্জ ⚔️")}</RText>
                <Toggle value={s.challengeMode} onChange={(v) => changeSettings({ challengeMode: v })} />
              </View>
              {error && <RText variant="bodySmall" color={palette.rubySoft}>{error}</RText>}
              <RoyalButton label={t("Start the game", "খেলা শুরু করো")} disabled={here + bots < 2} onPress={start} />
              <RText variant="bodySmall" color={palette.textMuted} align="center">
                {here + bots < 2
                  ? t("Wait for a friend, or add a bot.", "বন্ধুর জন্য অপেক্ষা করো, অথবা বট যোগ করো।")
                  : t("The game runs on this phone, so keep the app open.", "খেলাটা এই ফোনে চলবে, তাই অ্যাপ খোলা রাখো।")}
              </RText>
            </>
          ) : (
            <>
              <RText variant="bodySmall" color={palette.textSoft}>
                {t(`${s.cardsPerPlayer} cards each, ${s.totalRounds} rounds, ${s.bots} bots`, `জনপ্রতি ${s.cardsPerPlayer} কার্ড, ${s.totalRounds} রাউন্ড, ${s.bots} বট`)}
              </RText>
              <RText variant="label" color={palette.gold200}>
                {session.status === "reconnecting"
                  ? t("Lost the host's phone. Reconnecting…", "হোস্টের ফোনের সংযোগ কেটে গেছে। আবার যুক্ত হচ্ছে…")
                  : t(`Waiting for ${session.hostName} to start…`, `${session.hostName} শুরু করার অপেক্ষায়…`)}
              </RText>
            </>
          )}
          <RoyalButton label={host ? t("Close the table", "টেবিল বন্ধ করো") : t("Leave the table", "টেবিল ছেড়ে যাও")} variant="ghost" height={44} onPress={onLeave} />
        </GlassPanel>
      </Rise>
    </>
  );
}

const styles = StyleSheet.create({
  panel: { padding: space.lg, gap: space.lg },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  notice: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md },
});
