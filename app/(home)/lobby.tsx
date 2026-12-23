import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth, useUser } from "@clerk/expo";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { useAuthContext } from "@/context/AuthContext";
import { useGameSocket } from "@/hooks/useGameSocket";
import { apiFetch, ApiError } from "@/lib/api";
import type { Room } from "@/types/game";
import {
  ArchOutline,
  Avatar,
  Caps,
  Chip,
  Dialog,
  Divider,
  Field,
  GlassPanel,
  GoldText,
  IconButton,
  JaliPattern,
  Medallion,
  Rise,
  RoyalBackground,
  RoyalButton,
  RText,
  Sheet,
  Stepper,
  Toggle,
  useReducedMotion,
} from "@/components/royal";
import { colors, fonts, gradients, palette, radius, shadow, space } from "@/theme/tokens";
import { useT } from "@/lib/i18n";
import { useFriendRequestCount } from "@/lib/friends";
import { loadMyRating, type MyRating } from "@/lib/ratings";
import { loadLiveTables, type LiveTable } from "@/lib/watch";
import { TierBadge } from "@/components/TierBadge";
import { botLevelPref, tutorialDonePref, usePref } from "@/lib/prefs";
import { BotLevelPicker } from "@/components/BotLevelPicker";
import { SafetySheet, type SafetyTarget } from "@/components/SafetySheet";


type ActiveRoom = { id: string; name: string; current_round: number; total_rounds: number; created_at?: string };
/** An unfinished game older than this is never offered to resume. */
const RESUME_MAX_AGE_MS = 6 * 60 * 60_000;

