import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useUser } from "@clerk/expo";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import Animated, { LinearTransition, ZoomIn } from "react-native-reanimated";
import { useAuthContext } from "@/context/AuthContext";
import { useGameSocket } from "@/hooks/useGameSocket";
import { useRoomVoice } from "@/hooks/useRoomVoice";
import { useVoiceSettings } from "@/lib/voiceHelper";
import { soundEffectsPref, usePref } from "@/lib/prefs";
import { playSound, preloadSounds } from "@/lib/sound";
import { apiFetch, ApiError } from "@/lib/api";
import { setSpectatorsAllowed } from "@/lib/watch";
import { navigateToGameWhenReady } from "@/lib/navigation";
import type { Room, RoomPlayer } from "@/types/game";
import {
  Avatar,
  Caps,
  GlassPanel,
  GoldText,
  IconButton,
  JaliPattern,
  Medallion,
  Rise,
  RoyalBackground,
  RoyalButton,
  RText,
  ScreenHeader,
  Toggle,
} from "@/components/royal";
import { colors, gradients, palette, radius, shadow, space } from "@/theme/tokens";
import { tNow, useT } from "@/lib/i18n";
import { getSocket } from "@/lib/socket";
import { InviteSheet } from "@/components/InviteSheet";
import { registerForPush } from "@/lib/push";
import { isBotUser, SafetySheet, type SafetyTarget } from "@/components/SafetySheet";

function sortPlayers(list: RoomPlayer[]) {
  return [...list].sort((a, b) => a.seat_order - b.seat_order);
}


