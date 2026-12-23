import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  View,
  Pressable,
  StyleSheet,
  TextInput,
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  KeyboardAvoidingView,
  AppState,
  Animated,
  Dimensions,
} from "react-native";
import { useLocalSearchParams, useRouter, useNavigation } from "expo-router";
import { useMyId } from "@/hooks/useMyId";
import { isLocalRoom, isNearbyRoom } from "@/lib/offline";
import { getSession } from "@/lib/nearby/session";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import Reanimated, {
  Easing as REasing,
  FadeIn,
  FadeInDown,
  SlideInDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useAuthContext } from "@/context/AuthContext";
import { useGameSocket } from "@/hooks/useGameSocket";
import { useGameAudio } from "@/hooks/useGameAudio";
import { say, useVoiceSettings } from "@/lib/voiceHelper";
import { tNow, useT } from "@/lib/i18n";
import { bidHintsPref, reduceMotionPref, soundEffectsPref, usePref } from "@/lib/prefs";
import { bidHint } from "@/lib/bidHint";
import { TutorialCoach } from "@/components/game/TutorialCoach";
import { apiFetch, ApiError } from "@/lib/api";
import { sortHand } from "@/lib/gameLogic";
import { useKeepAwake } from "expo-keep-awake";
import type { GameState, PlayerStatus, Room, RoomPlayer } from "@/types/game";
import { RoyalTable } from "@/components/game/RoyalTable";
import { RoastStage } from "@/components/game/RoastStage";
import { ChallengePanel } from "@/components/game/ChallengePanel";
import { ActionPopup, useSecondsLeft } from "@/components/game/ActionPopup";
import { EmoteBar } from "@/components/game/EmoteBar";
import { SpectatorCheers, SpectatorChip, useSpectators } from "@/components/game/Spectators";
import { emoteOf, sendEmote, type EmoteId } from "@/lib/emotes";
import { playSound } from "@/lib/sound";
import { missedBid } from "@/lib/roast";
import { IrisReveal } from "@/components/game/IrisReveal";
import {
  Avatar,
  Caps,
  Chip,
  Dialog,
  GlassPanel,
  GoldText,
  IconButton,
  Medallion,
  PlayingCard,
  Rise,
  RoyalBackground,
  RoyalButton,
  RText,
  Sheet,
  Stamp,
  WaxSeal,
} from "@/components/royal";
import { colors, fonts, gradients, palette, radius, shadow, space } from "@/theme/tokens";
import { isBotUser, SafetySheet, type SafetyTarget } from "@/components/SafetySheet";

const SCREEN_W = Dimensions.get("window").width;
// Fallback turn window if the server didn't send turn_deadline (older server).
const TURN_SECONDS = 60;

function statusLabel(status: PlayerStatus): string {
  switch (status) {
    case "away": return tNow("lost connection", "সংযোগ নেই");
    case "autopilot": return tNow("bot is playing", "বট খেলছে");
    case "left": return tNow("left the game · bot is playing", "খেলা ছেড়েছে · বট খেলছে");
    default: return tNow("connected", "সংযুক্ত");
  }
}


const CARD_W = 64;
const CARD_H = Math.round(CARD_W * 1.48);
// Tighter overlap pulls the cards closer into a compact fan
const CARD_SPACING = -18;
const ITEM_W = CARD_W + CARD_SPACING;
const SIDE_PAD = (SCREEN_W - ITEM_W) / 2;

function HandCards({
  hand,
  onPlayCard,
  playable = false,
  playingCard = false,
}: {
  hand: number[];
  onPlayCard?: (card: number) => void;
  playable?: boolean;
  playingCard?: boolean;
}) {
  const t = useT();
  const scrollX = useRef(new Animated.Value(0)).current;
  const centerIndexRef = useRef(0);
  const centeredRef = useRef(false);
  const scrollRef = useRef<any>(null);
  // Only a swipe by the player gives the "next card" tick, not a hand change.
  const draggingRef = useRef(false);
  // Where a new hand starts (its middle card). Changes only when a hand is dealt,
  // so playing a card never moves the scroll position.
  const [startOffset, setStartOffset] = useState(() => Math.floor(hand.length / 2) * ITEM_W);
  const contentOffset = useMemo(() => ({ x: startOffset, y: 0 }), [startOffset]);

  // Focus the MIDDLE card when a new hand is dealt
  const midIndex = Math.floor(hand.length / 2);
  const midOffset = midIndex * ITEM_W;
  const topCard = hand.length ? Math.max(...hand) : 0;

  useEffect(() => {
    if (hand.length > 0 && !centeredRef.current) {
      // New hand dealt: start on the middle card.
      scrollX.setValue(midOffset);
      setStartOffset(midOffset);
      scrollRef.current?.scrollTo?.({ x: midOffset, animated: false });
      centerIndexRef.current = midIndex;
      centeredRef.current = true;
    } else if (hand.length === 0) {
      centeredRef.current = false;
    } else if (centerIndexRef.current > hand.length - 1) {
      // A card was played from the end: stay on the new last card, without a jump.
      const last = hand.length - 1;
      centerIndexRef.current = last;
      scrollRef.current?.scrollTo?.({ x: last * ITEM_W, animated: true });
    }
  }, [hand.length, midOffset, midIndex, scrollX]);

  if (hand.length === 0) {
    return (
      <View style={styles.handEmptyWrap}>
        <RText variant="bodySmall" color={palette.textMuted}>
          {t("No cards left in your hand", "হাতে আর কার্ড নেই")}
        </RText>
      </View>
    );
  }

  return (
    <Animated.ScrollView
      ref={scrollRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={ITEM_W}
      decelerationRate="fast"
      disableIntervalMomentum
      scrollEventThrottle={16}
      contentOffset={contentOffset}
      onScrollBeginDrag={() => (draggingRef.current = true)}
      onMomentumScrollEnd={() => (draggingRef.current = false)}
      style={{ opacity: playable ? 1 : 0.55 }}
      contentContainerStyle={{ paddingHorizontal: SIDE_PAD, paddingTop: 30, paddingBottom: 14 }}
      onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
        useNativeDriver: true,
        listener: (e: any) => {
          const idx = Math.round(e.nativeEvent.contentOffset.x / ITEM_W);
          if (idx !== centerIndexRef.current) {
            centerIndexRef.current = idx;
            if (draggingRef.current) Haptics.selectionAsync().catch(() => {});
          }
        },
      })}
    >
      {hand.map((card, i) => {
        // 7-point window so the fan curves progressively across neighbours
        const inputRange = [-3, -2, -1, 0, 1, 2, 3].map((o) => (i + o) * ITEM_W);
        const scale = scrollX.interpolate({ inputRange, outputRange: [0.74, 0.84, 0.94, 1.12, 0.94, 0.84, 0.74], extrapolate: "clamp" });
        const rotate = scrollX.interpolate({ inputRange, outputRange: ["20deg", "13deg", "6deg", "0deg", "-6deg", "-13deg", "-20deg"], extrapolate: "clamp" });
        const translateY = scrollX.interpolate({ inputRange, outputRange: [22, 14, 6, -12, 6, 14, 22], extrapolate: "clamp" });
        const opacity = scrollX.interpolate({ inputRange, outputRange: [0.6, 0.75, 0.92, 1, 0.92, 0.75, 0.6], extrapolate: "clamp" });

        return (
          // Keyed by the card alone (each value is unique): playing a card must not
          // rebuild, and re-animate, every card after it.
          <Animated.View key={card} style={[styles.carouselItem, { opacity, transform: [{ translateY }, { rotate }, { scale }] }]}>
            <Reanimated.View entering={FadeInDown.delay(i * 40).duration(240)}>
              <Pressable
                onPress={() => playable && onPlayCard?.(card)}
                disabled={!playable || playingCard}
                accessibilityRole="button"
                accessibilityLabel={`Card ${card}`}
                style={({ pressed }) => [playable && styles.handCardPlayable, pressed && playable && styles.handCardPressed]}
              >
                <PlayingCard value={card} width={CARD_W} high={card === topCard && hand.length > 1} />
              </Pressable>
            </Reanimated.View>
          </Animated.View>
        );
      })}
    </Animated.ScrollView>
  );
}

interface AnimatedEmojiProps {
  char: string;
  delay: number;
  startX: number;
}

function FloatingEmoji({ char, delay, startX }: AnimatedEmojiProps) {
  const animatedValue = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.delay(delay),
      Animated.timing(animatedValue, {
        toValue: 1,
        duration: 2000,
        useNativeDriver: true,
      }),
    ]).start();
  }, [animatedValue, delay]);

  const translateY = animatedValue.interpolate({
    inputRange: [0, 1],
    outputRange: [300, -300],
  });

  const opacity = animatedValue.interpolate({
    inputRange: [0, 0.1, 0.8, 1],
    outputRange: [0, 1, 1, 0],
  });

  const scale = animatedValue.interpolate({
    inputRange: [0, 0.15, 1],
    outputRange: [0.4, 1.2, 0.7],
  });

  const translateX = animatedValue.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, startX % 2 === 0 ? 40 : -40, startX % 2 === 0 ? -20 : 20],
  });

  return (
    <Animated.Text
      style={{
        position: "absolute",
        left: startX,
        bottom: 120,
        fontSize: 36,
        opacity,
        transform: [{ translateY }, { translateX }, { scale }],
        zIndex: 9999,
        pointerEvents: "none",
      }}
    >
      {char}
    </Animated.Text>
  );
}