export default function LobbyScreen() {
  const t = useT();
  const friendRequests = useFriendRequestCount();
  const router = useRouter();
  const { signOut } = useAuth();
  const { user } = useUser();
  const { isSocketReady } = useAuthContext();
  const insets = useSafeAreaInsets();

  const [rooms, setRooms] = useState<Room[]>([]);
  const [safety, setSafety] = useState<SafetyTarget | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const go = (path: string) => {
    setMenuOpen(false);
    router.push(path as never);
  };
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  // Practice vs bots
  const [showPractice, setShowPractice] = useState(false);
  const [practiceBots, setPracticeBots] = useState(3);
  const [practiceRounds, setPracticeRounds] = useState(3);
  const [botLevel, setBotLevel] = usePref(botLevelPref);
  const [practiceRoast, setPracticeRoast] = useState(true);
  const [practiceChallenges, setPracticeChallenges] = useState(true);
  const [startingPractice, setStartingPractice] = useState(false);
  const [tutorialDone, setTutorialDone] = usePref(tutorialDonePref);
  const [startingTutorial, setStartingTutorial] = useState(false);
  const [roomName, setRoomName] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [friendsOnly, setFriendsOnly] = useState(false);
  // Roast moments: follows "private" (friends) until the player sets it.
  const [roastChoice, setRoastChoice] = useState<boolean | null>(null);
  // On by default: the host can switch it off.
  const roastMode = roastChoice ?? true;
  const [challengeMode, setChallengeMode] = useState(true);
  const [createPassword, setCreatePassword] = useState("");
  const [cardsPerPlayer, setCardsPerPlayer] = useState(10);
  const [totalRounds, setTotalRounds] = useState(3);
  const [creating, setCreating] = useState(false);

  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);
  const [joinPassword, setJoinPassword] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);

  const [activeGame, setActiveGame] = useState<{ room: ActiveRoom } | null>(null);

  const fetchActiveGame = useCallback(async () => {
    try {
      const data = await apiFetch<{ room: ActiveRoom }[]>("/rooms?active=true");
      // Only accept correctly-shaped entries ({ room: {...} }). Guards against the
      // server returning bare Room objects (old build / route not matched).
      // Never offer a game that started long ago: no real game lasts that long, so
      // it was abandoned (the server closes these too, but don't rely on it).
      const now = Date.now();
      const valid = Array.isArray(data)
        ? data.filter((d) => {
            if (!d?.room?.id) return false;
            const started = Date.parse(d.room.created_at ?? "");
            return !Number.isFinite(started) || now - started < RESUME_MAX_AGE_MS;
          })
        : [];
      setActiveGame(valid.length > 0 ? valid[0] : null);
    } catch {
      setActiveGame(null);
    }
  }, []);

  useFocusEffect(useCallback(() => { fetchActiveGame(); }, [fetchActiveGame]));
  // Crown Rating under your name: tap for the rankings.
  const [myRating, setMyRating] = useState<MyRating | null>(null);
  useFocusEffect(
    useCallback(() => {
      loadMyRating().then(setMyRating).catch(() => {});
    }, []),
  );

  // Games you could watch: friends' first, then open tables.
  const [live, setLive] = useState<LiveTable[]>([]);
  const fetchLive = useCallback(() => {
    loadLiveTables().then(setLive).catch(() => {});
  }, []);
  useFocusEffect(useCallback(() => { fetchLive(); }, [fetchLive]));

  const displayName =
    user?.firstName ||
    user?.username ||
    user?.emailAddresses[0]?.emailAddress?.split("@")[0] ||
    "Player";

  const fetchRooms = useCallback(async () => {
    try {
      const data = await apiFetch<Room[]>("/rooms?status=waiting");
      setFetchError(null);
      setRooms(data);
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : String(e);
      console.error("fetchRooms error:", msg);
      setFetchError(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchRooms();
  }, [fetchRooms]);

  useGameSocket("lobby", undefined, {
    onLobbyUpdate: () => {
      fetchRooms();
      fetchLive();
    },
  });

  const createRoom = async () => {
    if (!roomName.trim() || !user) return;
    setCreating(true);
    try {
      const data = await apiFetch<{ room: Room }>("/rooms", {
        method: "POST",
        body: JSON.stringify({
          name: roomName.trim(),
          cards_per_player: cardsPerPlayer,
          total_rounds: totalRounds,
          password: !friendsOnly && isPrivate && createPassword.trim() ? createPassword.trim() : null,
          friends_only: friendsOnly,
          roast_mode: roastMode,
          challenge_mode: challengeMode,
          username: displayName,
        }),
      });

      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      setShowCreateModal(false);
      setRoomName("");
      // A friends-only table is empty until you ask them: open the invite list.
      router.push((friendsOnly ? `/(home)/room/${data.room.id}?invite=1` : `/(home)/room/${data.room.id}`) as never);
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : t("Unknown error", "অজানা সমস্যা");
      Alert.alert(t("Could not create the table", "টেবিল খোলা গেল না"), msg);
    } finally {
      setCreating(false);
    }
  };

  /** The guided first game: two easy bots, two short rounds, no roasts or challenges. */
  const startTutorial = async () => {
    setStartingTutorial(true);
    try {
      const data = await apiFetch<{ room: Room }>("/rooms/practice", {
        method: "POST",
        body: JSON.stringify({ username: displayName, bots: 2, cards_per_player: 10, total_rounds: 2, roast_mode: false, challenge_mode: false, bot_level: "easy" }),
      });
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      router.push(`/(home)/game/${data.room.id}?tutorial=1` as never);
    } catch (e) {
      Alert.alert(t("Guided game", "শেখার খেলা"), e instanceof ApiError ? e.message : t("Could not start the guided game", "শেখার খেলা শুরু করা গেল না"));
    } finally {
      setStartingTutorial(false);
    }
  };

  const startPractice = async () => {
    setStartingPractice(true);
    try {
      const data = await apiFetch<{ room: Room }>("/rooms/practice", {
        method: "POST",
        body: JSON.stringify({
          username: displayName,
          bots: practiceBots,
          bot_level: botLevel,
          total_rounds: practiceRounds,
          roast_mode: practiceRoast,
          challenge_mode: practiceChallenges,
        }),
      });
      setShowPractice(false);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      router.push(`/(home)/game/${data.room.id}`);
    } catch (e) {
      Alert.alert(t("Practice", "অনুশীলন"), e instanceof ApiError ? e.message : t("Could not start a practice game", "অনুশীলন শুরু করা গেল না"));
    } finally {
      setStartingPractice(false);
    }
  };

  const joinRoom = async (room: Room, password?: string) => {
    if (!user) return;
    try {
      await apiFetch(`/rooms/${room.id}/join`, {
        method: "POST",
        body: JSON.stringify({ username: displayName, password }),
      });
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      router.push(`/(home)/room/${room.id}`);
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : t("Failed to join room", "টেবিলে বসা গেল না");
      Alert.alert(t("Error", "সমস্যা"), msg);
    }
  };

  const handleRoomPress = (room: Room) => {
    if (room.is_private ?? !!room.password) {
      setSelectedRoom(room);
      setJoinPassword("");
      setShowPasswordModal(true);
    } else {
      joinRoom(room);
    }
  };

  // The server checks the password (the app never sees it).
  const submitJoinPassword = () => {
    setShowPasswordModal(false);
    if (selectedRoom) joinRoom(selectedRoom, joinPassword);
  };

  const handleSearch = async () => {
    const q = searchQuery.trim().toUpperCase();
    if (!q) return;
    setSearching(true);
    try {
      const room = await apiFetch<Room>(`/rooms/search/${q}`);
      handleRoomPress(room);
    } catch {
      Alert.alert(t("Table not found", "টেবিল পাওয়া যায়নি"), t("No table found with that code.", "এই কোডে কোনো টেবিল নেই।"));
    } finally {
      setSearching(false);
    }
  };
  const renderRoom = ({ item, index }: { item: Room; index: number }) => (
    <Rise index={Math.min(index, 8)} delay={260}>
      <RoomCard
        room={item}
        onPress={() => handleRoomPress(item)}
        onMore={() =>
          setSafety({
            room: { id: item.id, name: item.name },
            person:
              item.creator_id === user?.id
                ? undefined
                : { id: item.creator_id, name: item.room_players?.find((p) => p.clerk_user_id === item.creator_id)?.username ?? t("the host", "হোস্ট") },
          })
        }
      />
    </Rise>
  );

  const header = (
    <View style={{ gap: space.xl }}>
      {/* Greeting */}
      <Rise style={styles.header}>
        <Pressable onPress={() => setMenuOpen(true)} style={styles.userRow} accessibilityLabel={t("Your menu", "তোমার মেনু")}>
          <Avatar name={displayName} uri={user?.imageUrl} size={46} />
          <View style={{ flexShrink: 1 }}>
            {myRating && myRating.games > 0 ? (
              <Pressable
                onPress={() => router.push("/(home)/rankings" as never)}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={t(`Crown Rating ${myRating.rating}. Open rankings`, `ক্রাউন রেটিং ${myRating.rating}। র‍্যাঙ্কিং দেখো`)}
              >
                <TierBadge tier={myRating.tier} rating={myRating.rating} size="sm" />
              </Pressable>
            ) : (
              <Caps numberOfLines={1}>{t("Welcome back", "আবার স্বাগতম")}</Caps>
            )}
            <RText variant="heading" numberOfLines={1} style={{ maxWidth: 200 }}>
              {displayName}
            </RText>
          </View>
        </Pressable>
        <View style={styles.headerActions}>
          <IconButton
            icon="people-outline"
            label={friendRequests ? t(`Friends, ${friendRequests} new requests`, `বন্ধুরা, ${friendRequests}টি নতুন অনুরোধ`) : t("Friends", "বন্ধুরা")}
            badge={friendRequests > 0}
            onPress={() => router.push("/(home)/friends" as never)}
          />
          <IconButton icon="menu-outline" label={t("Menu", "মেনু")} onPress={() => setMenuOpen(true)} />
        </View>
      </Rise>

      {/* Hero */}
      <Rise delay={90}>
        <View style={styles.hero}>
          <LinearGradient
            colors={[...gradients.hero.colors]}
            locations={[...gradients.hero.locations]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <JaliPattern opacity={0.08} spacing={14} />
          <ArchOutline width={150} height={170} style={styles.heroArch} draw={false} />
          <View style={styles.heroBody}>
            <Caps color={palette.gold300}>{t("Card game · Brain training", "বুদ্ধির খেলা")}</Caps>
            <GoldText variant="title">{t("Ready to outsmart them?", "বুদ্ধির লড়াইয়ে নামবে?")}</GoldText>
            <RText variant="bodySmall" color={palette.textSoft} style={{ maxWidth: 210 }}>
              {t("Predict, plan and outplay your friends. Open a table or join one with its code.", "হিসাব করো, পরিকল্পনা করো, বন্ধুদের হারাও। নতুন টেবিল খোলো বা কোড দিয়ে বসে পড়ো।")}
            </RText>
          </View>
          <RoyalButton
            label={t("Create table", "টেবিল খোলো")}
            onPress={() => setShowCreateModal(true)}
            icon={<Ionicons name="add" size={16} color={colors.textOnGold} />}
          />
          <RoyalButton
            label={t("Practice vs bots", "বটের সাথে অনুশীলন")}
            variant="glass"
            height={44}
            onPress={() => setShowPractice(true)}
            icon={<Ionicons name="hardware-chip-outline" size={15} color={palette.gold200} />}
          />
          <RoyalButton
            label={t("Play offline", "ইন্টারনেট ছাড়া খেলো")}
            variant="glass"
            height={44}
            onPress={() => router.push("/offline" as never)}
            icon={<Ionicons name="airplane-outline" size={15} color={palette.gold200} />}
          />
          <View style={styles.codeRow}>
            <View style={styles.codeField}>
              <Ionicons name="key-outline" size={16} color={palette.textMuted} />
              <TextInput
                style={styles.codeInput}
                placeholder={t("Table code", "টেবিল কোড")}
                placeholderTextColor={palette.textFaint}
                selectionColor={palette.gold300}
                value={searchQuery}
                onChangeText={(t) => setSearchQuery(t.toUpperCase())}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={6}
                onSubmitEditing={handleSearch}
                returnKeyType="go"
              />
            </View>
            <RoyalButton
              label={t("Join", "বসো")}
              variant="glass"
              onPress={handleSearch}
              disabled={!searchQuery.trim()}
              loading={searching}
              style={{ width: 92 }}
              height={46}
            />
          </View>
        </View>
      </Rise>

      {/* Resume an unfinished game */}
      {!tutorialDone && !activeGame && (
        <Rise delay={100}>
          <GlassPanel radius={radius.xl} style={styles.tutorial} borderColor={palette.gold500}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
              <RText style={{ fontSize: 28 }}>🎓</RText>
              <View style={{ flex: 1 }}>
                <RText variant="heading" style={{ fontSize: 18 }}>
                  {t("New to Trick Master?", "Trick Master-এ নতুন?")}
                </RText>
                <RText variant="bodySmall" color={palette.textMuted}>
                  {t("Learn in a short guided game against two bots.", "দুটো বটের সাথে ছোট একটা শেখার খেলায় শিখে নাও।")}
                </RText>
              </View>
            </View>
            <View style={{ flexDirection: "row", gap: space.sm }}>
              <RoyalButton label={t("Not now", "এখন না")} variant="ghost" onPress={() => setTutorialDone(true)} height={42} style={{ flex: 1 }} />
              <RoyalButton label={t("Teach me", "শিখিয়ে দাও")} onPress={startTutorial} loading={startingTutorial} height={42} style={{ flex: 1.4 }} />
            </View>
          </GlassPanel>
        </Rise>
      )}

      {activeGame && (
        <Rise delay={160}>
          <Pressable
            onPress={() => router.push(`/(home)/game/${activeGame.room.id}` as any)}
            style={({ pressed }) => [styles.resume, pressed && { transform: [{ scale: 0.98 }] }]}
            accessibilityLabel={`Resume ${activeGame.room.name}`}
          >
            <LiveDot />
            <View style={{ flex: 1 }}>
              <Caps color={palette.rubySoft}>{t("Game in progress", "খেলা চলছে")}</Caps>
              <RText variant="label" numberOfLines={1}>
                {activeGame.room.name} · {t(`Round ${activeGame.room.current_round} of ${activeGame.room.total_rounds}`, `রাউন্ড ${activeGame.room.current_round} / ${activeGame.room.total_rounds}`)}
              </RText>
            </View>
            <View style={styles.resumeBtn}>
              <RText variant="button" color={palette.rubyMist} style={{ fontSize: 11 }}>
                {t("Resume", "ফিরে যাও")}
              </RText>
              <Ionicons name="arrow-forward" size={14} color={palette.rubyMist} />
            </View>
          </Pressable>
        </Rise>
      )}

      {live.length > 0 && (
        <Rise delay={180} style={{ gap: space.sm }}>
          <View style={styles.liveHead}>
            <LiveDot />
            <Caps color={palette.rubySoft}>{t("Live games · watch", "লাইভ খেলা · দেখো")}</Caps>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ gap: space.sm }}>
            {live.map((g) => (
              <LiveCard key={g.room_id} game={g} onPress={() => router.push(`/(home)/watch/${g.room_id}` as never)} />
            ))}
          </ScrollView>
        </Rise>
      )}

      <Rise delay={200} style={styles.sectionHeader}>
        <Divider label={t("Open tables", "খোলা টেবিল")} />
        <RText variant="bodySmall" color={palette.textMuted} align="center">
          {t(`${rooms.length} ${rooms.length === 1 ? "table is" : "tables are"} waiting for players`, `${rooms.length}টি টেবিল খেলোয়াড়ের অপেক্ষায়`)}
        </RText>
      </Rise>
    </View>
  );

  return (
    <RoyalBackground>
      <Sheet visible={menuOpen} onClose={() => setMenuOpen(false)} title={displayName} eyebrow={t("Menu", "মেনু")}>
        <View style={{ gap: space.sm }}>
          {([
            ["trophy-outline", t("Rankings", "র‍্যাঙ্কিং"), "/(home)/rankings"],
            ["stats-chart-outline", t("Your stats", "তোমার পরিসংখ্যান"), "/(home)/stats"],
            ["time-outline", t("Game history", "খেলার ইতিহাস"), "/(home)/history"],
            ["settings-outline", t("Settings", "সেটিংস"), "/(home)/settings"],
          ] as const).map(([icon, label, path]) => (
            <Pressable key={path} onPress={() => go(path)} style={styles.menuRow} accessibilityRole="button" accessibilityLabel={label}>
              <Ionicons name={icon} size={20} color={palette.gold300} />
              <RText variant="body" style={{ flex: 1 }}>{label}</RText>
              <Ionicons name="chevron-forward" size={16} color={palette.textFaint} />
            </Pressable>
          ))}
        </View>
      </Sheet>
      <SafetySheet target={safety} onClose={() => setSafety(null)} onBlocked={() => fetchRooms()} />
      <FlatList
        data={rooms}
        keyExtractor={(item) => item.id}
        renderItem={renderRoom}
        ListHeaderComponent={header}
        ListHeaderComponentStyle={{ marginBottom: space.md }}
        contentContainerStyle={[styles.list, { paddingTop: insets.top + space.md, paddingBottom: insets.bottom + 32 }]}
        ItemSeparatorComponent={() => <View style={{ height: space.md }} />}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              fetchRooms();
              fetchActiveGame();
              fetchLive();
            }}
            tintColor={palette.gold300}
            colors={[palette.gold400]}
            progressBackgroundColor={palette.wine800}
          />
        }
        ListEmptyComponent={
          loading || !isSocketReady ? (
            <View style={styles.empty}>
              <ActivityIndicator color={palette.gold300} size="large" />
            </View>
          ) : fetchError ? (
            <Rise style={styles.empty}>
              <Medallion size={78} icon="cloud-offline-outline" spin={false} />
              <RText variant="heading" align="center">{t("Couldn't load the tables", "টেবিলগুলো আনা গেল না")}</RText>
              <RText variant="bodySmall" color={colors.danger} align="center">
                {fetchError}
              </RText>
              <RoyalButton
                label={t("Try again", "আবার চেষ্টা করো")}
                variant="ghost"
                onPress={() => {
                  setLoading(true);
                  fetchRooms();
                }}
                style={{ alignSelf: "stretch" }}
              />
            </Rise>
          ) : (
            <Rise style={styles.empty} delay={260}>
              <Medallion size={78} icon="sparkles-outline" />
              <RText variant="heading">{t("No open tables yet", "এখনো কোনো খোলা টেবিল নেই")}</RText>
              <RText variant="bodySmall" color={palette.textMuted} align="center">
                {t("Create one and share its code with your friends.", "একটা খুলে বন্ধুদের কোড পাঠাও।")}
              </RText>
            </Rise>
          )
        }
      />

      <Sheet
        visible={showPractice}
        onClose={() => setShowPractice(false)}
        eyebrow={t("Practice", "অনুশীলন")}
        title={t("Play the bots", "বটের সাথে খেলো")}
        footer={
          <>
            <RoyalButton label={t("Cancel", "বাতিল")} variant="ghost" onPress={() => setShowPractice(false)} style={{ flex: 1 }} />
            <RoyalButton label={t("Deal me in", "শুরু করো")} onPress={startPractice} loading={startingPractice} style={{ flex: 1.4 }} />
          </>
        }
      >
        <View style={{ gap: space.lg }}>
          <RText variant="bodySmall" color={palette.textSoft}>
            {t(
              "Learn the game or warm up. The bots play fast and sometimes challenge you.",
              "খেলা শেখো বা হাত গরম করো। বটরা দ্রুত খেলে, মাঝে মাঝে তোমাকে চ্যালেঞ্জও দেয়।",
            )}
          </RText>
          <View style={styles.stepperRow}>
            <View style={{ flex: 1, gap: 7 }}>
              <Caps>{t("Bots", "বট")}</Caps>
              <Stepper value={practiceBots} onChange={setPracticeBots} min={1} max={5} />
            </View>
            <View style={{ flex: 1, gap: 7 }}>
              <Caps>{t("Rounds", "রাউন্ড")}</Caps>
              <Stepper value={practiceRounds} onChange={setPracticeRounds} min={1} max={10} />
            </View>
          </View>
          <BotLevelPicker value={botLevel} onChange={setBotLevel} />
          <View style={styles.settingRow}>
            <RText variant="label" style={{ flex: 1 }}>{t("Roast mode 🩴", "রোস্ট মোড 🩴")}</RText>
            <Toggle value={practiceRoast} onChange={setPracticeRoast} />
          </View>
          <View style={styles.settingRow}>
            <RText variant="label" style={{ flex: 1 }}>{t("Challenges ⚔️", "চ্যালেঞ্জ ⚔️")}</RText>
            <Toggle value={practiceChallenges} onChange={setPracticeChallenges} />
          </View>
        </View>
      </Sheet>

      <Sheet
        visible={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        eyebrow={t("New table", "নতুন টেবিল")}
        title={t("Set the table", "টেবিল সাজাও")}
        footer={
          <>
            <RoyalButton label={t("Cancel", "বাতিল")} variant="ghost" onPress={() => setShowCreateModal(false)} style={{ flex: 1 }} />
            <RoyalButton
              label={t("Create", "খোলো")}
              onPress={createRoom}
              disabled={!roomName.trim()}
              loading={creating}
              style={{ flex: 1.4 }}
            />
          </>
        }
      >
        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: space.lg }}>
          <Field
            label={t("Table name", "টেবিলের নাম")}
            icon="ribbon-outline"
            value={roomName}
            onChangeText={setRoomName}
            placeholder={t("Friday night at Rafi's", "রাফির বাসায় শুক্রবার রাত")}
            maxLength={40}
            autoFocus
          />
          <View style={styles.settingRow}>
            <View style={{ flex: 1 }}>
              <RText variant="label">{t("Friends only 👥", "শুধু বন্ধুরা 👥")}</RText>
              <RText variant="bodySmall" color={palette.textMuted}>
                {t("Only your friends see this table. Invite them in one tap.", "শুধু তোমার বন্ধুরা টেবিলটা দেখবে। এক ট্যাপে ডাকো।")}
              </RText>
            </View>
            <Toggle
              value={friendsOnly}
              onChange={(v) => {
                setFriendsOnly(v);
                if (v) setIsPrivate(false);
              }}
            />
          </View>
          <View style={styles.settingRow}>
            <View style={{ flex: 1 }}>
              <RText variant="label">{t("Private table", "প্রাইভেট টেবিল")}</RText>
              <RText variant="bodySmall" color={palette.textMuted}>
                {t("Players need a password to join", "বসতে পাসওয়ার্ড লাগবে")}
              </RText>
            </View>
            <Toggle
              value={isPrivate}
              onChange={(v) => {
                setIsPrivate(v);
                if (v) setFriendsOnly(false);
              }}
            />
          </View>
          {isPrivate && (
            <Field
              icon="lock-closed-outline"
              password
              value={createPassword}
              onChangeText={setCreatePassword}
              placeholder={t("Table password", "টেবিলের পাসওয়ার্ড")}
            />
          )}
          <View style={styles.settingRow}>
            <View style={{ flex: 1 }}>
              <RText variant="label">{t("Roast mode 🩴", "রোস্ট মোড 🩴")}</RText>
              <RText variant="bodySmall" color={palette.textMuted}>
                {t("Slap, chappal and nickname whoever misses their bid. Best with friends.", "যে ডাক মেলাতে পারবে না, তাকে থাপ্পড়, চপ্পল আর নতুন নাম। বন্ধুদের সাথে সেরা।")}
              </RText>
            </View>
            <Toggle value={roastMode} onChange={setRoastChoice} />
          </View>
          <View style={styles.settingRow}>
            <View style={{ flex: 1 }}>
              <RText variant="label">{t("Challenges ⚔️", "চ্যালেঞ্জ ⚔️")}</RText>
              <RText variant="bodySmall" color={palette.textMuted}>
                {t("After the bids, call out someone you think will miss. Right: you gain points. Wrong: you lose them.", "ডাকের পর যে পারবে না মনে হয় তাকে চ্যালেঞ্জ করো। ঠিক হলে পয়েন্ট পাবে, ভুল হলে হারাবে।")}
              </RText>
            </View>
            <Toggle value={challengeMode} onChange={setChallengeMode} />
          </View>
          <View style={styles.stepperRow}>
            <View style={{ flex: 1, gap: 7 }}>
              <Caps>{t("Cards each", "জনপ্রতি কার্ড")}</Caps>
              <Stepper value={cardsPerPlayer} onChange={setCardsPerPlayer} min={10} max={15} />
            </View>
            <View style={{ flex: 1, gap: 7 }}>
              <Caps>{t("Rounds", "রাউন্ড")}</Caps>
              <Stepper value={totalRounds} onChange={setTotalRounds} min={1} max={20} />
            </View>
          </View>
          <View style={styles.hint}>
            <Ionicons name="people-outline" size={14} color={palette.textMuted} />
            <RText variant="bodySmall" color={palette.textMuted}>
              {t("2 to 10 players can sit at a table.", "একটা টেবিলে ২ থেকে ১০ জন বসতে পারে।")}
            </RText>
          </View>
        </ScrollView>
      </Sheet>

      <Dialog
        visible={showPasswordModal}
        onClose={() => setShowPasswordModal(false)}
        icon="lock-closed-outline"
        title={t("Private table", "প্রাইভেট টেবিল")}
        message={selectedRoom ? t(`Enter the password for ${selectedRoom.name}.`, `${selectedRoom.name}-এর পাসওয়ার্ড দাও।`) : undefined}
        footer={
          <>
            <RoyalButton label={t("Cancel", "বাতিল")} variant="ghost" onPress={() => setShowPasswordModal(false)} style={{ flex: 1 }} />
            <RoyalButton label={t("Join", "বসো")} onPress={submitJoinPassword} disabled={!joinPassword} style={{ flex: 1 }} />
          </>
        }
      >
        <Field
          icon="key-outline"
          password
          value={joinPassword}
          onChangeText={setJoinPassword}
          placeholder={t("Password", "পাসওয়ার্ড")}
          autoFocus
          onSubmitEditing={submitJoinPassword}
        />
      </Dialog>
    </RoyalBackground>
  );
}