export default function RoomScreen() {
  const t = useT();
  const { id, invite: openInvite } = useLocalSearchParams<{ id: string; invite?: string }>();
  // "X can't make it": shown for a few seconds when an invited player says no.
  const [declinedNote, setDeclinedNote] = useState<string | null>(null);
  useEffect(() => {
    const s = getSocket();
    const onInvites = (p: { declined?: { username: string } }) => {
      if (p?.declined) setDeclinedNote(p.declined.username);
    };
    s.on("invites", onInvites);
    return () => {
      s.off("invites", onInvites);
    };
  }, []);
  useEffect(() => {
    if (!declinedNote) return;
    const timer = setTimeout(() => setDeclinedNote(null), 5000);
    return () => clearTimeout(timer);
  }, [declinedNote]);
  const router = useRouter();
  const { user } = useUser();
  const { isSocketReady } = useAuthContext();
  const insets = useSafeAreaInsets();
  const { isMuted: voiceMuted, setMuted: setVoiceMuted } = useVoiceSettings();
  const [soundFx, setSoundFx] = usePref(soundEffectsPref);
  // The table's mute button silences both the sound effects and the announcer.
  const isMuted = voiceMuted && !soundFx;
  const toggleMute = () => {
    setVoiceMuted(!isMuted);
    setSoundFx(isMuted);
  };

  const [room, setRoom] = useState<Room | null>(null);
  const [players, setPlayers] = useState<RoomPlayer[]>([]);
  const [safety, setSafety] = useState<SafetyTarget | null>(null);

  // A bell chime when someone new sits down (not for the first load).
  const seenRef = React.useRef<Set<string> | null>(null);
  useEffect(() => {
    preloadSounds(["chime", "shuffle"]);
    // Sitting down at a table is when "Your turn" notifications start to matter.
    registerForPush();
  }, []);
  useEffect(() => {
    if (players.length === 0) return;
    const ids = new Set(players.map((p) => p.clerk_user_id));
    if (seenRef.current && players.some((p) => !seenRef.current!.has(p.clerk_user_id))) playSound("chime");
    seenRef.current = ids;
  }, [players]);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);

  const fetchRoom = useCallback(async () => {
    if (!id) return;
    try {
      const data = await apiFetch<{
        room: Room;
        players: RoomPlayer[];
        game_state: unknown | null;
      }>(`/rooms/${id}`);

      setRoom(data.room);
      setPlayers(sortPlayers(data.players));

      if (data.room.status === "playing" && data.game_state) {
        router.replace(`/(home)/game/${id}`);
      }
    } catch (e) {
      console.error("fetchRoom error:", e);
    } finally {
      setLoading(false);
    }
  }, [id, router]);

  useEffect(() => {
    fetchRoom();
  }, [fetchRoom]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextAppState) => {
      if (nextAppState === "active") {
        console.log("[RoomScreen] App resumed to foreground, fetching room state...");
        fetchRoom();
      }
    });
    return () => subscription.remove();
  }, [fetchRoom]);

  useGameSocket("room", id, {
    onRoomUpdate: (payload) => {
      const { room_id: from, ...updated } = payload as Room & { room_id?: string };
      if (from && from !== id) return; // another table
      if ((updated.status as string) === "deleted") {
        Alert.alert(
          tNow("Table closed", "টেবিল বন্ধ"),
          tNow("This table was closed because the game didn't start within 10 minutes.", "১০ মিনিটের মধ্যে খেলা শুরু হয়নি, তাই টেবিলটা বন্ধ হয়ে গেছে।"),
        );
        router.replace("/(home)/lobby");
        return;
      }
      setRoom((prev) => (prev ? { ...prev, ...updated } : (updated as Room)));
      if (updated.status === "playing") {
        navigateToGameWhenReady(id!, router);
      }
    },
    onRoomPlayers: (payload) => {
      const list = payload as RoomPlayer[];
      if (list[0]?.room_id && list[0].room_id !== id) return; // another table
      setPlayers(sortPlayers(list));
    },
  });

  useRoomVoice(room, players, user?.id ?? "");

  const isCreator = room?.creator_id === user?.id;
  const canStart = players.length >= 2 && players.length <= 10;

  const setRoastMode = async (enabled: boolean) => {
    setRoom((prev) => (prev ? { ...prev, roast_mode: enabled } : prev));
    try {
      await apiFetch(`/rooms/${id}/roast`, { method: "POST", body: JSON.stringify({ enabled }) });
    } catch (e) {
      setRoom((prev) => (prev ? { ...prev, roast_mode: !enabled } : prev));
      Alert.alert(t("Error", "সমস্যা"), e instanceof ApiError ? e.message : t("Could not change roast mode", "রোস্ট মোড বদলানো গেল না"));
    }
  };

  const setChallengeMode = async (enabled: boolean) => {
    setRoom((prev) => (prev ? { ...prev, challenge_mode: enabled } : prev));
    try {
      await apiFetch(`/rooms/${id}/challenge`, { method: "POST", body: JSON.stringify({ enabled }) });
    } catch (e) {
      setRoom((prev) => (prev ? { ...prev, challenge_mode: !enabled } : prev));
      Alert.alert(t("Error", "সমস্যা"), e instanceof ApiError ? e.message : t("Could not change challenge mode", "চ্যালেঞ্জ মোড বদলানো গেল না"));
    }
  };

  const setWatching = async (allowed: boolean) => {
    setRoom((prev) => (prev ? { ...prev, allow_spectators: allowed } : prev));
    try {
      await setSpectatorsAllowed(String(id), allowed);
    } catch (e) {
      setRoom((prev) => (prev ? { ...prev, allow_spectators: !allowed } : prev));
      Alert.alert(t("Error", "সমস্যা"), e instanceof ApiError ? e.message : t("Could not change this", "বদলানো গেল না"));
    }
  };

  const startGame = async () => {
    if (!room || !canStart || !id) return;
    setStarting(true);
    try {
      await apiFetch(`/rooms/${id}/start`, { method: "POST" });
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      router.replace(`/(home)/game/${id}`);
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : t("Failed to start game", "খেলা শুরু করা গেল না");
      Alert.alert(t("Error", "সমস্যা"), msg);
    } finally {
      setStarting(false);
    }
  };

  const leaveRoom = async () => {
    if (!id) return;
    try {
      await apiFetch(`/rooms/${id}/leave`, { method: "DELETE" });
      router.replace("/(home)/lobby");
    } catch (e) {
      console.error("leaveRoom error:", e);
    }
  };
  const [inviteOpen, setInviteOpen] = useState(openInvite === "1");
  const shareCode = () => {
    if (!room?.short_id) return;
    Haptics.selectionAsync().catch(() => {});
    setInviteOpen(true);
  };

  if (loading || !isSocketReady) {
    return (
      <RoyalBackground style={{ alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator color={palette.gold300} size="large" />
      </RoyalBackground>
    );
  }

  const needed = Math.max(0, 2 - players.length);
  const host = players.find((p) => p.clerk_user_id === room?.creator_id);

  return (
    <RoyalBackground>
      <View style={{ flex: 1, paddingTop: insets.top }}>
        <ScreenHeader
          eyebrow={t(
            `${room?.cards_per_player} cards · ${room?.total_rounds} ${room?.total_rounds === 1 ? "round" : "rounds"}`,
            `${room?.cards_per_player} কার্ড · ${room?.total_rounds} রাউন্ড`,
          )}
          title={room?.name ?? t("Table", "টেবিল")}
          onBack={leaveRoom}
          right={
            <IconButton
              icon={isMuted ? "volume-mute-outline" : "volume-high-outline"}
              label={isMuted ? "Turn sound on" : "Mute sound"}
              onPress={toggleMute}
            />
          }
        />

        <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
          {room?.short_id && (
            <Rise delay={80}>
              <Pressable onPress={shareCode} accessibilityLabel={`Share table code ${room.short_id}`}>
                <GlassPanel radius={radius.xl} style={styles.codeCard}>
                  <View style={{ flex: 1 }}>
                    <Caps>{t("Table code", "টেবিল কোড")}</Caps>
                    <GoldText variant="title" style={styles.code}>
                      {room.short_id}
                    </GoldText>
                  </View>
                  <View style={styles.shareBtn}>
                    <Ionicons name="share-social-outline" size={16} color={palette.gold200} />
                    <RText variant="button" color={palette.gold200} style={{ fontSize: 11 }}>
                      {t("Invite", "ডাকো")}
                    </RText>
                  </View>
                </GlassPanel>
              </Pressable>
            </Rise>
          )}

          <Rise delay={160}>
            <TableView
              players={players}
              hostId={room?.creator_id}
              meId={user?.id}
              onLongPress={(p) => setSafety({ person: { id: p.clerk_user_id, name: p.username }, room: room ? { id: room.id, name: room.name } : undefined })}
            />
          </Rise>

          <Rise delay={240} style={styles.status}>
            <View style={[styles.statusDot, canStart && styles.statusDotReady]} />
            <RText variant="label" color={canStart ? palette.gold200 : palette.textSoft}>
              {canStart
                ? t(`${players.length} seated · ready to deal`, `${players.length} জন বসেছে · বাটার জন্য তৈরি`)
                : t(`Waiting for ${needed} more player${needed !== 1 ? "s" : ""}`, `আরও ${needed} জন খেলোয়াড়ের অপেক্ষা`)}
            </RText>
          </Rise>
          <Rise delay={280}>
            <GlassPanel radius={radius.lg} style={styles.roastRow}>
              <RText style={{ fontSize: 22 }}>🩴</RText>
              <View style={{ flex: 1 }}>
                <RText variant="label">
                  {t("Roast mode", "রোস্ট মোড")} {isCreator ? "" : room?.roast_mode ? t("is on", "চালু") : t("is off", "বন্ধ")}
                </RText>
                <RText variant="bodySmall" color={palette.textMuted}>
                  {t("Miss your bid and the table gets to slap, chappal and nickname you.", "ডাক মেলাতে না পারলে সবাই থাপ্পড়, চপ্পল মারবে আর নতুন নাম দেবে।")}
                </RText>
              </View>
              {isCreator && <Toggle value={!!room?.roast_mode} onChange={setRoastMode} />}
            </GlassPanel>
          </Rise>
          <Rise delay={320}>
            <GlassPanel radius={radius.lg} style={styles.roastRow}>
              <RText style={{ fontSize: 22 }}>⚔️</RText>
              <View style={{ flex: 1 }}>
                <RText variant="label">
                  {t("Challenges", "চ্যালেঞ্জ")} {isCreator ? "" : room?.challenge_mode ? t("are on", "চালু") : t("are off", "বন্ধ")}
                </RText>
                <RText variant="bodySmall" color={palette.textMuted}>
                  {t("After the bids, call out someone you think will miss. Right: you gain points. Wrong: you lose them.", "ডাকের পর যে পারবে না মনে হয় তাকে চ্যালেঞ্জ করো। ঠিক হলে পয়েন্ট পাবে, ভুল হলে হারাবে।")}
                </RText>
              </View>
              {isCreator && <Toggle value={!!room?.challenge_mode} onChange={setChallengeMode} />}
            </GlassPanel>
          </Rise>
          <Rise delay={360}>
            <GlassPanel radius={radius.lg} style={styles.roastRow}>
              <RText style={{ fontSize: 22 }}>👁️</RText>
              <View style={{ flex: 1 }}>
                <RText variant="label">
                  {t("Spectators", "দর্শক")} {isCreator ? "" : room?.allow_spectators !== false ? t("welcome", "স্বাগত") : t("off", "বন্ধ")}
                </RText>
                <RText variant="bodySmall" color={palette.textMuted}>
                  {room?.friends_only || room?.is_private
                    ? t("Friends of players and people with the table code can watch. They never see anyone's cards.", "খেলোয়াড়দের বন্ধু আর টেবিল কোড যার কাছে আছে, তারা দেখতে পারবে। কারো হাতের কার্ড দেখবে না।")
                    : t("Anyone can watch the game live. They never see anyone's cards.", "যে কেউ লাইভ দেখতে পারবে। কারো হাতের কার্ড দেখবে না।")}
                </RText>
              </View>
              {isCreator && <Toggle value={room?.allow_spectators !== false} onChange={setWatching} />}
            </GlassPanel>
          </Rise>
          <RText variant="bodySmall" color={palette.textMuted} align="center">
            {canStart
              ? t("Seats are shuffled when the game starts.", "খেলা শুরু হলে আসন এলোমেলো হবে।")
              : t("Share the code so friends can join.", "কোডটা পাঠাও, বন্ধুরা বসে পড়বে।")}
          </RText>
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: insets.bottom + space.lg }]}>
          {isCreator ? (
            <RoyalButton
              label={t("Deal the cards", "কার্ড বাটো")}
              onPress={startGame}
              disabled={!canStart}
              loading={starting}
              height={54}
              icon={<Ionicons name="play" size={16} color={colors.textOnGold} />}
            />
          ) : (
            <GlassPanel radius={radius.lg} style={styles.waiting}>
              <ActivityIndicator size="small" color={palette.gold300} />
              <RText variant="label" color={palette.textSoft}>
                {t(`Waiting for ${host?.username ?? "the host"} to deal`, `${host?.username ?? "হোস্ট"} কার্ড বাটার অপেক্ষা`)}
              </RText>
            </GlassPanel>
          )}
        </View>
      </View>
      {declinedNote && (
        <View style={[styles.declined, { top: insets.top + space.sm }]} pointerEvents="none" accessibilityLiveRegion="polite">
          <RText variant="bodySmall" color={palette.textSoft} align="center">
            {t(`${declinedNote} can't make it this time`, `${declinedNote} এবার আসতে পারছে না`)}
          </RText>
        </View>
      )}
      <SafetySheet target={safety} onClose={() => setSafety(null)} />
      {room && <InviteSheet visible={inviteOpen} onClose={() => setInviteOpen(false)} room={room} players={players} />}
    </RoyalBackground>
  );
}