export default function GameScreen() {
  const t = useT();
  useKeepAwake();
  const { id, tutorial } = useLocalSearchParams<{ id: string; tutorial?: string }>();
  const router = useRouter();
  const navigation = useNavigation();
  // An offline table runs on this phone; everything else is the same.
  const local = isLocalRoom(id);
  const nearby = isNearbyRoom(id);
  const myId = useMyId(id);
  const { isSocketReady } = useAuthContext();
  const insets = useSafeAreaInsets();
  const { isMuted: voiceMuted, setMuted: setVoiceMuted } = useVoiceSettings();
  const [soundFx, setSoundFx] = usePref(soundEffectsPref);
  const [showBidHints] = usePref(bidHintsPref);
  // The table's mute button silences both the sound effects and the announcer.
  const isMuted = voiceMuted && !soundFx;
  const toggleMute = () => {
    setVoiceMuted(!isMuted);
    setSoundFx(isMuted);
  };

  const [room, setRoom] = useState<Room | null>(null);
  const [players, setPlayers] = useState<RoomPlayer[]>([]);
  const [gameState, setGameState] = useState<GameState | null>(null);
  /** What the table shows right now, readable at once (state updates land later). */
  const shownRef = useRef<GameState | null>(null);
  const showState = useCallback((next: GameState | null | ((prev: GameState | null) => GameState | null)) => {
    const value = typeof next === "function" ? next(shownRef.current) : next;
    shownRef.current = value;
    setGameState(value);
  }, []);
  const [loading, setLoading] = useState(true);
  // Set when the game can't be shown: it ended, you are not in it, or it won't load.
  const [gone, setGone] = useState<null | "ended" | "missing" | "failed">(null);
  const [scoreModalVisible, setScoreModalVisible] = useState(false);
  const [safety, setSafety] = useState<SafetyTarget | null>(null);
  const [completedWinnerId, setCompletedWinnerId] = useState<string | null>(null);
  const [isTrickTransitioning, setIsTrickTransitioning] = useState(false);
  const [bidInput, setBidInput] = useState("");
  const [submittingBid, setSubmittingBid] = useState(false);
  const [playingCard, setPlayingCard] = useState(false);
  const [beginningBidding, setBeginningBidding] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [showStaleBanner, setShowStaleBanner] = useState(false);

  const [emojiBursts, setEmojiBursts] = useState<{ id: string; char: string; startX: number; delay: number }[]>([]);

  const triggerEmojiBurst = useCallback((chars: string[]) => {
    if (reduceMotionPref.get()) return;
    const newBursts = Array.from({ length: 12 }).map((_, idx) => ({
      id: Math.random().toString(),
      char: chars[idx % chars.length],
      startX: 60 + Math.random() * 240,
      delay: Math.random() * 600,
    }));
    setEmojiBursts((prev) => [...prev, ...newBursts]);

    setTimeout(() => {
      setEmojiBursts((prev) => prev.slice(newBursts.length));
    }, 2800);
  }, []);

  // Depleting turn-clock bar (1 = full 60s remaining, 0 = time up)
  const turnBarAnim = useRef(new Animated.Value(0)).current;


  // Turn-clock bar: runs from when the turn started (updated_at) to the server's
  // turn_deadline. The window is shorter for players who are away or bot-played.
  const turnActive = gameState?.phase === "bidding" || gameState?.phase === "playing";
  useEffect(() => {
    turnBarAnim.stopAnimation();
    if (!turnActive || !gameState?.updated_at) {
      turnBarAnim.setValue(0);
      return;
    }
    const startedAt = new Date(gameState.updated_at).getTime();
    const endsAt = gameState.turn_deadline
      ? new Date(gameState.turn_deadline).getTime()
      : startedAt + TURN_SECONDS * 1000;
    const totalMs = Math.max(1, endsAt - startedAt);
    const remainingMs = Math.max(0, endsAt - Date.now());
    turnBarAnim.setValue(Math.min(1, remainingMs / totalMs));
    if (remainingMs > 0) {
      Animated.timing(turnBarAnim, {
        toValue: 0,
        duration: remainingMs,
        useNativeDriver: false,
      }).start();
    }
  }, [turnActive, gameState?.updated_at, gameState?.turn_deadline, gameState?.current_turn_seat, turnBarAnim]);


  const myUserId = myId ?? "";

  // Every update goes through here, one at a time, deciding against what is on
  // screen right now (shownRef), never against a state React hasn't drawn yet.
  // When a trick ends, its cards stay on the table for a moment; updates that
  // arrive meanwhile wait in a queue and are applied in order afterwards. Nothing
  // older ever replaces something newer, so the table can't rewind to a stale turn
  // (which looked like a bot that never moves, or a challenge that never closes).
  const updateRef = useRef<(s: GameState) => void>(() => {});
  const updateGameStateWithTrickDelay = useCallback((nextState: GameState) => {
    // Never stay paused for long, whatever happened to the animation.
    if (isTrickAnimatingRef.current && Date.now() - trickPausedAtRef.current > 6000) {
      isTrickAnimatingRef.current = false;
      setIsTrickTransitioning(false);
      setCompletedWinnerId(null);
      const waiting = nextStateQueueRef.current.splice(0);
      waiting.forEach((qs) => updateRef.current(qs));
    }
    if (isTrickAnimatingRef.current) {
      nextStateQueueRef.current.push(nextState);
      return;
    }

    const prevState = shownRef.current;
    const finishedGame = () => {
      if (nextState.phase === "finished") router.replace((local ? `/offline/results/${id}` : `/(home)/leaderboard/${id}`) as never);
    };
    if (!prevState) {
      showState(nextState);
      finishedGame();
      return;
    }

    const prevTrick = prevState.current_trick || [];
    const nextTrick = nextState.current_trick || [];
    // A trick just finished when the table clears and the server sends a trick
    // we haven't shown yet (last_trick holds every card of it, bots' included).
    const finished = nextState.last_trick ?? [];
    const trickKey = (t: { clerk_user_id: string; card: number }[] = []) => t.map((c) => `${c.clerk_user_id}:${c.card}`).join(",");
    const newTrickDone = nextTrick.length === 0 && finished.length > 0 && trickKey(finished) !== trickKey(prevState.last_trick);

    let fullTrick: GameState["current_trick"] = [];
    if (newTrickDone) {
      fullTrick = finished;
    } else if (prevTrick.length > 0 && nextTrick.length === 0 && nextState.current_round === prevState.current_round) {
      // Older server without last_trick.
      if (prevTrick.length === players.length) fullTrick = prevTrick;
      else {
        const lastPlayer = players.find((p) => p.seat_order === prevState.current_turn_seat);
        if (lastPlayer && prevTrick.length === players.length - 1) {
          const prevHand = prevState.hands[lastPlayer.clerk_user_id] || [];
          const nextHand = nextState.hands[lastPlayer.clerk_user_id] || [];
          const playedCard = prevHand.find((c) => !nextHand.includes(c)) || 0;
          if (playedCard > 0) {
            fullTrick = [
              ...prevTrick,
              { clerk_user_id: lastPlayer.clerk_user_id, username: lastPlayer.username, seat_order: lastPlayer.seat_order, card: playedCard },
            ];
          }
        }
      }
    }

    if (fullTrick.length > 0) {
      const winnerId = fullTrick.reduce((hi, c) => (c.card > hi.card ? c : hi)).clerk_user_id;
      // Hold the finished trick on the table while it flies to the winner.
      isTrickAnimatingRef.current = true;
      trickPausedAtRef.current = Date.now();
      setIsTrickTransitioning(true);
      setCompletedWinnerId(winnerId);
      showState({ ...nextState, current_trick: fullTrick });
      setTimeout(() => {
        if (!isTrickAnimatingRef.current) return; // the safety net already moved on
        isTrickAnimatingRef.current = false;
        setCompletedWinnerId(null);
        setIsTrickTransitioning(false);
        showState(nextState);
        finishedGame();
        // Then everything that arrived meanwhile, in order.
        const waiting = nextStateQueueRef.current.splice(0);
        waiting.forEach((qs) => updateRef.current(qs));
      }, 2500);
      return;
    }

    showState(nextState);
    finishedGame();
  }, [players, id, router, showState]);
  updateRef.current = updateGameStateWithTrickDelay;

  const handleSetGameState = useCallback((nextState: GameState) => {
    // Ignore another table's update, and any update older than the one on screen
    // (a slow reply to your own move can arrive after a newer live update).
    if (nextState.room_id && id && nextState.room_id !== id) return;
    if (typeof nextState.rev === "number") {
      if (lastRevRef.current !== null && nextState.rev < lastRevRef.current) return;
      lastRevRef.current = nextState.rev;
    }
    lastUpdateRef.current = Date.now();
    setShowStaleBanner(false);
    updateGameStateWithTrickDelay(nextState);
  }, [updateGameStateWithTrickDelay, id]);

  const fetchGame = useCallback(async () => {
    if (!id) return false;
    try {
      const [roomData, gameData] = await Promise.all([
        apiFetch<{ room: Room; players: RoomPlayer[] }>(`/rooms/${id}`),
        apiFetch<{ game_state: GameState | null; players: RoomPlayer[] }>(`/game/${id}`),
      ]);

      setRoom(roomData.room);
      setPlayers(gameData.players);
      if (roomData.room.status === "finished" && !gameData.game_state) {
        setGone("ended");
        return true;
      }
      if (gameData.game_state) {
        handleSetGameState(gameData.game_state);
        return true;
      }
      return false;
    } catch (e) {
      console.error("fetchGame error:", e);
      // The table is gone or you aren't at it: stop retrying.
      if (e instanceof ApiError && (e.status === 403 || e.status === 404)) {
        setGone("missing");
        return true;
      }
      return false;
    } finally {
      setLoading(false);
    }
  }, [id, router]);

  // Round results: seconds until the next round starts by itself.
  const resultsLeft = useSecondsLeft(gameState?.phase === "scoring" ? gameState.turn_deadline : null);

  // Never sit on an expired moment. If a deadline passes and no update arrives
  // (a missed live update, a slow network), fetch the game again, and keep
  // checking every few seconds until it moves on. Popups whose time is up then
  // disappear by themselves instead of waiting for a reload.
  const deadlineIso = gameState?.phase === "finished" ? null : gameState?.turn_deadline ?? null;
  const fetchRef = useRef<() => Promise<unknown>>(async () => {});
  fetchRef.current = fetchGame;
  useEffect(() => {
    if (!deadlineIso) return;
    const due = new Date(deadlineIso).getTime() + 2500 - Date.now();
    let again: ReturnType<typeof setInterval> | undefined;
    const first = setTimeout(() => {
      fetchRef.current();
      again = setInterval(() => fetchRef.current(), 4000);
    }, Math.max(0, due));
    return () => {
      clearTimeout(first);
      if (again) clearInterval(again);
    };
  }, [deadlineIso]);

  const syncGame = useCallback(async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    try { await fetchGame(); } finally { setIsSyncing(false); }
  }, [isSyncing, fetchGame]);

  useEffect(() => {
    fetchGame();
  }, [fetchGame]);

  useEffect(() => {
    if (loading || gameState || gone || !id) return;
    let tries = 0;
    const interval = setInterval(async () => {
      const found = await fetchGame();
      tries += 1;
      if (found) clearInterval(interval);
      else if (tries >= 12) {
        // About 18 seconds without a game: say so instead of spinning forever.
        clearInterval(interval);
        setGone("failed");
      }
    }, 1500);
    return () => clearInterval(interval);
  }, [loading, gameState, gone, id, fetchGame]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextAppState) => {
      // Only refetch when returning to the foreground. Backgrounding (switching
      // to another app) must NOT count as a disconnect — the player is simply away
      // and resumes when they come back.
      if (nextAppState === "active") {
        console.log("[GameScreen] App resumed to foreground, fetching state...");
        fetchGame();
      }
    });
    return () => subscription.remove();
  }, [fetchGame]);

  // isMyTurn computed here (with optional chaining) so it's available to effects before the loading guard
  const isMyTurnForEffect = players.find((p) => p.clerk_user_id === myUserId)?.seat_order === gameState?.current_turn_seat;

  useEffect(() => {
    if (staleTimerRef.current) clearInterval(staleTimerRef.current);
    staleTimerRef.current = setInterval(() => {
      if (!gameState || gameState.phase === "finished" || gameState.phase === "scoring") return;
      if (!isMyTurnForEffect) return;
      if ((Date.now() - lastUpdateRef.current) / 1000 >= 20) setShowStaleBanner(true);
    }, 5000);
    return () => { if (staleTimerRef.current) clearInterval(staleTimerRef.current); };
  }, [gameState, isMyTurnForEffect]);

  const [quitModalVisible, setQuitModalVisible] = useState(false);
  const [quitAction, setQuitAction] = useState<any>(null);

  useEffect(() => {
    const unsubscribe = navigation.addListener("beforeRemove", (e) => {
      if (!gameState || gameState.phase === "finished") {
        return;
      }
      // A nearby table that closed, or moved on to another game: nothing to leave.
      if (nearby && getSession()?.gameId !== id) return;

      e.preventDefault();
      setQuitAction(e.data.action);
      setQuitModalVisible(true);
    });

    return unsubscribe;
  }, [navigation, gameState, nearby, id]);

  const confirmQuit = async () => {
    setQuitModalVisible(false);
    const roomId = Array.isArray(id) ? id[0] : id;
    if (roomId) {
      try {
        await apiFetch(`/rooms/${roomId}/quit`, { method: "POST" });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error("Error quitting game:", msg);
        // Still navigate even if the quit call fails
      }
    }
    if (quitAction) {
      navigation.dispatch(quitAction);
    }
  };

  const prevGameStateRef = useRef<GameState | null>(null);
  const nextStateQueueRef = useRef<GameState[]>([]);
  const isTrickAnimatingRef = useRef(false);
  /** When the current trick pause began (a pause never lasts more than a few seconds). */
  const trickPausedAtRef = useRef(0);
  const lastUpdateRef = useRef<number>(Date.now());
  const lastRevRef = useRef<number | null>(null);
  const staleTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!gameState) {
      prevGameStateRef.current = null;
      return;
    }

    const prev = prevGameStateRef.current;
    prevGameStateRef.current = gameState;

    if (!prev) return;

    // 1. Phase transition emoji pops
    if (gameState.phase !== prev.phase) {
      if (gameState.phase === "bidding") {
        triggerEmojiBurst(["🤔", "🧠", "🔮"]);
      } else if (gameState.phase === "playing") {
        triggerEmojiBurst(["🃏", "✨", "🚀"]);
      } else if (gameState.phase === "scoring") {
        const myBid = gameState.bids[myUserId] ?? 0;
        const myWon = gameState.tricks_collected[myUserId] ?? 0;
        if (myWon >= myBid) {
          triggerEmojiBurst(["🎉", "🥳", "👑", "📈", "🌟"]);
        } else {
          triggerEmojiBurst(["😭", "💔", "😢", "📉"]);
        }
      } else if (gameState.phase === "dealing") {
        triggerEmojiBurst(["🃏", "✨", "🎲"]);
      }
      return;
    }

    // 2. High card plays
    const prevTrick = prev.current_trick || [];
    const currTrick = gameState.current_trick || [];
    if (currTrick.length > prevTrick.length) {
      const lastPlayed = currTrick[currTrick.length - 1];
      if (lastPlayed && lastPlayed.card !== undefined) {
        const totalCardsInGame = players.length * (room?.cards_per_player || 5);
        const maxCardVal = totalCardsInGame * 5;
        if (lastPlayed.card >= maxCardVal * 0.75) {
          triggerEmojiBurst(["⚡", "💥", "😎"]);
        }
      }
    }

    // 3. Trick won
    for (const player of players) {
      const uId = player.clerk_user_id;
      const prevTricks = prev.tricks_collected[uId] ?? 0;
      const currTricks = gameState.tricks_collected[uId] ?? 0;
      if (currTricks > prevTricks) {
        if (uId === myUserId) {
          triggerEmojiBurst(["🏆", "🔥", "👑", "👏", "🥳"]);
        } else {
          triggerEmojiBurst(["👏", "👍"]);
        }
      }
    }
  }, [gameState, players, myUserId, triggerEmojiBurst]);

  useGameSocket("game", id, {
    onGameState: (payload) => {
      const gs = payload as GameState;
      handleSetGameState(gs);
    },
    onRoomPlayers: (payload) => {
      const list = payload as RoomPlayer[];
      if (list[0]?.room_id && list[0].room_id !== id) return; // another table
      setPlayers(list);
    },
    onRoomUpdate: (payload) => {
      // The host role moves to another player if the host quits or stays away.
      const p = payload as { room_id?: string; creator_id?: string; roast_mode?: boolean; allow_spectators?: boolean };
      if (p?.room_id && p.room_id !== id) return; // another table
      if (p?.creator_id) setRoom((prev) => (prev ? { ...prev, creator_id: p.creator_id! } : prev));
      if (typeof p?.roast_mode === "boolean") setRoom((prev) => (prev ? { ...prev, roast_mode: p.roast_mode } : prev));
      if (typeof p?.allow_spectators === "boolean") setRoom((prev) => (prev ? { ...prev, allow_spectators: p.allow_spectators } : prev));
    },
    onEmote: (e) => showEmote(e.from_id, e.emote, true),
    onRoastNickname: (e) => {
      // Nicknames show on the seat badges through the next round.
      showState((prev) =>
        prev ? { ...prev, nicknames: { ...(prev.nicknames ?? {}), [e.target_id]: { id: e.nickname, by: e.from_id } } } : prev,
      );
    },
  });

  const isHost = room?.creator_id === myUserId;
  // People watching this game, and their cheers.
  const spectators = useSpectators(id, players.length ? players.some((p) => p.clerk_user_id === myUserId) : undefined);

  // Quick emotes: a bubble over the sender's seat for a couple of seconds.
  const [emotes, setEmotes] = useState<Record<string, { char: string; key: number }>>({});
  const lastEmoteVoice = useRef(0);
  const showEmote = useCallback((uid: string, id: string, fromOthers: boolean) => {
    const e = emoteOf(id);
    if (!e) return;
    const key = Date.now() + Math.random();
    setEmotes((m) => ({ ...m, [uid]: { char: e.char, key } }));
    setTimeout(() => setEmotes((m) => (m[uid]?.key === key ? (({ [uid]: _gone, ...rest }) => rest)(m) : m)), 2600);
    playSound("chime", { volume: 0.35 });
    // Speak other players' emotes, but not too often.
    if (fromOthers && Date.now() - lastEmoteVoice.current > 4000) {
      lastEmoteVoice.current = Date.now();
      say(e.voice);
    }
  }, []);
  const roomKey = id;
  const onSendEmote = (id: EmoteId) => {
    showEmote(myUserId, id, false);
    sendEmote(id, roomKey);
  };

  // Host table controls: long-press a player's seat.
  const hostAction = async (path: string, failMsg: string) => {
    if (!id) return;
    try {
      const data = await apiFetch<{ game_state: GameState | null }>(`/game/${id}${path}`, { method: "POST" });
      if (data.game_state) handleSetGameState(data.game_state);
    } catch (e) {
      Alert.alert(t("Error", "সমস্যা"), e instanceof ApiError ? e.message : failMsg);
    }
  };

  const [hostMenuPlayer, setHostMenuPlayer] = useState<RoomPlayer | null>(null);

  // Roast moments: on the round results, whoever missed their bid gets roasted.
  const roastTargets = room?.roast_mode && gameState?.phase === "scoring" ? missedBid(gameState.bids, gameState.tricks_collected) : [];
  const [resultsTab, setResultsTab] = useState<"scores" | "roast">("scores");
  const scoringRound = gameState?.phase === "scoring" ? gameState.current_round : null;
  const hasRoast = roastTargets.length > 0;
  useEffect(() => {
    setResultsTab("scores");
    if (scoringRound === null || !hasRoast) return;
    // Show the scores first, then bring on the roast.
    const t = setTimeout(() => setResultsTab("roast"), 3500);
    return () => clearTimeout(t);
  }, [scoringRound, hasRoast]);
  const disableRoast = async () => {
    try {
      await apiFetch(`/rooms/${id}/roast`, { method: "POST", body: JSON.stringify({ enabled: false }) });
      setRoom((prev) => (prev ? { ...prev, roast_mode: false } : prev));
    } catch (e) {
      Alert.alert(t("Error", "সমস্যা"), e instanceof ApiError ? e.message : t("Could not turn roasting off", "রোস্ট বন্ধ করা গেল না"));
    }
  };
  const openHostMenu = (p: RoomPlayer) => {
    if (!isHost || p.clerk_user_id === myUserId || !gameState || gameState.phase === "finished") return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setHostMenuPlayer(p);
  };

  useGameAudio(gameState, players, myUserId, room, completedWinnerId);

  const shuffleAndDeal = async () => {
    if (!id) return;
    setBeginningBidding(true);
    try {
      const data = await apiFetch<{ game_state: GameState }>(`/game/${id}/shuffle-deal`, { method: "POST" });
      handleSetGameState(data.game_state);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (e) {
      await failedMove(t("Error", "সমস্যা"), e instanceof ApiError ? e.message : t("Failed to shuffle cards", "কার্ড বাটা গেল না"), (g) => g.phase === "dealing");
    } finally {
      setBeginningBidding(false);
    }
  };

  const [startingNextRound, setStartingNextRound] = useState(false);
  /**
   * A move failed. If the moment already passed (time ran out and the game moved
   * on, which an older server reports as an error), just catch up quietly;
   * otherwise tell the player what went wrong.
   */
  const failedMove = async (title: string, message: string, stillDue: (g: GameState) => boolean) => {
    await fetchGame().catch(() => {});
    const now = shownRef.current;
    if (now && !stillDue(now)) return;
    Alert.alert(title, message);
  };
  const mySeatNow = (g: GameState) => players.find((p) => p.clerk_user_id === myUserId)?.seat_order === g.current_turn_seat;

  const startNextRound = async () => {
    if (!id) return;
    setStartingNextRound(true);
    try {
      const data = await apiFetch<{ game_state: GameState }>(`/game/${id}/next-round`, { method: "POST" });
      handleSetGameState(data.game_state);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (e) {
      await failedMove(t("Error", "সমস্যা"), e instanceof ApiError ? e.message : t("Failed to start next round", "পরের রাউন্ড শুরু করা গেল না"), (g) => g.phase === "scoring");
    } finally {
      setStartingNextRound(false);
    }
  };

  // Challenge mode: throw a challenge, answer one, or say you're done.
  const challengeAction = async (path: string, body: object | undefined, failMsg: string) => {
    if (!id) return;
    try {
      const data = await apiFetch<{ game_state: GameState }>(`/game/${id}/${path}`, {
        method: "POST",
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      handleSetGameState(data.game_state);
    } catch (e) {
      await failedMove(t("Challenge", "চ্যালেঞ্জ"), e instanceof ApiError ? e.message : failMsg, (g) => g.phase === "challenge");
    }
  };

  const submitBid = async () => {
    const bid = parseInt(bidInput, 10);
    if (isNaN(bid) || bid < 0 || !id) return;
    setSubmittingBid(true);
    try {
      const data = await apiFetch<{ game_state: GameState }>(`/game/${id}/bid`, {
        method: "POST",
        body: JSON.stringify({ bid }),
      });
      handleSetGameState(data.game_state);
      setBidInput("");
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch (e) {
      await failedMove(t("Error", "সমস্যা"), e instanceof ApiError ? e.message : t("Failed to submit bid", "ডাক দেওয়া গেল না"), (g) => g.phase === "bidding" && mySeatNow(g) && (g.bids[myUserId] ?? null) === null);
    } finally {
      setSubmittingBid(false);
    }
  };

  const playCard = async (card: number) => {
    if (!id || playingCard || isTrickTransitioning || !gameState) return;
Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    // Save previous state for reverting in case of failure
    const prevState = gameState;

    const currentUserId = myUserId;
    const currentPlayer = players.find((p) => p.clerk_user_id === currentUserId);

    // Construct optimistic hand and trick state
    const nextHand = (gameState.hands[currentUserId] ?? []).filter((c) => c !== card);
    const newTrickObj = {
      clerk_user_id: currentUserId,
      username: currentPlayer?.username ?? "You",
      seat_order: currentPlayer?.seat_order ?? 0,
      card,
    };
    const nextTrick = [...(gameState.current_trick || []), newTrickObj];

    // Optimistically update local state
    showState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        hands: {
          ...prev.hands,
          [currentUserId]: nextHand,
        },
        current_trick: nextTrick,
        current_turn_seat: -1, // Clear turn indicator locally
      };
    });

    setPlayingCard(true);
    try {
      const data = await apiFetch<{ game_state: GameState }>(`/game/${id}/play`, {
        method: "POST",
        body: JSON.stringify({ card }),
      });
      handleSetGameState(data.game_state);
      
    } catch (e) {
      // Revert on failure, unless a newer update already replaced the guess.
      if (shownRef.current?.current_turn_seat === -1) showState(prevState);
      await failedMove(t("Error", "সমস্যা"), e instanceof ApiError ? e.message : t("Failed to play card", "চালটা দেওয়া গেল না"), (g) => g.phase === "playing" && mySeatNow(g));
    } finally {
      setPlayingCard(false);
    }
  };

  if (gone && !gameState) {
    const ended = gone === "ended";
    return (
      <RoyalBackground style={{ alignItems: "center", justifyContent: "center", gap: space.lg, padding: space.xxl }}>
        <Medallion size={86} icon={ended ? "flag-outline" : "cloud-offline-outline"} spin={false} />
        <RText variant="heading" align="center">
          {ended
            ? t("This game has ended", "এই খেলা শেষ হয়ে গেছে")
            : gone === "missing"
              ? t("This game isn't available", "এই খেলাটা আর নেই")
              : t("Couldn't load this game", "খেলাটা আনা গেল না")}
        </RText>
        <RText variant="bodySmall" color={palette.textMuted} align="center">
          {ended
            ? t("Games close after 30 minutes without a move.", "৩০ মিনিট কোনো চাল না হলে খেলা বন্ধ হয়ে যায়।")
            : gone === "missing"
              ? t("It was closed, or you're no longer at this table.", "খেলাটা বন্ধ হয়ে গেছে, বা তুমি আর এই টেবিলে নেই।")
              : t("Check your connection and try again.", "সংযোগ দেখে আবার চেষ্টা করো।")}
        </RText>
        {ended && (
          <RoyalButton label={t("See results", "ফলাফল দেখো")} variant="ghost" onPress={() => router.replace(`/(home)/leaderboard/${id}` as never)} style={{ alignSelf: "stretch" }} />
        )}
        {gone === "failed" && (
          <RoyalButton
            label={t("Try again", "আবার চেষ্টা করো")}
            variant="ghost"
            onPress={() => {
              setGone(null);
              setLoading(true);
              fetchGame();
            }}
            style={{ alignSelf: "stretch" }}
          />
        )}
        <RoyalButton
          label={local ? t("Back", "ফিরে যাও") : t("Back to lobby", "লবিতে ফেরো")}
          onPress={() => (local ? router.dismissTo("/offline" as never) : router.replace("/(home)/lobby"))} style={{ alignSelf: "stretch" }} />
      </RoyalBackground>
    );
  }

  if (loading || (!isSocketReady && !local) || !gameState) {
    return (
      <RoyalBackground style={{ alignItems: "center", justifyContent: "center", gap: space.lg }}>
        <Medallion size={86} glyph={<ActivityIndicator color={palette.gold200} />} />
        <Caps color={palette.gold300}>{t("Taking your seat…", "আসন নিচ্ছি…")}</Caps>
      </RoyalBackground>
    );
  }

  const myPlayer = players.find((p) => p.clerk_user_id === myUserId);
  const myHand = sortHand(gameState.hands[myUserId] ?? []);
  const isMyTurn = myPlayer?.seat_order === gameState.current_turn_seat;
  const hint = (showBidHints || tutorial === "1") && gameState.phase === "bidding" ? bidHint(myHand, players.length) : null;
  const hasBid = gameState.bids[myUserId] !== null && gameState.bids[myUserId] !== undefined;
  const myCollected = gameState.tricks_collected[myUserId] ?? 0;
  const myScore = gameState.scores[myUserId] ?? 0;
  const isDealer = myPlayer?.seat_order === gameState.dealer_seat;
  const currentTurnPlayer = players.find((p) => p.seat_order === gameState.current_turn_seat);
  const dealerPlayer = players.find((p) => p.seat_order === gameState.dealer_seat);
  const showHandPanel =
    gameState.phase === "dealing" || gameState.phase === "bidding" || gameState.phase === "challenge" || gameState.phase === "playing";
  const trickTotal = gameState.current_trick.reduce((sum, t) => sum + t.card, 0);
  const winnerName = completedWinnerId
    ? completedWinnerId === myUserId
      ? "You"
      : players.find((pl) => pl.clerk_user_id === completedWinnerId)?.username ?? "Winner"
    : null;


  const getStatusText = () => {
    if (gameState.phase === "dealing") {
      return isDealer
        ? t("You're the dealer. Shuffle and deal.", "তুমি ডিলার। কার্ড বেটে দাও।")
        : t(`${dealerPlayer?.username ?? "The dealer"} is shuffling…`, `${dealerPlayer?.username ?? "ডিলার"} কার্ড বাটছে…`);
    }
    if (gameState.phase === "bidding") {
      if (isMyTurn && !hasBid) return t("Your bid. How much will you collect?", "তোমার ডাক। কত তুলবে?");
      return t(`${currentTurnPlayer?.username ?? "Next player"} is sealing a bid…`, `${currentTurnPlayer?.username ?? "পরের জন"} ডাক দিচ্ছে…`);
    }
    if (gameState.phase === "challenge") {
      const incoming = gameState.challenges?.some((c) => c.target_id === myUserId && c.status === "pending");
      return incoming
        ? t("You've been challenged!", "তোমাকে চ্যালেঞ্জ দেওয়া হয়েছে!")
        : t("Bids are out · time to throw challenges", "ডাক খুলেছে · এবার চ্যালেঞ্জের সময়");
    }
    if (gameState.phase === "playing") {
      if (winnerName)
        return winnerName === "You"
          ? t(`You take the trick · ${trickTotal}`, `হাত তোমার · ${trickTotal}`)
          : t(`${winnerName} takes the trick · ${trickTotal}`, `${winnerName} হাত নিল · ${trickTotal}`);
      const lastPlay = gameState.current_trick[gameState.current_trick.length - 1];
      const turnText = isMyTurn
        ? t("Your turn", "তোমার পালা")
        : t(`${currentTurnPlayer?.username ?? "Next player"}'s turn`, `${currentTurnPlayer?.username ?? "পরের জন"}-এর পালা`);
      if (lastPlay) return t(`${lastPlay.username} played ${lastPlay.card} · ${turnText}`, `${lastPlay.username} দিল ${lastPlay.card} · ${turnText}`);
      return isMyTurn
        ? t("New trick. You lead.", "নতুন হাত। তুমি শুরু করো।")
        : t(`New trick · ${currentTurnPlayer?.username ?? "next player"} leads`, `নতুন হাত · ${currentTurnPlayer?.username ?? "পরের জন"} শুরু করবে`);
    }
    if (gameState.phase === "scoring") return t(`Round ${gameState.current_round} is over`, `রাউন্ড ${gameState.current_round} শেষ`);
    return "";
  };

  const turnBarWidth = turnBarAnim.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] });
  const turnBarColor = turnBarAnim.interpolate({
    inputRange: [0, 0.2, 0.5, 1],
    outputRange: [palette.rubyText, palette.rubyText, palette.gold400, palette.gold200],
  });
  const bannerPlayer = gameState.phase === "dealing" ? dealerPlayer : currentTurnPlayer;
  const actionPad = { paddingBottom: insets.bottom + space.md };
  // Action popups sit just under the top bar, leaving the hand visible below.
  const popupTop = insets.top + 58;
  const statusText = getStatusText();

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1, backgroundColor: palette.night }}>
      <RoyalBackground style={{ paddingTop: insets.top }}>
        {/* Top bar */}
        <View style={styles.topBar}>
          <IconButton icon="close" label={t("Leave game", "খেলা ছাড়ো")} onPress={() => router.back()} size={38} />
          <View style={styles.roundWrap}>
            <Caps>{t("Round", "রাউন্ড")}</Caps>
            <RText style={styles.roundText} color={palette.gold200}>
              {gameState.current_round}
              <RText style={styles.roundOf} color={palette.textMuted}>
                {" "}/ {room?.total_rounds}
              </RText>
            </RText>
            {room && !room.practice && (
              <SpectatorChip
                roomId={id}
                count={spectators.count}
                isHost={isHost}
                allowed={room.allow_spectators !== false}
                onAllowedChange={(allowed) => setRoom((prev) => (prev ? { ...prev, allow_spectators: allowed } : prev))}
              />
            )}
          </View>
          <View style={styles.topBarRight}>
            <IconButton icon={isSyncing ? "sync" : "refresh"} label={t("Refresh game", "রিফ্রেশ")} onPress={syncGame} size={38} />
            <IconButton
              icon={isMuted ? "volume-mute-outline" : "volume-high-outline"}
              label={isMuted ? "Turn sound on" : "Mute sound"}
              onPress={toggleMute}
              size={38}
            />
            <IconButton icon="trophy-outline" label={t("Scores", "স্কোর")} onPress={() => setScoreModalVisible(true)} size={38} />
          </View>
        </View>

        {/* Turn banner */}
        <View style={styles.bannerWrap}>
          {(isMyTurn && turnActive) || (gameState.phase === "dealing" && isDealer) ? (
            // Your move: a solid, gently pulsing gold bar nobody can miss.
            <YourMoveBanner key={`${gameState.phase}-${gameState.current_round}-${gameState.current_trick.length}`}>
              {bannerPlayer && <Avatar name={bannerPlayer.username} uri={bannerPlayer.avatar_url} size={26} />}
              <RText variant="label" numberOfLines={1} color="#1a0f05" style={{ flex: 1, fontWeight: "700" }}>
                {statusText}
              </RText>
              <RText variant="label" color="#1a0f05">
                {myScore.toLocaleString()}
              </RText>
            </YourMoveBanner>
          ) : (
            <GlassPanel radius={radius.pill} style={styles.banner}>
              {bannerPlayer && <Avatar name={bannerPlayer.username} uri={bannerPlayer.avatar_url} size={26} />}
              <Reanimated.View key={statusText} entering={FadeIn.duration(260)} style={{ flex: 1 }}>
                <RText variant="label" numberOfLines={1} color={colors.text}>
                  {statusText}
                </RText>
              </Reanimated.View>
              <RText variant="label" color={myScore < 0 ? colors.danger : palette.gold300}>
                {myScore.toLocaleString()}
              </RText>
            </GlassPanel>
          )}
        </View>

        {tutorial === "1" && (
          <TutorialCoach
            top={insets.top + 112}
            state={{
              phase: gameState.phase,
              isMyTurn,
              isDealer,
              hasBid,
              collectedTotal: Object.values(gameState.tricks_collected).reduce((a, b) => a + (b ?? 0), 0),
              trickCards: gameState.current_trick.length,
              round: gameState.current_round,
              totalRounds: room?.total_rounds ?? 1,
            }}
          />
        )}

        {showStaleBanner && (
          <Pressable
            onPress={() => {
              setShowStaleBanner(false);
              syncGame();
            }}
            style={styles.staleBanner}
          >
            <Ionicons name="cloud-offline-outline" size={14} color={palette.rubySoft} />
            <RText variant="bodySmall" color={palette.rubyMist} style={{ flex: 1 }}>
              {t("The table may be out of date. Tap to refresh.", "টেবিলের তথ্য পুরনো হতে পারে। রিফ্রেশ করতে চাপো।")}
            </RText>
            <Ionicons name="refresh" size={14} color={palette.rubySoft} />
          </Pressable>
        )}

        {/* Table */}
        <View style={styles.tableArea}>
          <RoyalTable
            players={players}
            gameState={gameState}
            myUserId={myUserId}
            winnerId={completedWinnerId}
            turnActive={!!turnActive}
            onSeatLongPress={openHostMenu}
            statusLabel={statusLabel}
            fallbackTurnMs={TURN_SECONDS * 1000}
            emotes={emotes}
          />
          {gameState.phase !== "scoring" && <EmoteBar onSend={onSendEmote} />}
        </View>

        {/* Hand */}
        {showHandPanel && (
          <View style={[styles.handPanel, isMyTurn && gameState.phase === "playing" && styles.handPanelLit]}>
            <LinearGradient
              colors={["rgba(46,12,25,0.0)", "rgba(46,12,25,0.92)", palette.night]}
              locations={[0, 0.3, 1]}
              style={StyleSheet.absoluteFill}
            />
            {turnActive && isMyTurn && (
              <View style={styles.turnTrack}>
                <Animated.View style={[styles.turnFill, { width: turnBarWidth, backgroundColor: turnBarColor }]} />
              </View>
            )}
            <View style={styles.handHeader}>
              <View style={styles.handTitle}>
                <Caps>{t("Your hand", "তোমার হাত")}</Caps>
                <Chip>
                  <RText variant="label" style={{ fontSize: 11 }} color={palette.gold200}>
                    {myHand.length}
                  </RText>
                </Chip>
              </View>
              {gameState.phase !== "dealing" && (
                <View style={styles.handStats}>
                  <HandStat label={t("Bid", "ডাক")} value={hasBid ? String(gameState.bids[myUserId]) : "–"} />
                  <HandStat label={t("Taken", "তুলেছ")} value={String(myCollected)} gold={hasBid && myCollected >= (gameState.bids[myUserId] ?? 0)} />
                </View>
              )}
            </View>
            <HandCards
              hand={myHand}
              onPlayCard={playCard}
              playable={gameState.phase === "playing" && isMyTurn && !isTrickTransitioning}
              playingCard={playingCard}
            />
          </View>
        )}

        {/* Actions */}
        {gameState.phase === "dealing" && !isDealer && (
          <View style={[styles.actionPanel, actionPad]}>
            <WaitingLine text={t(`Waiting for ${dealerPlayer?.username ?? "the dealer"} to deal`, `${dealerPlayer?.username ?? "ডিলার"} কার্ড বাটার অপেক্ষা`)} />
          </View>
        )}
        <ActionPopup
          visible={gameState.phase === "dealing" && isDealer}
          // No clock on dealing: the popup just stays in front until the dealer deals.
          deadline={null}
          eyebrow={t(`Round ${gameState.current_round}`, `রাউন্ড ${gameState.current_round}`)}
          title={t("You're the dealer", "তুমি বাটবে")}
          top={popupTop}
        >
          <RText variant="bodySmall" color={palette.textMuted}>
            {t("Shuffle and deal so everyone gets their cards.", "কার্ড বেটে দাও, সবাই তাদের কার্ড পাবে।")}
          </RText>
          <RoyalButton
            label={t("Shuffle & deal", "বেটে দাও")}
            onPress={shuffleAndDeal}
            loading={beginningBidding}
            height={52}
            icon={<Ionicons name="shuffle" size={17} color={colors.textOnGold} />}
          />
        </ActionPopup>

        <ActionPopup
          visible={gameState.phase === "bidding" && isMyTurn && !hasBid}
          deadline={gameState.turn_deadline}
          eyebrow={t(`Round ${gameState.current_round}`, `রাউন্ড ${gameState.current_round}`)}
          title={t("Make your bid", "তোমার ডাক দাও")}
          top={popupTop}
        >
          <View style={styles.bidPanel}>
            <View style={styles.popupHand} accessibilityLabel={t(`Your cards: ${myHand.join(", ")}`, `তোমার কার্ড: ${myHand.join(", ")}`)}>
              {myHand.map((c) => (
                <View key={c} style={styles.popupCard}>
                  <RText style={styles.popupCardText} color={palette.gold100}>
                    {c}
                  </RText>
                </View>
              ))}
            </View>
            <View style={styles.bidRow}>
              <BidNudge label="−5" onPress={() => setBidInput(String(Math.max(0, (parseInt(bidInput, 10) || 0) - 5)))} />
              <View style={styles.bidField}>
                <TextInput
                  style={styles.bidInput}
                  value={bidInput}
                  onChangeText={(t) => setBidInput(t.replace(/[^0-9]/g, ""))}
                  keyboardType="number-pad"
                  placeholder="0"
                  placeholderTextColor={palette.textFaint}
                  selectionColor={palette.gold300}
                  maxLength={4}
                  onSubmitEditing={submitBid}
                  accessibilityLabel="Your bid"
                />
              </View>
              <BidNudge label="+5" onPress={() => setBidInput(String((parseInt(bidInput, 10) || 0) + 5))} />
            </View>
            {hint && (
              <View style={styles.hintRow}>
                <RText variant="bodySmall" color={palette.textMuted} style={{ flex: 1 }} numberOfLines={2}>
                  {t(
                    `Your hand: about ${hint.expected} points${hint.sureWinners ? ` · ${hint.sureWinners} strong card${hint.sureWinners === 1 ? "" : "s"}` : ""}`,
                    `তোমার হাত: প্রায় ${hint.expected} পয়েন্ট${hint.sureWinners ? ` · ${hint.sureWinners}টা জোরালো কার্ড` : ""}`,
                  )}
                </RText>
                <HintChip label={t(`Safe ${hint.safe}`, `নিরাপদ ${hint.safe}`)} onPress={() => setBidInput(String(hint.safe))} />
                {hint.bold > hint.safe && (
                  <HintChip label={t(`Bold ${hint.bold}`, `সাহসী ${hint.bold}`)} onPress={() => setBidInput(String(hint.bold))} bold />
                )}
              </View>
            )}
            <RoyalButton
              label={t("Seal my bid", "ডাক সিল করো")}
              onPress={submitBid}
              disabled={!bidInput}
              loading={submittingBid}
              height={50}
              icon={<Ionicons name="lock-closed" size={14} color={colors.textOnGold} />}
            />
          </View>
        </ActionPopup>

        {gameState.phase === "bidding" && !isMyTurn && !hasBid && (
          <View style={[styles.actionPanel, actionPad]}>
            <WaitingLine text={t(`${currentTurnPlayer?.username ?? "Next player"} is bidding`, `${currentTurnPlayer?.username ?? "পরের জন"} ডাক দিচ্ছে`)} />
          </View>
        )}

        {gameState.phase === "bidding" && hasBid && !gameState.bids_revealed && (
          <View style={[styles.actionPanel, actionPad]}>
            <View style={styles.sealedRow}>
              <WaxSeal size={22} animate={false} />
              <RText variant="label" color={palette.textSoft} style={{ flexShrink: 1 }}>
                {t(`Your bid of ${gameState.bids[myUserId]} is sealed. Waiting for the others.`, `তোমার ${gameState.bids[myUserId]} ডাক সিল হয়েছে। বাকিদের অপেক্ষা।`)}
              </RText>
            </View>
          </View>
        )}

        {gameState.phase === "challenge" && (
          <ChallengePanel
            gameState={gameState}
            players={players}
            myUserId={myUserId}
            bottomInset={insets.bottom}
            top={popupTop}
            onThrow={(target) => challengeAction("challenge", { target_id: target }, "Could not throw the challenge")}
            onAnswer={(accept) => challengeAction("challenge/respond", { accept }, "Could not answer the challenge")}
            onDone={() => challengeAction("challenge/done", undefined, "Could not skip")}
          />
        )}

        {gameState.phase === "playing" && isMyTurn && !isTrickTransitioning && (
          <View style={[styles.actionPanel, actionPad]}>
            <GoldText variant="label" align="center" style={{ fontSize: 13 }}>
              {t("Your turn · tap a card to play", "তোমার পালা · একটা কার্ড ছোঁও")}
            </GoldText>
          </View>
        )}

        {/* Round results */}
        {gameState.phase === "scoring" && (
          <Reanimated.View entering={FadeIn.duration(300)} style={[StyleSheet.absoluteFill, styles.scrim]}>
            <Reanimated.View entering={SlideInDown.duration(300)} style={[styles.results, { paddingBottom: insets.bottom + space.lg }]}>
              <LinearGradient colors={[...gradients.sheet.colors]} style={StyleSheet.absoluteFill} />
              <View style={styles.resultsEdge} pointerEvents="none" />
              <View style={{ alignItems: "center", gap: 2 }}>
                <Caps color={palette.gold300}>
                  {t(`Round ${gameState.current_round} of ${room?.total_rounds}`, `রাউন্ড ${gameState.current_round} / ${room?.total_rounds}`)}
                </Caps>
                <GoldText variant="title">{t("The reckoning", "হিসাব-নিকাশ")}</GoldText>
              </View>
              {hasRoast && (
                <View style={styles.resultsTabs}>
                  {(["scores", "roast"] as const).map((tab) => (
                    <Pressable
                      key={tab}
                      onPress={() => setResultsTab(tab)}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: resultsTab === tab }}
                      style={[styles.resultsTab, resultsTab === tab && styles.resultsTabOn]}
                    >
                      <RText variant="label" color={resultsTab === tab ? palette.night : palette.gold200}>
                        {tab === "scores" ? t("Scores", "স্কোর") : t(`🔥 Roast (${roastTargets.length})`, `🔥 রোস্ট (${roastTargets.length})`)}
                      </RText>
                    </Pressable>
                  ))}
                </View>
              )}
              {hasRoast && resultsTab === "roast" ? (
                <ScrollView style={{ flexShrink: 1 }} showsVerticalScrollIndicator={false}>
                  <RoastStage
                    roomId={id}
                    key={`roast-${gameState.current_round}`}
                    targets={roastTargets.map((uid) => {
                      const p = players.find((x) => x.clerk_user_id === uid);
                      return { id: uid, name: p?.username ?? "Player", avatar: p?.avatar_url };
                    })}
                    myUserId={myUserId}
                    nameOf={(uid) => (uid === myUserId ? "You" : players.find((x) => x.clerk_user_id === uid)?.username ?? "Someone")}
                    nicknames={gameState.nicknames}
                    isHost={isHost}
                    onDisableRoast={disableRoast}
                  />
                </ScrollView>
              ) : (
              <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: space.sm }} showsVerticalScrollIndicator={false}>
                {[...players]
                  .sort((a, b) => (gameState.scores[b.clerk_user_id] ?? 0) - (gameState.scores[a.clerk_user_id] ?? 0))
                  .map((p, i) => {
                    const bid = gameState.bids[p.clerk_user_id] ?? 0;
                    const won = gameState.tricks_collected[p.clerk_user_id] ?? 0;
                    const made = won >= bid;
                    const result = gameState.round_results?.find((r) => r.clerk_user_id === p.clerk_user_id);
                    const pts = result ? result.points_earned : made ? bid : 0;
                    const duels = result?.duels ?? [];
                    const total = gameState.scores[p.clerk_user_id] ?? 0;
                    const isMe = p.clerk_user_id === myUserId;
                    return (
                      <Rise key={p.id} index={i} delay={250}>
                        <View style={[styles.resultRow, isMe && styles.resultRowMe]}>
                          <Avatar name={p.username} uri={p.avatar_url} size={34} tone={made ? "gold" : "ruby"} />
                          <View style={{ flex: 1 }}>
                            <RText variant="label" numberOfLines={1} color={isMe ? palette.gold200 : colors.text}>
                              {isMe ? t("You", "তুমি") : p.username}
                            </RText>
                            <RText variant="bodySmall" color={palette.textMuted}>
                              {t(`Bid ${bid} · took ${won}`, `ডাক ${bid} · তুলেছে ${won}`)}
                            </RText>
                            {duels.map((d) => (
                              <RText key={d.opponentId + d.role} variant="bodySmall" numberOfLines={1} style={{ fontSize: 11 }} color={d.won ? palette.gold300 : palette.rubyText}>
                                ⚔️ {d.won ? t("Won", "জিতেছে") : t("Lost", "হেরেছে")} {t("duel vs", "লড়াই বনাম")} {d.opponentId === myUserId ? t("you", "তুমি") : d.opponentName} ({d.delta >= 0 ? "+" : "−"}
                                {Math.abs(d.delta)}){d.role === "target" && d.won ? " · ×2" : ""}
                              </RText>
                            ))}
                          </View>
                          <Stamp label={made ? t("MADE", "পেরেছে") : t("MISSED", "পারেনি")} tone={made ? "gold" : "ruby"} size="sm" delay={450 + i * 140} />
                          <View style={{ width: 62, alignItems: "flex-end" }}>
                            <RText style={styles.resultPts} color={pts < 0 ? palette.rubyText : pts > 0 ? palette.gold200 : palette.textFaint}>
                              {pts < 0 ? "−" : "+"}
                              {Math.abs(pts)}
                            </RText>
                            <RText variant="bodySmall" color={total < 0 ? palette.rubyText : palette.textMuted} style={{ fontSize: 10 }}>
                              {t(`${total.toLocaleString()} total`, `মোট ${total.toLocaleString()}`)}
                            </RText>
                          </View>
                        </View>
                      </Rise>
                    );
                  })}
              </ScrollView>
              )}

              {(() => {
                // Anyone can press Ready. The next round starts when every connected
                // player is ready, or automatically when the server's timer runs out.
                const ready = gameState.ready_players ?? [];
                const iAmReady = ready.includes(myUserId);
                const waitingOn = players.filter((p) => (p.status ?? "online") === "online" && !ready.includes(p.clerk_user_id)).length;
                return resultsLeft === 0 ? (
                  <WaitingLine text={t("Starting the next round…", "পরের রাউন্ড শুরু হচ্ছে…")} />
                ) : iAmReady ? (
                  <WaitingLine text={t(`Ready · waiting for ${waitingOn} more ${waitingOn === 1 ? "player" : "players"}`, `তৈরি · আরও ${waitingOn} জনের অপেক্ষা`)} />
                ) : (
                  <RoyalButton
                    label={resultsLeft !== null ? t(`Ready for next round · ${resultsLeft}s`, `পরের রাউন্ডের জন্য তৈরি · ${resultsLeft}s`) : t("Ready for next round", "পরের রাউন্ডের জন্য তৈরি")}
                    onPress={startNextRound}
                    loading={startingNextRound}
                    height={52}
                  />
                );
              })()}
            </Reanimated.View>
          </Reanimated.View>
        )}
        <SpectatorCheers cheers={spectators.cheers} top={insets.top + 120} />
      </RoyalBackground>

      {/* Running totals */}
      <Sheet
        visible={scoreModalVisible}
        onClose={() => setScoreModalVisible(false)}
        eyebrow={t(`Round ${gameState.current_round}`, `রাউন্ড ${gameState.current_round}`)}
        title={t("Standings", "অবস্থান")}
        footer={<RoyalButton label={t("Close", "বন্ধ")} variant="ghost" onPress={() => setScoreModalVisible(false)} style={{ flex: 1 }} />}
      >
        <ScrollView contentContainerStyle={{ gap: space.sm }} showsVerticalScrollIndicator={false}>
          {[...players]
            .sort((a, b) => (gameState.scores[b.clerk_user_id] ?? 0) - (gameState.scores[a.clerk_user_id] ?? 0))
            .map((p, i) => {
              const score = gameState.scores[p.clerk_user_id] ?? 0;
              const isMe = p.clerk_user_id === myUserId;
              return (
                <View key={p.id} style={[styles.resultRow, isMe && styles.resultRowMe]}>
                  <RText style={styles.standRank} color={i === 0 ? palette.gold300 : palette.textMuted}>
                    {i + 1}
                  </RText>
                  <Avatar name={p.username} uri={p.avatar_url} size={34} status={p.status && p.status !== "online" ? p.status : undefined} />
                  <RText variant="label" style={{ flex: 1 }} numberOfLines={1} color={isMe ? palette.gold200 : colors.text}>
                    {isMe ? t("You", "তুমি") : p.username}
                  </RText>
                  <RText variant="number" color={score < 0 ? colors.danger : palette.gold200}>
                    {score.toLocaleString()}
                  </RText>
                  {!isMe && !isBotUser(p.clerk_user_id) && (
                    <IconButton
                      icon="flag-outline"
                      size={30}
                      label={t(`Report or block ${p.username}`, `${p.username}-কে রিপোর্ট বা ব্লক করো`)}
                      onPress={() => {
                        setScoreModalVisible(false);
                        setSafety({ person: { id: p.clerk_user_id, name: p.username }, room: room ? { id: room.id, name: room.name } : undefined });
                      }}
                    />
                  )}
                </View>
              );
            })}
        </ScrollView>
      </Sheet>

      <SafetySheet target={safety} onClose={() => setSafety(null)} />

      {/* Host table controls (long-press a seat) */}
      <Sheet visible={!!hostMenuPlayer} onClose={() => setHostMenuPlayer(null)} eyebrow={t("Table controls", "টেবিলের নিয়ন্ত্রণ")} title={hostMenuPlayer?.username}>
        {hostMenuPlayer && (
          <View style={{ gap: space.md }}>
            <RText variant="bodySmall" color={palette.textMuted}>
              {statusLabel(hostMenuPlayer.status ?? "online")}
            </RText>
            {(hostMenuPlayer.status ?? "online") !== "autopilot" && (hostMenuPlayer.status ?? "online") !== "left" && (
              <RoyalButton
                label={t("Let the bot play for them", "ওর হয়ে বট খেলুক")}
                variant="glass"
                icon={<Ionicons name="hardware-chip-outline" size={16} color={palette.gold300} />}
                onPress={() => {
                  const p = hostMenuPlayer;
                  setHostMenuPlayer(null);
                  hostAction(`/players/${p.clerk_user_id}/autopilot`, "Failed to switch to autopilot");
                }}
              />
            )}
            {(!local || nearby) && (hostMenuPlayer.status ?? "online") !== "left" && (
              <RoyalButton
                label={t("Remove from the table", "টেবিল থেকে সরাও")}
                variant="ghost"
                icon={<Ionicons name="person-remove-outline" size={16} color={palette.gold300} />}
                onPress={() => {
                  const p = hostMenuPlayer;
                  setHostMenuPlayer(null);
                  hostAction(`/players/${p.clerk_user_id}/kick`, "Failed to remove player");
                }}
              />
            )}
            <RoyalButton
              label={t("End game & save scores", "খেলা শেষ করো ও স্কোর রাখো")}
              variant="ruby"
              onPress={() => {
                setHostMenuPlayer(null);
                hostAction(`/end`, "Failed to end game");
              }}
            />
          </View>
        )}
      </Sheet>

      <Dialog
        visible={quitModalVisible}
        onClose={() => {
          setQuitModalVisible(false);
          setQuitAction(null);
        }}
        tone="ruby"
        icon="exit-outline"
        title={t("Leave the table?", "টেবিল ছেড়ে যাবে?")}
        message={nearby && isHost ? t(
          "The game runs on your phone. If you leave, it ends for everyone and the scores so far are kept.",
          "খেলাটা তোমার ফোনে চলছে। তুমি গেলে সবার খেলা শেষ হয়ে যাবে, এখন পর্যন্ত স্কোর থাকবে।",
        ) : local && !nearby ? t("Your game is saved on this phone. Continue it whenever you like.", "খেলাটা এই ফোনে রাখা থাকবে। যখন খুশি আবার চালিয়ে যেতে পারবে।") : t(
          "A bot plays your seat for the rest of the game so your friends can keep playing. Your score so far is kept, but you can't come back to this game.",
          "বাকি খেলায় তোমার জায়গায় বট খেলবে, যাতে বন্ধুরা খেলা চালিয়ে যেতে পারে। এখন পর্যন্ত স্কোর থাকবে, কিন্তু এই খেলায় আর ফিরতে পারবে না।",
        )}
        footer={
          <>
            <RoyalButton
              label={t("Stay", "থাকছি")}
              variant="ghost"
              onPress={() => {
                setQuitModalVisible(false);
                setQuitAction(null);
              }}
              style={{ flex: 1 }}
            />
            <RoyalButton label={t("Leave", "ছেড়ে যাও")} variant="ruby" onPress={confirmQuit} style={{ flex: 1 }} />
          </>
        }
      />

      <IrisReveal title={room?.name} subtitle={t(`Round ${gameState.current_round} of ${room?.total_rounds ?? "?"}`, `রাউন্ড ${gameState.current_round} / ${room?.total_rounds ?? "?"}`)} />

      {emojiBursts.map((e) => (
        <FloatingEmoji key={e.id} char={e.char} startX={e.startX} delay={e.delay} />
      ))}
    </KeyboardAvoidingView>
  );
}