/** One open table in the lobby list. */
function RoomCard({ room, onPress, onMore }: { room: Room; onPress: () => void; onMore: () => void }) {
  const t = useT();
  const locked = room.is_private ?? !!room.password;
  const friends = !!room.friends_only;
  const seated = room.room_players?.length;
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      accessibilityRole="button"
      onLongPress={onMore}
      accessibilityLabel={`${friends ? t("Friends table", "বন্ধুদের টেবিল") : locked ? t("Private table", "প্রাইভেট টেবিল") : t("Table", "টেবিল")} ${room.name}`}
      style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.98 : 1 }] }]}
    >
      <GlassPanel radius={radius.xl} style={styles.room}>
        <View style={[styles.roomEmblem, locked && { borderColor: palette.rubySoft }]}>
          <Ionicons name={friends ? "people" : locked ? "lock-closed" : "diamond-outline"} size={18} color={locked ? palette.rubySoft : palette.gold300} />
        </View>
        <View style={{ flex: 1, gap: 6 }}>
          <RText variant="heading" style={{ fontSize: 20 }} numberOfLines={1}>
            {room.name}
          </RText>
          <View style={styles.roomMeta}>
            {room.short_id && (
              <Chip tone="gold" style={styles.metaChip}>
                <RText variant="label" color={palette.gold300} style={{ fontSize: 11, letterSpacing: 1 }}>
                  {room.short_id}
                </RText>
              </Chip>
            )}
            {friends && <Meta icon="people" text={t("Friends", "বন্ধুরা")} />}
            <Meta icon="layers-outline" text={t(`${room.cards_per_player} cards`, `${room.cards_per_player} কার্ড`)} />
            <Meta icon="repeat-outline" text={t(`${room.total_rounds} ${room.total_rounds === 1 ? "round" : "rounds"}`, `${room.total_rounds} রাউন্ড`)} />
            {seated !== undefined && <Meta icon="people-outline" text={`${seated}/10`} />}
          </View>
        </View>
        <IconButton icon="ellipsis-horizontal" size={32} label={t("Report or block", "রিপোর্ট বা ব্লক")} onPress={onMore} />
      </GlassPanel>
    </Pressable>
  );
}