/** Oval velvet table with players seated around the rim. */
function TableView({
  players,
  hostId,
  meId,
  onLongPress,
}: {
  players: RoomPlayer[];
  hostId?: string;
  meId?: string;
  /** Long-press another player to report or block them. */
  onLongPress: (p: RoomPlayer) => void;
}) {
  const t = useT();
  const { width } = useWindowDimensions();
  const w = Math.min(width - space.xl * 2, 420);
  const h = Math.round(w * 0.82);
  const seats = players.length < 10 ? [...players, null] : players; // one open seat
  const avatar = seats.length > 7 ? 40 : 48;
  const rx = w / 2 - avatar / 2 - 6;
  const ry = h / 2 - avatar / 2 - 14;

  return (
    <View style={{ width: w, height: h, alignSelf: "center" }}>
      <View style={[styles.felt, { left: avatar * 0.7, right: avatar * 0.7, top: avatar * 0.7, bottom: avatar * 0.7 }]}>
        <LinearGradient
          colors={[...gradients.table.colors]}
          locations={[...gradients.table.locations]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <JaliPattern opacity={0.07} spacing={13} />
        <View style={styles.feltInner} />
        <View style={styles.feltCenter}>
          <Medallion size={58} glyph={<RText variant="number" color={palette.gold200}>{players.length}</RText>} />
          <Caps style={{ marginTop: 6 }}>{players.length === 1 ? t("player", "জন") : t("players", "জন")}</Caps>
        </View>
      </View>

      {seats.map((p, i) => {
        const a = (2 * Math.PI * i) / seats.length + Math.PI / 2; // first seat at the bottom
        const x = w / 2 + rx * Math.cos(a) - avatar / 2;
        const y = h / 2 + ry * Math.sin(a) - avatar / 2;
        return (
          <Animated.View
            key={p?.id ?? "open"}
            entering={ZoomIn.delay(150 + i * 50).duration(260)}
            layout={LinearTransition.duration(260)}
            style={[styles.seat, { left: x - 14, top: y, width: avatar + 28 }]}
          >
            {p ? (
              <>
                <Pressable
                  disabled={p.clerk_user_id === meId || isBotUser(p.clerk_user_id)}
                  onLongPress={() => onLongPress(p)}
                  accessibilityHint={tNow("Long-press to report or block", "রিপোর্ট বা ব্লক করতে চেপে ধরো")}
                >
                  <Avatar name={p.username} size={avatar} />
                </Pressable>
                {p.clerk_user_id === hostId && (
                  <View style={styles.crown}>
                    <Ionicons name="star" size={9} color={colors.textOnGold} />
                  </View>
                )}
                <RText variant="label" numberOfLines={1} style={styles.seatName} color={p.clerk_user_id === meId ? palette.gold200 : colors.text}>
                  {p.clerk_user_id === meId ? t("You", "তুমি") : p.username}
                </RText>
              </>
            ) : (
              <>
                <View style={[styles.openSeat, { width: avatar, height: avatar, borderRadius: avatar / 2 }]}>
                  <Ionicons name="add" size={18} color={palette.gold400} />
                </View>
                <RText variant="bodySmall" style={styles.seatName} color={palette.textFaint}>
                  {t("Open", "খালি")}
                </RText>
              </>
            )}
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  declined: {
    position: "absolute",
    alignSelf: "center",
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: 999,
    backgroundColor: "rgba(18,4,10,0.92)",
    borderWidth: 1,
    borderColor: colors.hairlineStrong,
  },
  body: { paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.xl, gap: space.lg },
  codeCard: { flexDirection: "row", alignItems: "center", paddingHorizontal: space.xl, paddingVertical: space.lg },
  code: { letterSpacing: 6, fontSize: 32, lineHeight: 38 },
  shareBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.hairlineStrong,
  },
  felt: {
    position: "absolute",
    borderRadius: 999,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: palette.gold600,
    ...shadow.deep,
  },
  feltInner: {
    ...StyleSheet.absoluteFillObject,
    margin: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(227,195,132,0.25)",
  },
  feltCenter: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
  seat: { position: "absolute", alignItems: "center" },
  seatName: { marginTop: 4, fontSize: 11, maxWidth: 76, textAlign: "center" },
  crown: {
    position: "absolute",
    top: -4,
    right: 10,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: palette.gold300,
    borderWidth: 2,
    borderColor: palette.night,
    alignItems: "center",
    justifyContent: "center",
  },
  openSeat: {
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "rgba(227,195,132,0.45)",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.2)",
  },
  status: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  roastRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: palette.textMuted },
  statusDotReady: { backgroundColor: palette.gold300, ...shadow.goldGlow },
  footer: { paddingHorizontal: space.xl, paddingTop: space.md },
  waiting: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, height: 54 },
});