function HandStat({ label, value, gold }: { label: string; value: string; gold?: boolean }) {
  return (
    <View style={styles.handStat}>
      <Caps style={{ fontSize: 8 }}>{label}</Caps>
      <RText style={styles.handStatValue} color={gold ? palette.gold200 : colors.text}>
        {value}
      </RText>
    </View>
  );
}

/** A tappable bid suggestion that fills the bid field. */
function HintChip({ label, onPress, bold }: { label: string; onPress: () => void; bold?: boolean }) {
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      accessibilityRole="button"
      hitSlop={6}
      style={({ pressed }) => [styles.hintChip, bold && styles.hintChipBold, pressed && { opacity: 0.7 }]}
    >
      <RText variant="label" style={{ fontSize: 12 }} color={bold ? palette.rubyMist : palette.gold200}>
        {label}
      </RText>
    </Pressable>
  );
}

function BidNudge({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      accessibilityLabel={label === "+5" ? "Raise bid by 5" : "Lower bid by 5"}
      style={({ pressed }) => [styles.nudge, pressed && { transform: [{ scale: 0.92 }] }]}
    >
      <RText variant="label" color={palette.gold200}>
        {label}
      </RText>
    </Pressable>
  );
}

function WaitingLine({ text }: { text: string }) {
  return (
    <View style={styles.waitingLine}>
      <ActivityIndicator size="small" color={palette.gold300} />
      <RText variant="label" color={palette.textSoft} numberOfLines={2} style={{ flexShrink: 1 }}>
        {text}
      </RText>
    </View>
  );
}