/** A game being played right now, with who's in it and how many are watching. */
function LiveCard({ game, onPress }: { game: LiveTable; onPress: () => void }) {
  const t = useT();
  const friends = game.players.filter((p) => p.friend);
  return (
    <Pressable
      onPress={onPress}
      disabled={game.full}
      accessibilityRole="button"
      accessibilityLabel={t(`Watch ${game.name}`, `${game.name} দেখো`)}
      style={({ pressed }) => [pressed && { transform: [{ scale: 0.97 }] }, game.full && { opacity: 0.5 }]}
    >
      <GlassPanel radius={radius.lg} borderColor={friends.length ? palette.gold400 : undefined} style={styles.liveCard}>
        <View style={{ flexDirection: "row" }}>
          {game.players.slice(0, 4).map((p, i) => (
            <View key={p.clerk_user_id} style={{ marginLeft: i ? -8 : 0 }}>
              <Avatar name={p.username} uri={p.avatar_url || null} size={26} />
            </View>
          ))}
        </View>
        <RText variant="label" numberOfLines={1}>
          {game.name}
        </RText>
        <RText variant="bodySmall" numberOfLines={1} color={friends.length ? palette.gold200 : palette.textMuted}>
          {friends.length
            ? t(`${friends.map((p) => p.username).join(", ")} playing`, `${friends.map((p) => p.username).join(", ")} খেলছে`)
            : t(`${game.players.length} players`, `${game.players.length} জন খেলছে`)}
        </RText>
        <View style={styles.liveMeta}>
          <RText variant="bodySmall" style={{ fontSize: 11 }} color={palette.textFaint}>
            {t(`Round ${game.round}/${game.total_rounds}`, `রাউন্ড ${game.round}/${game.total_rounds}`)}
          </RText>
          <View style={styles.liveEye}>
            <Ionicons name="eye-outline" size={12} color={palette.textMuted} />
            <RText variant="bodySmall" style={{ fontSize: 11 }} color={palette.textMuted}>
              {game.full ? t("Full", "পূর্ণ") : game.spectators}
            </RText>
          </View>
        </View>
      </GlassPanel>
    </Pressable>
  );
}

