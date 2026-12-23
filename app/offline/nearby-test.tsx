// A test, not a game: proves that two phones can find each other and talk with
// no internet. Shown only in preview builds (EXPO_PUBLIC_NEARBY_TEST).
import React, { useEffect, useRef, useState } from "react";
import { AppState, Platform, ScrollView, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useKeepAwake } from "expo-keep-awake";
import * as Device from "expo-device";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Caps, Field, GlassPanel, RoyalBackground, RoyalButton, RText, ScreenHeader } from "@/components/royal";
import { useT } from "@/lib/i18n";
import { findHosts, localAddresses, NearbyGuest, NearbyHost, TEST_PORT, type GuestStatus, type Peer } from "@/lib/nearby/link";
import { nearbyNative } from "@/lib/nearby/native";
import { palette, radius, space } from "@/theme/tokens";

/** Echoes to collect: about 40 seconds at four a second. */
const GOAL = 160;
/** Every few messages is as big as a full game update. */
const BIG = "x".repeat(8000);

interface Stats {
  sent: number;
  back: number;
  last: number;
  worst: number;
  total: number;
  drops: number;
}
const ZERO: Stats = { sent: 0, back: 0, last: 0, worst: 0, total: 0, drops: 0 };

export default function NearbyTestScreen() {
  const t = useT();
  useKeepAwake();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const phone = Device.modelName ?? Platform.OS;
  const [mode, setMode] = useState<"idle" | "host" | "guest">("idle");
  const [mine, setMine] = useState<string[]>([]);
  const [peers, setPeers] = useState<Peer[]>([]);
  const [echoed, setEchoed] = useState(0);
  const [searching, setSearching] = useState(false);
  const [found, setFound] = useState<string[] | null>(null);
  const [typed, setTyped] = useState("");
  const [status, setStatus] = useState<GuestStatus>("connecting");
  const [hostName, setHostName] = useState("");
  const [stats, setStats] = useState<Stats>(ZERO);
  const [error, setError] = useState<string | null>(null);
  const link = useRef<NearbyHost | NearbyGuest | null>(null);
  const key = useRef(Math.random().toString(36).slice(2));

  const readMine = () => {
    nearbyNative
      ?.getAddresses()
      .then((a) => setMine(localAddresses(a).map((x) => x.address)))
      .catch(() => {});
  };
  useEffect(() => {
    readMine();
    // The hotspot or Wi-Fi is usually switched on from the phone's settings.
    const sub = AppState.addEventListener("change", (s) => s === "active" && readMine());
    return () => {
      sub.remove();
      link.current?.stop().catch(() => {});
    };
  }, []);

  const host = async () => {
    if (!nearbyNative) return;
    setError(null);
    setPeers([]);
    setEchoed(0);
    const h = new NearbyHost(nearbyNative, phone, {
      onPeers: setPeers,
      onMessage: (from, d) => {
        h.send(from, d); // echo it back
        setEchoed((n) => n + 1);
      },
    });
    try {
      await h.start(TEST_PORT);
      link.current = h;
      setMode("host");
      readMine();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const search = async () => {
    if (!nearbyNative) return;
    setError(null);
    setFound(null);
    setSearching(true);
    try {
      setFound(await findHosts(nearbyNative, TEST_PORT));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSearching(false);
    }
  };

  const join = (address: string) => {
    if (!nearbyNative) return;
    setStats(ZERO);
    setStatus("connecting");
    const g = new NearbyGuest(
      nearbyNative,
      address.trim(),
      { key: key.current, name: phone },
      {
        onStatus: (s, name) => {
          setStatus(s);
          if (name) setHostName(name);
          if (s === "reconnecting") setStats((x) => ({ ...x, drops: x.drops + 1 }));
        },
        onMessage: (d: { at: number }) => {
          const ms = Date.now() - d.at;
          setStats((x) => ({ ...x, back: x.back + 1, last: ms, worst: Math.max(x.worst, ms), total: x.total + ms }));
        },
      },
      TEST_PORT,
    );
    link.current = g;
    g.start();
    setMode("guest");
  };

  // Guest: keep sending small and large messages, and time each echo.
  useEffect(() => {
    if (mode !== "guest") return;
    let n = 0;
    const timer = setInterval(() => {
      const g = link.current;
      if (!(g instanceof NearbyGuest) || n >= GOAL) return;
      if (g.send({ at: Date.now(), pad: n % 5 === 0 ? BIG : "" })) {
        n += 1;
        setStats((x) => ({ ...x, sent: x.sent + 1 }));
      }
    }, 250);
    return () => clearInterval(timer);
  }, [mode]);

  const leave = async () => {
    const l = link.current;
    link.current = null;
    setMode("idle");
    await l?.stop().catch(() => {});
  };

  const average = stats.back ? Math.round(stats.total / stats.back) : 0;
  const finished = stats.sent >= GOAL;
  const passed = finished && stats.back >= stats.sent - 2 && average < 200;
  const statusText: Record<GuestStatus, string> = {
    connecting: t("Connecting…", "সংযোগ হচ্ছে…"),
    online: t(`Connected to ${hostName}`, `${hostName}-এর সাথে যুক্ত`),
    reconnecting: t("Lost the connection, trying again…", "সংযোগ কেটে গেছে, আবার চেষ্টা হচ্ছে…"),
    closed: t("The other phone closed the test.", "অন্য ফোনটা টেস্ট বন্ধ করেছে।"),
    lost: t("Couldn't reach the other phone.", "অন্য ফোনটা পাওয়া গেল না।"),
    version: t("The other phone has a different app version.", "অন্য ফোনে অ্যাপের আলাদা ভার্সন।"),
  };

  return (
    <RoyalBackground>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: insets.top + space.md, paddingBottom: insets.bottom + space.xxl, paddingHorizontal: space.lg, gap: space.lg }}
      >
        <ScreenHeader eyebrow={t("Test", "টেস্ট")} title={t("Nearby connection", "কাছের ফোনের সংযোগ")} onBack={() => router.back()} />

        <GlassPanel radius={radius.xl} style={styles.panel}>
          <Caps color={palette.gold300}>{t("This phone", "এই ফোন")}</Caps>
          <RText variant="label">{`${phone} · ${Platform.OS} ${Platform.Version}`}</RText>
          <RText variant="bodySmall" color={palette.textMuted}>
            {mine.length ? t(`Address: ${mine.join(", ")}`, `ঠিকানা: ${mine.join(", ")}`) : t("No Wi-Fi or hotspot yet.", "এখনো ওয়াইফাই বা হটস্পট নেই।")}
          </RText>
        </GlassPanel>

        {!nearbyNative && <RText color={palette.rubySoft}>{t("This app version can't connect nearby. Install the newest build.", "এই ভার্সনে কাছের ফোনে যুক্ত হওয়া যায় না। নতুন বিল্ড ইনস্টল করো।")}</RText>}
        {error && <RText color={palette.rubySoft}>{error}</RText>}

        {mode === "idle" && nearbyNative && (
          <GlassPanel radius={radius.xl} style={styles.panel}>
            <RText variant="bodySmall" color={palette.textSoft}>
              {t(
                "Put both phones on the same Wi-Fi, or turn on one phone's hotspot and connect the other to it. Then tap Host on one and Search on the other.",
                "দুই ফোন একই ওয়াইফাইতে রাখো, অথবা এক ফোনের হটস্পট চালু করে অন্যটা যুক্ত করো। তারপর একটায় হোস্ট, অন্যটায় খোঁজো চাপো।",
              )}
            </RText>
            <RoyalButton label={t("Host", "হোস্ট")} onPress={host} icon={<Ionicons name="radio-outline" size={16} color={palette.night} />} />
            <RoyalButton label={t("Search", "খোঁজো")} variant="glass" onPress={search} loading={searching} icon={<Ionicons name="search" size={16} color={palette.gold200} />} />
            {found?.map((a) => <RoyalButton key={a} label={t(`Join ${a}`, `${a}-এ যুক্ত হও`)} variant="ghost" onPress={() => join(a)} />)}
            {found?.length === 0 && (
              <RText variant="bodySmall" color={palette.textMuted}>
                {t(
                  "Nothing found. On iPhone, allow Local Network when asked, then search again. You can also type the host's address below.",
                  "কিছু পাওয়া যায়নি। আইফোনে লোকাল নেটওয়ার্কের অনুমতি দিয়ে আবার খোঁজো। নিচে হোস্টের ঠিকানাও লিখতে পারো।",
                )}
              </RText>
            )}
            <Field label={t("Host's address", "হোস্টের ঠিকানা")} icon="keypad-outline" value={typed} onChangeText={setTyped} placeholder="192.168.0.12" autoCapitalize="none" autoCorrect={false} />
            <RoyalButton label={t("Join by address", "ঠিকানা দিয়ে যুক্ত হও")} variant="ghost" disabled={!/^\d+(\.\d+){3}$/.test(typed.trim())} onPress={() => join(typed)} />
          </GlassPanel>
        )}

        {mode === "host" && (
          <GlassPanel radius={radius.xl} style={styles.panel}>
            <Caps color={palette.gold300}>{t("Hosting", "হোস্ট চলছে")}</Caps>
            {peers.length === 0 && <RText variant="bodySmall" color={palette.textMuted}>{t("Waiting for the other phone…", "অন্য ফোনের অপেক্ষায়…")}</RText>}
            {peers.map((p) => (
              <RText key={p.key} variant="label">{`${p.online ? "🟢" : "🔴"} ${p.name}`}</RText>
            ))}
            <Line label={t("Messages answered", "উত্তর দেওয়া বার্তা")} value={echoed} />
            <RoyalButton label={t("Stop", "বন্ধ করো")} variant="ghost" onPress={leave} />
          </GlassPanel>
        )}

        {mode === "guest" && (
          <GlassPanel radius={radius.xl} borderColor={finished ? palette.gold500 : undefined} style={styles.panel}>
            <Caps color={palette.gold300}>{finished ? (passed ? t("Passed ✅", "সফল ✅") : t("Not good enough ⚠️", "যথেষ্ট ভালো নয় ⚠️")) : t("Testing", "টেস্ট চলছে")}</Caps>
            <RText variant="label">{statusText[status]}</RText>
            <Line label={t("Sent", "পাঠানো")} value={`${stats.sent} / ${GOAL}`} />
            <Line label={t("Came back", "ফিরে এসেছে")} value={stats.back} />
            <Line label={t("Average time", "গড় সময়")} value={`${average} ms`} />
            <Line label={t("Slowest", "সবচেয়ে ধীর")} value={`${stats.worst} ms`} />
            <Line label={t("Times disconnected", "কতবার কেটেছে")} value={stats.drops} />
            <RoyalButton label={t("Stop", "বন্ধ করো")} variant="ghost" onPress={leave} />
          </GlassPanel>
        )}
      </ScrollView>
    </RoyalBackground>
  );
}

function Line({ label, value }: { label: string; value: string | number }) {
  return (
    <View style={styles.line}>
      <RText variant="bodySmall" color={palette.textMuted} style={{ flex: 1 }}>{label}</RText>
      <RText variant="number" color={palette.gold200}>{value}</RText>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { padding: space.lg, gap: space.md },
  line: { flexDirection: "row", alignItems: "center" },
});