/** The turn bar when it's your move: solid gold, breathing, with a buzz when it starts. */
function YourMoveBanner({ children }: { children: React.ReactNode }) {
  const [reduced] = usePref(reduceMotionPref);
  const k = useSharedValue(0);
  useEffect(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (reduced) return;
    k.value = withRepeat(withTiming(1, { duration: 850, easing: REasing.inOut(REasing.quad) }), -1, true);
  }, [reduced, k]);
  const st = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + 0.025 * k.value }],
    shadowOpacity: 0.45 + 0.45 * k.value,
  }));
  return (
    <Reanimated.View entering={FadeIn.duration(200)} style={[styles.banner, styles.bannerMine, st]} accessibilityLiveRegion="polite">
      {children}
    </Reanimated.View>
  );
}

const styles = StyleSheet.create({
  resultsTabs: { flexDirection: "row", alignSelf: "center", gap: 4, padding: 3, borderRadius: 999, borderWidth: 1, borderColor: colors.hairline },
  resultsTab: { paddingHorizontal: 16, paddingVertical: 6, borderRadius: 999 },
  resultsTabOn: { backgroundColor: palette.gold300 },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space.lg, paddingVertical: space.sm },
  topBarRight: { flexDirection: "row", gap: space.sm },
  roundWrap: { alignItems: "center", marginLeft: 46 },
  roundText: { fontFamily: fonts.displayBold, fontSize: 24, lineHeight: 28 },
  roundOf: { fontFamily: fonts.display, fontSize: 16 },
  bannerWrap: { paddingHorizontal: space.lg },
  banner: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingLeft: 6, paddingRight: space.lg, height: 40 },
  bannerMine: {
    borderRadius: radius.pill,
    backgroundColor: palette.gold300,
    borderWidth: 1,
    borderColor: palette.gold200,
    shadowColor: palette.gold300,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 0 },
    elevation: 10,
  },
  staleBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: space.lg,
    marginTop: space.sm,
    padding: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    backgroundColor: "rgba(142,27,54,0.3)",
    borderWidth: 1,
    borderColor: "rgba(255,107,134,0.35)",
  },
  tableArea: { flex: 1, alignItems: "center", justifyContent: "center" },
  handPanel: { paddingTop: space.sm },
  handPanelLit: { shadowColor: palette.gold300, shadowOpacity: 0.3, shadowRadius: 20, shadowOffset: { width: 0, height: -6 } },
  turnTrack: { height: 3, marginHorizontal: space.xl, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.08)", overflow: "hidden" },
  turnFill: { height: "100%", borderRadius: 2 },
  handHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space.xl, paddingTop: space.sm },
  handTitle: { flexDirection: "row", alignItems: "center", gap: space.sm },
  handStats: { flexDirection: "row", gap: space.sm },
  handStat: {
    alignItems: "center",
    minWidth: 54,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: "rgba(0,0,0,0.3)",
  },
  handStatValue: { fontFamily: fonts.displayBold, fontSize: 18, lineHeight: 21 },
  handEmptyWrap: { height: CARD_H + 44, alignItems: "center", justifyContent: "center" },
  carouselItem: { width: ITEM_W, alignItems: "center", overflow: "visible" },
  handCardPlayable: { ...shadow.goldGlow },
  handCardPressed: { transform: [{ translateY: -10 }] },
  actionPanel: { paddingHorizontal: space.xl, paddingTop: space.xs },
  bidPanel: { gap: space.md },
  popupHand: { flexDirection: "row", flexWrap: "wrap", gap: 6, justifyContent: "center" },
  popupCard: {
    minWidth: 36,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "rgba(232,196,110,0.45)",
    backgroundColor: "rgba(232,196,110,0.08)",
    alignItems: "center",
  },
  popupCardText: { fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  bidRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  hintRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  hintChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, borderWidth: 1, borderColor: palette.gold600 },
  hintChipBold: { borderColor: palette.rubySoft },
  bidField: {
    flex: 1,
    height: 56,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.hairlineStrong,
    backgroundColor: "rgba(10,2,6,0.5)",
    justifyContent: "center",
  },
  bidInput: { textAlign: "center", color: palette.gold100, fontFamily: fonts.displayBold, fontSize: 30, paddingVertical: 0 },
  nudge: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: "rgba(227,195,132,0.07)",
  },
  sealedRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm, paddingVertical: space.sm },
  waitingLine: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, paddingVertical: space.md },
  scrim: { backgroundColor: "rgba(10,2,6,0.7)", justifyContent: "flex-end", zIndex: 50 },
  results: {
    maxHeight: "86%",
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    overflow: "hidden",
    paddingHorizontal: space.xl,
    paddingTop: space.xl,
    gap: space.lg,
  },
  resultsEdge: {
    ...StyleSheet.absoluteFillObject,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: colors.hairlineStrong,
  },
  resultRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.lg,
    backgroundColor: "rgba(255,255,255,0.03)",
  },
  resultRowMe: { backgroundColor: "rgba(227,195,132,0.09)" },
  resultPts: { fontFamily: fonts.displayBold, fontSize: 20, lineHeight: 23 },
  standRank: { fontFamily: fonts.displayBold, fontSize: 18, width: 20, textAlign: "center" },
});