function Meta({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View style={styles.meta}>
      <Ionicons name={icon} size={12} color={palette.textMuted} />
      <RText variant="bodySmall" color={palette.textMuted} style={{ fontSize: 11 }}>
        {text}
      </RText>
    </View>
  );
}

/** Pulsing red dot for a live game. */
function LiveDot() {
  const reduced = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    p.value = withRepeat(withTiming(1, { duration: 1400 }), -1, false);
  }, [reduced, p]);
  const ring = useAnimatedStyle(() => ({ opacity: 0.6 * (1 - p.value), transform: [{ scale: 1 + p.value * 1.6 }] }));
  return (
    <View style={styles.liveWrap}>
      <Animated.View style={[styles.liveRing, ring]} />
      <View style={styles.liveDot} />
    </View>
  );
}

const styles = StyleSheet.create({
  tutorial: { padding: space.md, gap: space.md },
  list: { paddingHorizontal: space.xl },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  userRow: { flexDirection: "row", alignItems: "center", gap: space.md, flexShrink: 1 },
  headerActions: { flexDirection: "row", gap: 6, flexShrink: 0 },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingVertical: space.md,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    backgroundColor: "rgba(255,255,255,0.04)",
  },
  hero: {
    borderRadius: 26,
    overflow: "hidden",
    padding: space.xl,
    gap: space.lg,
    borderWidth: 1,
    borderColor: colors.hairlineStrong,
    ...shadow.deep,
  },
  heroArch: { position: "absolute", right: -18, top: -6, opacity: 0.55 },
  heroBody: { gap: 4 },
  codeRow: { flexDirection: "row", gap: space.sm, alignItems: "center" },
  codeField: {
    flex: 1,
    height: 46,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    borderRadius: radius.lg,
    backgroundColor: "rgba(10,2,6,0.45)",
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  codeInput: {
    flex: 1,
    color: colors.text,
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    letterSpacing: 3,
    paddingVertical: 0,
  },
  resume: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.xl,
    backgroundColor: "rgba(142,27,54,0.28)",
    borderWidth: 1,
    borderColor: "rgba(255,107,134,0.35)",
  },
  resumeBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: palette.ruby,
  },
  liveWrap: { width: 14, height: 14, alignItems: "center", justifyContent: "center" },
  liveRing: { position: "absolute", width: 14, height: 14, borderRadius: 7, backgroundColor: palette.rubyText },
  liveDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: palette.rubyText },
  sectionHeader: { gap: 6 },
  liveHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  liveCard: { width: 168, padding: space.md, gap: 6 },
  liveMeta: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  liveEye: { flexDirection: "row", alignItems: "center", gap: 3 },
  room: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.lg },
  roomEmblem: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: palette.gold400,
    backgroundColor: "rgba(0,0,0,0.25)",
    transform: [{ rotate: "45deg" }],
  },
  roomMeta: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 10 },
  metaChip: { alignSelf: "flex-start" },
  meta: { flexDirection: "row", alignItems: "center", gap: 4 },
  empty: { alignItems: "center", gap: space.sm, paddingVertical: 48, paddingHorizontal: space.xl },
  settingRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  stepperRow: { flexDirection: "row", gap: space.md },
  hint: { flexDirection: "row", alignItems: "center", gap: 6 },
});
