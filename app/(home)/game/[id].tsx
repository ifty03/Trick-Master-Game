import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  TextInput,
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  KeyboardAvoidingView,
  AppState,
  Modal,
  Animated,
  Image,
  Dimensions,
} from "react-native";
import { BlurView } from "expo-blur";
import { useLocalSearchParams, useRouter, useNavigation } from "expo-router";
import { useUser } from "@clerk/expo";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import colors from "@/constants/colors";
import { useAuthContext } from "@/context/AuthContext";
import { useGameSocket } from "@/hooks/useGameSocket";
import { useGameVoice } from "@/hooks/useGameVoice";
import { useVoiceSettings } from "@/lib/voiceHelper";
import { apiFetch, ApiError } from "@/lib/api";
import { sortHand, phaseLabel } from "@/lib/gameLogic";
import { useKeepAwake } from "expo-keep-awake";
import type { GameState, Room, RoomPlayer } from "@/types/game";

const SCREEN_W = Dimensions.get("window").width;
// Must match the server's per-turn auto-play window (turnTimeouts.ts TURN_MS)
const TURN_SECONDS = 60;
const CARD_W = 64;
const CARD_H = 92;
// Tighter overlap pulls the cards closer into a compact fan
const CARD_SPACING = -18;
const ITEM_W = CARD_W + CARD_SPACING;
const SIDE_PAD = (SCREEN_W - ITEM_W) / 2;
const SUITS = ["♠", "♥", "♣", "♦"];
const SUIT_COLORS = ["#0F172A", "#E11D48", "#0F172A", "#E11D48"];
const SUIT_GRADIENTS: [string, string][] = [
  ["#FFFFFF", "#EEF1F6"],
  ["#FFFFFF", "#FCEEF1"],
  ["#FFFFFF", "#EEF1F6"],
  ["#FFFFFF", "#FCEEF1"],
];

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
  const scrollX = useRef(new Animated.Value(0)).current;
  const centerIndexRef = useRef(0);
  const centeredRef = useRef(false);

  // Focus the MIDDLE card when a new hand is dealt
  const midIndex = Math.floor(hand.length / 2);
  const midOffset = midIndex * ITEM_W;

  useEffect(() => {
    if (hand.length > 0 && !centeredRef.current) {
      scrollX.setValue(midOffset);
      centerIndexRef.current = midIndex;
      centeredRef.current = true;
    } else if (hand.length === 0) {
      centeredRef.current = false;
    }
  }, [hand.length, midOffset, midIndex, scrollX]);

  if (hand.length === 0) {
    return (
      <View style={styles.handEmptyWrap}>
        <Text style={styles.noCardsText}>No cards remaining</Text>
      </View>
    );
  }

  return (
    <Animated.ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={ITEM_W}
      decelerationRate="fast"
      disableIntervalMomentum
      scrollEventThrottle={16}
      contentOffset={{ x: midOffset, y: 0 }}
      style={{ opacity: playable ? 1 : 0.4 }}
      contentContainerStyle={{ paddingHorizontal: SIDE_PAD, paddingTop: 30, paddingBottom: 14 }}
      onScroll={Animated.event(
        [{ nativeEvent: { contentOffset: { x: scrollX } } }],
        {
          useNativeDriver: true,
          listener: (e: any) => {
            const idx = Math.round(e.nativeEvent.contentOffset.x / ITEM_W);
            if (idx !== centerIndexRef.current) {
              centerIndexRef.current = idx;
              Haptics.selectionAsync().catch(() => {});
            }
          },
        }
      )}
    >
      {hand.map((card, i) => {
        const suitIdx = card % 4;
        // 7-point window so the fan curves progressively across neighbours
        const inputRange = [-3, -2, -1, 0, 1, 2, 3].map((o) => (i + o) * ITEM_W);
        const scale = scrollX.interpolate({ inputRange, outputRange: [0.74, 0.84, 0.94, 1.12, 0.94, 0.84, 0.74], extrapolate: "clamp" });
        // Centered card straightens (0deg) and lifts; neighbours fan outward and dip
        const rotate = scrollX.interpolate({ inputRange, outputRange: ["20deg", "13deg", "6deg", "0deg", "-6deg", "-13deg", "-20deg"], extrapolate: "clamp" });
        const translateY = scrollX.interpolate({ inputRange, outputRange: [22, 14, 6, -12, 6, 14, 22], extrapolate: "clamp" });
        const opacity = scrollX.interpolate({ inputRange, outputRange: [0.55, 0.72, 0.9, 1, 0.9, 0.72, 0.55], extrapolate: "clamp" });

        return (
          <Animated.View
            key={`${card}-${i}`}
            style={[styles.carouselItem, { opacity, transform: [{ translateY }, { rotate }, { scale }] }]}
          >
            <Pressable
              onPress={() => playable && onPlayCard?.(card)}
              disabled={!playable || playingCard}
              style={({ pressed }) => [
                styles.handCard,
                playable && styles.handCardPlayable,
                pressed && playable && styles.handCardPressed,
              ]}
            >
              <LinearGradient
                colors={SUIT_GRADIENTS[suitIdx]}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
                style={StyleSheet.absoluteFillObject}
              />

              {/* Glossy top sheen */}
              <LinearGradient
                colors={["rgba(255,255,255,0.9)", "rgba(255,255,255,0)"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 0, y: 1 }}
                style={styles.cardSheen}
                pointerEvents="none"
              />

              {/* Top-Left Corner Index */}
              <View style={styles.cardCornerTop}>
                <Text style={[styles.cornerValue, { color: SUIT_COLORS[suitIdx] }]}>{card}</Text>
                <Text style={[styles.cornerSuit, { color: SUIT_COLORS[suitIdx] }]}>{SUITS[suitIdx]}</Text>
              </View>

              {/* Center Watermark */}
              <View style={styles.centerWatermarkContainer}>
                <Text style={[styles.centerWatermark, { color: SUIT_COLORS[suitIdx] }]}>
                  {SUITS[suitIdx]}
                </Text>
              </View>

              {/* Main Center Value */}
              <Text style={[styles.cardValue, { color: SUIT_COLORS[suitIdx] }]}>{card}</Text>

              {/* Bottom-Right Corner Index (inverted) */}
              <View style={styles.cardCornerBottom}>
                <Text style={[styles.cornerValue, { color: SUIT_COLORS[suitIdx] }]}>{card}</Text>
                <Text style={[styles.cornerSuit, { color: SUIT_COLORS[suitIdx] }]}>{SUITS[suitIdx]}</Text>
              </View>
            </Pressable>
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
  useKeepAwake();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const navigation = useNavigation();
  const { user } = useUser();
  const { isSocketReady } = useAuthContext();
  const insets = useSafeAreaInsets();
  const { isMuted, setMuted } = useVoiceSettings();

  const [room, setRoom] = useState<Room | null>(null);
  const [players, setPlayers] = useState<RoomPlayer[]>([]);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [loading, setLoading] = useState(true);
  const [scoreModalVisible, setScoreModalVisible] = useState(false);
  const [completedWinnerId, setCompletedWinnerId] = useState<string | null>(null);
  const [isTrickTransitioning, setIsTrickTransitioning] = useState(false);
  const [bidInput, setBidInput] = useState("");
  const [submittingBid, setSubmittingBid] = useState(false);
  const [playingCard, setPlayingCard] = useState(false);
  const [beginningBidding, setBeginningBidding] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [showStaleBanner, setShowStaleBanner] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);

  const [emojiBursts, setEmojiBursts] = useState<{ id: string; char: string; startX: number; delay: number }[]>([]);

  const triggerEmojiBurst = useCallback((chars: string[]) => {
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

  const trickScale = useRef(new Animated.Value(1)).current;
  const trickOpacity = useRef(new Animated.Value(1)).current;

  // Premium animations: table entrance + continuous pulse for the active player
  const tableEntrance = useRef(new Animated.Value(0)).current;
  const activePulse = useRef(new Animated.Value(0)).current;
  // Depleting turn-clock bar (1 = full 60s remaining, 0 = time up)
  const turnBarAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(activePulse, { toValue: 1, duration: 1100, useNativeDriver: true }),
        Animated.timing(activePulse, { toValue: 0, duration: 1100, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [activePulse]);

  useEffect(() => {
    if (!loading && gameState) {
      tableEntrance.setValue(0);
      Animated.spring(tableEntrance, {
        toValue: 1,
        useNativeDriver: true,
        tension: 26,
        friction: 7,
      }).start();
    }
  }, [loading, gameState?.id, tableEntrance]);

  // Turn-clock bar: deplete from the time the current turn started (updated_at)
  // over the server's 60s window. Resets whenever the turn/state changes.
  const turnActive = gameState?.phase === "bidding" || gameState?.phase === "playing";
  useEffect(() => {
    turnBarAnim.stopAnimation();
    if (!turnActive || !gameState?.updated_at) {
      turnBarAnim.setValue(0);
      return;
    }
    const startedAt = new Date(gameState.updated_at).getTime();
    const elapsed = (Date.now() - startedAt) / 1000;
    const remaining = Math.max(0, TURN_SECONDS - elapsed);
    turnBarAnim.setValue(remaining / TURN_SECONDS);
    if (remaining > 0) {
      Animated.timing(turnBarAnim, {
        toValue: 0,
        duration: remaining * 1000,
        useNativeDriver: false,
      }).start();
    }
  }, [turnActive, gameState?.updated_at, gameState?.current_turn_seat, turnBarAnim]);

  useEffect(() => {
    if (completedWinnerId) {
      trickScale.setValue(1);
      trickOpacity.setValue(1);

      Animated.sequence([
        Animated.spring(trickScale, {
          toValue: 1.6,
          useNativeDriver: true,
          tension: 45,
          friction: 4,
        }),
        Animated.delay(900),
        Animated.timing(trickOpacity, {
          toValue: 0,
          duration: 500,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      trickScale.setValue(1);
      trickOpacity.setValue(1);
    }
  }, [completedWinnerId, trickScale, trickOpacity]);

  const myUserId = user?.id ?? "";

  const updateGameStateWithTrickDelay = useCallback((nextState: GameState) => {
    // If a trick animation is running, queue this state and process it after animation ends
    if (isTrickAnimatingRef.current) {
      nextStateQueueRef.current.push(nextState);
      return;
    }

    setGameState((prevState) => {
      if (!prevState) {
        if (nextState.phase === "finished") {
          router.replace(`/(home)/leaderboard/${id}`);
        }
        return nextState;
      }

      const prevTrick = prevState.current_trick || [];
      const nextTrick = nextState.current_trick || [];

      const prevTrickCompleted = prevTrick.length > 0 &&
        (prevTrick.length === players.length - 1 || prevTrick.length === players.length) &&
        nextTrick.length === 0;

      if (prevTrickCompleted) {
        setIsTrickTransitioning(true);
        isTrickAnimatingRef.current = true;

        let fullCompletedTrick = prevTrick;
        let winnerId = "";

        if (prevTrick.length === players.length) {
          const winner = prevTrick.reduce((highest, item) => (item.card > highest.card ? item : highest));
          winnerId = winner.clerk_user_id;
        } else {
          const lastPlayerSeat = prevState.current_turn_seat;
          const lastPlayer = players.find((p) => p.seat_order === lastPlayerSeat);

          let playedCard = 0;
          if (lastPlayer) {
            const prevHand = prevState.hands[lastPlayer.clerk_user_id] || [];
            const nextHand = nextState.hands[lastPlayer.clerk_user_id] || [];
            playedCard = prevHand.find((c) => !nextHand.includes(c)) || 0;
          }

          if (lastPlayer && playedCard > 0) {
            const lastPlayedCardObj = {
              clerk_user_id: lastPlayer.clerk_user_id,
              username: lastPlayer.username,
              seat_order: lastPlayer.seat_order,
              card: playedCard,
            };
            fullCompletedTrick = [...prevTrick, lastPlayedCardObj];
            const winner = fullCompletedTrick.reduce((highest, item) => (item.card > highest.card ? item : highest));
            winnerId = winner.clerk_user_id;
          }
        }

        if (winnerId) {
          setCompletedWinnerId(winnerId);

          setTimeout(() => {
            setCompletedWinnerId(null);
            setIsTrickTransitioning(false);
            isTrickAnimatingRef.current = false;

            // Apply the state that cleared the trick
            setGameState(nextState);
            if (nextState.phase === "finished") {
              router.replace(`/(home)/leaderboard/${id}`);
            }

            // Drain queued states that arrived during the animation, in order
            const queue = [...nextStateQueueRef.current];
            nextStateQueueRef.current = [];
            queue.forEach((qs) => updateGameStateWithTrickDelay(qs));
          }, 2500);

          return {
            ...nextState,
            current_trick: fullCompletedTrick,
          };
        }
      }

      if (nextState.phase === "finished") {
        router.replace(`/(home)/leaderboard/${id}`);
      }

      return nextState;
    });
  }, [players, id, router]);

  const handleSetGameState = useCallback((nextState: GameState) => {
    lastUpdateRef.current = Date.now();
    setShowStaleBanner(false);
    updateGameStateWithTrickDelay(nextState);
  }, [updateGameStateWithTrickDelay]);

  const fetchGame = useCallback(async () => {
    if (!id) return false;
    try {
      const [roomData, gameData] = await Promise.all([
        apiFetch<{ room: Room; players: RoomPlayer[] }>(`/rooms/${id}`),
        apiFetch<{ game_state: GameState | null; players: RoomPlayer[] }>(`/game/${id}`),
      ]);

      setRoom(roomData.room);
      setPlayers(gameData.players);
      if (gameData.game_state) {
        handleSetGameState(gameData.game_state);
        return true;
      }
      return false;
    } catch (e) {
      console.error("fetchGame error:", e);
      return false;
    } finally {
      setLoading(false);
    }
  }, [id, router]);

  const syncGame = useCallback(async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    try { await fetchGame(); } finally { setIsSyncing(false); }
  }, [isSyncing, fetchGame]);

  useEffect(() => {
    fetchGame();
  }, [fetchGame]);

  useEffect(() => {
    if (loading || gameState || !id) return;
    const interval = setInterval(async () => {
      const found = await fetchGame();
      if (found) clearInterval(interval);
    }, 1500);
    return () => clearInterval(interval);
  }, [loading, gameState, id, fetchGame]);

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

  useEffect(() => {
    if (!gameState?.waiting_for_player) {
      setCountdown(null);
      return;
    }
    const deadline = new Date(gameState.waiting_for_player.rejoin_deadline).getTime();
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setCountdown(remaining);
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [gameState?.waiting_for_player]);

  const [quitModalVisible, setQuitModalVisible] = useState(false);
  const [quitAction, setQuitAction] = useState<any>(null);

  useEffect(() => {
    const unsubscribe = navigation.addListener("beforeRemove", (e) => {
      if (!gameState || gameState.phase === "finished") {
        return;
      }

      e.preventDefault();
      setQuitAction(e.data.action);
      setQuitModalVisible(true);
    });

    return unsubscribe;
  }, [navigation, gameState]);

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
  const lastUpdateRef = useRef<number>(Date.now());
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
      setPlayers(payload as RoomPlayer[]);
    },
  });

  useGameVoice(gameState, players, myUserId, room);

  const shuffleAndDeal = async () => {
    if (!id) return;
    setBeginningBidding(true);
    try {
      const data = await apiFetch<{ game_state: GameState }>(`/game/${id}/shuffle-deal`, { method: "POST" });
      handleSetGameState(data.game_state);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (e) {
      Alert.alert("Error", e instanceof ApiError ? e.message : "Failed to shuffle cards");
    } finally {
      setBeginningBidding(false);
    }
  };

  const [startingNextRound, setStartingNextRound] = useState(false);
  const startNextRound = async () => {
    if (!id) return;
    setStartingNextRound(true);
    try {
      const data = await apiFetch<{ game_state: GameState }>(`/game/${id}/next-round`, { method: "POST" });
      handleSetGameState(data.game_state);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (e) {
      Alert.alert("Error", e instanceof ApiError ? e.message : "Failed to start next round");
    } finally {
      setStartingNextRound(false);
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
      Alert.alert("Error", e instanceof ApiError ? e.message : "Failed to submit bid");
    } finally {
      setSubmittingBid(false);
    }
  };

  const playCard = async (card: number) => {
    if (!id || playingCard || isTrickTransitioning || !gameState) return;
Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    // Save previous state for reverting in case of failure
    const prevState = gameState;

    const currentUserId = user?.id ?? "";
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
    setGameState((prev) => {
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
      // Revert to previous state on failure
      setGameState(prevState);
      Alert.alert("Error", e instanceof ApiError ? e.message : "Failed to play card");
    } finally {
      setPlayingCard(false);
    }
  };

  if (loading || !isSocketReady || !gameState) {
    return (
      <View style={styles.center}>
        <LinearGradient colors={[colors.light.gradientStart, colors.light.gradientMid, colors.light.gradientEnd]} style={StyleSheet.absoluteFill} />
        <ActivityIndicator color={colors.light.gold} size="large" />
        <Text style={styles.loadingText}>Loading game...</Text>
      </View>
    );
  }

  const myPlayer = players.find((p) => p.clerk_user_id === myUserId);
  const myHand = sortHand(gameState.hands[myUserId] ?? []);
  const isMyTurn = myPlayer?.seat_order === gameState.current_turn_seat;
  const hasBid = gameState.bids[myUserId] !== null && gameState.bids[myUserId] !== undefined;
  const myCollected = gameState.tricks_collected[myUserId] ?? 0;
  const myScore = gameState.scores[myUserId] ?? 0;
  const isDealer = myPlayer?.seat_order === gameState.dealer_seat;
  const currentTurnPlayer = players.find((p) => p.seat_order === gameState.current_turn_seat);
  const dealerPlayer = players.find((p) => p.seat_order === gameState.dealer_seat);
  const showHandPanel = gameState.phase === "dealing" || gameState.phase === "bidding" || gameState.phase === "playing";

  const getStatusText = () => {
    if (gameState.phase === "dealing") {
      return `${dealerPlayer?.username ?? "Dealer"} is dealing the cards...`;
    }
    if (gameState.phase === "bidding") {
      if (isMyTurn && !hasBid) {
        return "Your turn! Place your bid below.";
      }
      return `Waiting for ${currentTurnPlayer?.username ?? "next player"} to place their bid...`;
    }
    if (gameState.phase === "playing") {
      const lastPlay = gameState.current_trick[gameState.current_trick.length - 1];
      if (lastPlay) {
        const turnText = isMyTurn
          ? "Your turn! Play a card."
          : `Waiting for ${currentTurnPlayer?.username ?? "next player"}...`;
        return `${lastPlay.username} threw Card ${lastPlay.card}. ${turnText}`;
      } else {
        if (isMyTurn) {
          return "New trick started! You lead — play a card.";
        }
        return `New trick started! Waiting for ${currentTurnPlayer?.username ?? "next player"} to lead...`;
      }
    }
    if (gameState.phase === "scoring") {
      return `Round ${gameState.current_round} ended. Reviewing scores...`;
    }
    return "";
  };

  const entranceScale = tableEntrance.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1] });
  const pulseGlowOpacity = activePulse.interpolate({ inputRange: [0, 1], outputRange: [0.25, 0.85] });
  const pulseGlowScale = activePulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] });
  const turnBarWidth = turnBarAnim.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] });
  const turnBarColor = turnBarAnim.interpolate({
    inputRange: [0, 0.17, 0.5, 1],
    outputRange: ["#EF4444", "#EF4444", "#F59E0B", "#2DD4A8"],
  });
  const bannerPlayer = gameState.phase === "dealing" ? dealerPlayer : currentTurnPlayer;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={[styles.container, { paddingTop: insets.top + (Platform.OS === "web" ? 67 : 0) }]}
    >
      <LinearGradient colors={[colors.light.gradientStart, colors.light.gradientMid, colors.light.gradientEnd]} style={StyleSheet.absoluteFill} />
      {/* Ambient top spotlight for premium depth */}
      <LinearGradient
        colors={["rgba(212,168,75,0.10)", "rgba(212,168,75,0.0)"]}
        style={styles.ambientSpotlight}
        pointerEvents="none"
      />

      <View style={styles.topBar}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [styles.iconBtn, styles.exitBtn, pressed && { opacity: 0.7 }]}
        >
          <Ionicons name="close" size={18} color={colors.light.destructive} />
        </Pressable>

        <View style={styles.topCenter}>
          <LinearGradient
            colors={["#F6E09E", "#C99A3C"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.roundPill}
          >
            <Ionicons name="albums" size={11} color="#3A2A08" />
            <Text style={styles.roundPillText}>ROUND {gameState.current_round}/{room?.total_rounds}</Text>
          </LinearGradient>
          
        </View>

        <View style={styles.topBarRight}>
          <Pressable
            onPress={syncGame}
            disabled={isSyncing}
            style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.7 }, isSyncing && { opacity: 0.5 }]}
          >
            {isSyncing
              ? <ActivityIndicator size={14} color={colors.light.gold} />
              : <Ionicons name="refresh" size={16} color={colors.light.gold} />}
          </Pressable>
          <Pressable
            onPress={() => setMuted(!isMuted)}
            style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.8 }]}
          >
            <Ionicons
              name={isMuted ? "volume-mute" : "volume-high"}
              size={16}
              color={isMuted ? colors.light.mutedForeground : colors.light.gold}
            />
          </Pressable>
          <Pressable
            onPress={() => setScoreModalVisible(true)}
            style={({ pressed }) => [styles.scoresBtn, pressed && { opacity: 0.8 }]}
          >
            <Ionicons name="trophy" size={15} color={colors.light.gold} />
          </Pressable>
        </View>
      </View>

      {/* Turn indicator banner */}
      <View
        style={[
          styles.turnBanner,
          gameState.phase === "playing" && styles.turnBannerPlaying,
          gameState.phase === "dealing" && styles.turnBannerDealing,
        ]}
      >
        {bannerPlayer && (
          <View style={styles.turnAvatarWrap}>
            {bannerPlayer.avatar_url ? (
              <Image source={{ uri: bannerPlayer.avatar_url }} style={styles.turnAvatar} />
            ) : (
              <View style={[styles.turnAvatar, styles.turnAvatarPlaceholder]}>
                <Text style={styles.turnAvatarText}>{bannerPlayer.username.charAt(0).toUpperCase()}</Text>
              </View>
            )}
          </View>
        )}
        <Text style={styles.turnStatusText} numberOfLines={2}>
          {getStatusText()}
        </Text>
      </View>

      {/* Stale state banner — appears when it's your turn and no update received for 20s */}
      {showStaleBanner && (
        <Pressable
          onPress={() => { setShowStaleBanner(false); syncGame(); }}
          style={styles.staleBanner}
        >
          <Ionicons name="warning-outline" size={14} color="#F59E0B" />
          <Text style={styles.staleBannerText}>Game may be out of sync — tap to refresh</Text>
          <Ionicons name="refresh-outline" size={14} color="#F59E0B" />
        </Pressable>
      )}

      {/* Central felt table area */}
      <View style={styles.tableArea}>
        <Animated.View style={[styles.tableContainer, { opacity: tableEntrance, transform: [{ perspective: 900 }, { scale: entranceScale }] }]}>
          {/* Soft ambient glow that makes the table feel lit */}
          <View style={styles.tableAmbientGlow} pointerEvents="none" />
          {/* Drop shadow disc beneath the table for a floating 3D feel */}
          <View style={styles.tableDropShadow} pointerEvents="none" />
          {/* Metallic gold rim */}
          <LinearGradient
            colors={["#F4DD97", "#C79A3F", "#7C561F"]}
            start={{ x: 0.15, y: 0 }}
            end={{ x: 0.85, y: 1 }}
            style={styles.tableRim}
          />
          {/* Inner felt surface (domed top→bottom) */}
          <LinearGradient
            colors={["#1F7A52", "#13593A", "#0A3221"]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={styles.tableFelt}
          />
          {/* Recessed edge shadow ring */}
          <View style={styles.tableInnerShadow} pointerEvents="none" />
          {/* Classic gold betting line */}
          <View style={styles.tableBettingLine} pointerEvents="none" />
          {/* Center highlight */}
          <View style={styles.tableCenterGlow} pointerEvents="none" />

          {/* Central phase status text inside the round table */}
          {completedWinnerId ? (
            <View style={styles.tableCenterDealing}>
              <Text style={{ fontSize: 26, marginBottom: 2 }}>🏆</Text>
              <Text style={[styles.tableCenterText, { color: colors.light.gold }]}>
                {completedWinnerId === myUserId ? "You Win!" : `${players.find(pl => pl.clerk_user_id === completedWinnerId)?.username ?? "Winner"} wins!`}
              </Text>
            </View>
          ) : gameState.phase === "dealing" ? (
            <View style={styles.tableCenterDealing}>
              <Text style={styles.tableCenterEmoji}>🃏</Text>
              <Text style={styles.tableCenterText}>Dealing</Text>
            </View>
          ) : gameState.phase === "bidding" ? (
            <View style={styles.tableCenterDealing}>
              <Text style={styles.tableCenterEmoji}>🤔</Text>
              <Text style={styles.tableCenterText}>Bidding</Text>
            </View>
          ) : gameState.phase === "playing" && gameState.current_trick.length === 0 ? (
            <View style={styles.tableCenterDealing}>
              <Text style={styles.tableCenterEmoji}>🃏</Text>
              <Text style={styles.tableCenterText}>Play Card</Text>
            </View>
          ) : null}

          {/* Render players dynamically positioned around the round table */}
          {players.map((p) => {
            const total = players.length;
            const myPlayerSeat = myPlayer?.seat_order ?? 0;
            
            // Calculate relative index starting from me (index 0)
            const relativeIndex = (p.seat_order - myPlayerSeat + total) % total;
            
            // angleDeg: 90 is bottom (South). Stepping clockwise (90 + relIndex * 360 / total)
            const angleDeg = 90 + (relativeIndex * 360) / total;
            const angleRad = (angleDeg * Math.PI) / 180;
            
            // Center of table is (170, 170)
            // Player slot positioned at radius 120
            const left = 170 + 120 * Math.cos(angleRad) - 40; // width=80 -> offset 40
            const top = 170 + 120 * Math.sin(angleRad) - 37.5; // height=75 -> offset 37.5
            
            // Played card positioned at radius 55
            const cardLeft = 170 + 55 * Math.cos(angleRad) - 21; // width=42 -> offset 21
            const cardTop = 170 + 55 * Math.sin(angleRad) - 29; // height=58 -> offset 29

            const isActive = p.seat_order === gameState.current_turn_seat && gameState.phase !== "dealing";
            const isMe = p.clerk_user_id === myUserId;
            const isPlayerDealer = p.seat_order === gameState.dealer_seat;
            const playerBid = gameState.bids[p.clerk_user_id];
            const playerCollected = gameState.tricks_collected[p.clerk_user_id] ?? 0;
            
            // Check if this player has played a card in the current trick
            const playedCardObj = gameState.current_trick.find((tc) => tc.clerk_user_id === p.clerk_user_id);

            return (
              <React.Fragment key={p.id}>
                {/* Played Card */}
                {gameState.phase === "playing" && playedCardObj && (() => {
                  const suits = ["♠", "♥", "♣", "♦"];
                  const suitColors = ["#111827", "#EF4444", "#111827", "#EF4444"];
                  const suitIdx = playedCardObj.card % 4;
                  return (
                    <Animated.View 
                      style={[
                        styles.tablePlayedCard, 
                        { 
                          left: cardLeft, 
                          top: cardTop,
                          transform: [
                            { scale: completedWinnerId === p.clerk_user_id ? trickScale : 1 }
                          ],
                          opacity: completedWinnerId ? trickOpacity : 1
                        },
                        completedWinnerId === p.clerk_user_id && styles.tablePlayedCardWinning
                      ]}
                    >
                      <LinearGradient
                        colors={["#FFFFFF", "#F3EFE0"]}
                        style={StyleSheet.absoluteFillObject}
                      />

                      {/* Small suit watermark in center */}
                      <View style={styles.tableCardCenterWatermarkContainer}>
                        <Text style={[styles.tableCardCenterWatermark, { color: suitColors[suitIdx] }]}>
                          {suits[suitIdx]}
                        </Text>
                      </View>

                      <Text style={[styles.tablePlayedCardValue, { color: "#111827" }]}>
                        {playedCardObj.card}
                      </Text>

                      {completedWinnerId === p.clerk_user_id && (
                        <View style={styles.winningCardCrown}>
                          <Ionicons name="trophy" size={10} color="#FFFFFF" />
                        </View>
                      )}
                    </Animated.View>
                  );
                })()}

                {/* Pulsing glow ring behind the active player */}
                {isActive && (
                  <Animated.View
                    pointerEvents="none"
                    style={[
                      styles.playerSlotPulse,
                      { left: left - 6, top: top - 6, opacity: pulseGlowOpacity, transform: [{ scale: pulseGlowScale }] },
                    ]}
                  />
                )}

                {/* Player Slot Info */}
                <View
                  style={[
                    styles.playerSlot,
                    isMe && styles.playerSlotMe,
                    isActive && styles.playerSlotActive,
                    { left, top }
                  ]}
                >
                  <View style={styles.playerSlotAvatarContainer}>
                    {p.avatar_url ? (
                      <Image source={{ uri: p.avatar_url }} style={styles.playerSlotAvatar} />
                    ) : (
                      <View style={[styles.playerSlotAvatar, styles.playerSlotAvatarPlaceholder]}>
                        <Text style={styles.avatarPlaceholderText}>
                          {p.username.charAt(0).toUpperCase()}
                        </Text>
                      </View>
                    )}
                    {isPlayerDealer && (
                      <View style={styles.slotDealerDot}>
                        <Text style={styles.slotDealerDotText}>D</Text>
                      </View>
                    )}
                  </View>
                  <View style={styles.playerSlotInfo}>
                    <Text style={styles.playerSlotName} numberOfLines={1}>
                      {isMe ? "You" : p.username}
                    </Text>
                    {gameState.phase !== "dealing" && (
                      <Text style={styles.playerSlotPoints}>
                        {gameState.phase === "bidding" && !gameState.bids_revealed
                          ? (playerBid !== null ? "✓" : "…")
                          : `B:${playerBid ?? "—"} W:${playerCollected}`}
                      </Text>
                    )}
                  </View>
                </View>
              </React.Fragment>
            );
          })}
        </Animated.View>
      </View>

      {/* Hand panel */}
      {showHandPanel && (
        <View style={[styles.handPanel, isMyTurn && gameState.phase === "playing" && styles.handPanelGlow, { paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 12) }]}>
          {turnActive && (
            <View style={styles.turnTimerTrack}>
              <Animated.View style={[styles.turnTimerFill, { width: turnBarWidth, backgroundColor: turnBarColor }]} />
            </View>
          )}
          <View style={styles.handHeader}>
            <View style={styles.handTitleWrap}>
              <Ionicons name="albums" size={14} color={colors.light.gold} />
              <Text style={styles.handTitle}>Your Hand</Text>
              <View style={styles.handCountChip}>
                <Text style={styles.handCountText}>{myHand.length}</Text>
              </View>
            </View>
            {gameState.phase !== "dealing" && (
              <View style={styles.statPillRow}>
                <View style={styles.statPill}>
                  <Text style={styles.statPillLabel}>BID</Text>
                  <Text style={styles.statPillValue}>{gameState.bids[myUserId] !== null ? gameState.bids[myUserId] : "—"}</Text>
                </View>
                <View style={[styles.statPill, styles.statPillWon]}>
                  <Text style={styles.statPillLabel}>WON</Text>
                  <Text style={[styles.statPillValue, { color: colors.light.win }]}>{myCollected}</Text>
                </View>
              </View>
            )}
          </View>
          <HandCards hand={myHand} onPlayCard={playCard} playable={gameState.phase === "playing" && isMyTurn && !isTrickTransitioning} playingCard={playingCard} />
        </View>
      )}

      {gameState.phase === "dealing" && isDealer && (
        <View style={[styles.actionPanel, { paddingBottom: insets.bottom + 12 }]}>
          <Pressable onPress={shuffleAndDeal} disabled={beginningBidding} style={[styles.primaryBtn, beginningBidding && styles.primaryBtnDisabled]}>
            {beginningBidding ? <ActivityIndicator color={colors.light.background} size="small" /> : (
              <><Ionicons name="shuffle" size={20} color={colors.light.background} /><Text style={styles.primaryBtnText}>Shuffle Cards</Text></>
            )}
          </Pressable>
        </View>
      )}

      {gameState.phase === "dealing" && !isDealer && (
        <View style={[styles.actionPanel, { paddingBottom: insets.bottom + 12 }]}>
          <Text style={styles.waitingText}>Waiting for {dealerPlayer?.username ?? "dealer"} to shuffle the cards...</Text>
        </View>
      )}

      {gameState.phase === "bidding" && isMyTurn && !hasBid && (
        <View style={[styles.actionPanel, { paddingBottom: insets.bottom + 12 }]}>
          <Text style={styles.actionTitle}>Your turn to bid</Text>
          <View style={styles.bidRow}>
            <TextInput style={styles.bidInput} value={bidInput} onChangeText={setBidInput} keyboardType="number-pad" placeholder="0" placeholderTextColor={colors.light.mutedForeground} />
            <Pressable onPress={submitBid} disabled={submittingBid || !bidInput} style={[styles.bidBtn, (!bidInput || submittingBid) && styles.bidBtnDisabled]}>
              {submittingBid ? <ActivityIndicator color={colors.light.background} size="small" /> : <Text style={styles.bidBtnText}>Lock In</Text>}
            </Pressable>
          </View>
        </View>
      )}

      {gameState.phase === "bidding" && !isMyTurn && !hasBid && (
        <View style={[styles.actionPanel, { paddingBottom: insets.bottom + 12 }]}>
          <Text style={styles.waitingText}>Waiting for {currentTurnPlayer?.username ?? "next player"} to bid...</Text>
        </View>
      )}

      {gameState.phase === "bidding" && hasBid && !gameState.bids_revealed && (
        <View style={[styles.actionPanel, { paddingBottom: insets.bottom + 12 }]}>
          <Text style={styles.waitingText}>Bid locked in. Waiting for remaining players...</Text>
        </View>
      )}

      {gameState.phase === "playing" && isMyTurn && (
        <View style={[styles.actionPanel, { paddingBottom: insets.bottom + 12 }]}>
          <Text style={styles.yourTurnText}>Your turn — tap a card to play</Text>
        </View>
      )}

      {gameState.waiting_for_player && (
        <View style={[StyleSheet.absoluteFill, styles.waitingOverlay]}>
          <View style={styles.waitingCard}>
            <Text style={styles.waitingEmoji}>⏳</Text>
            <Text style={styles.waitingTitle}>Waiting for {gameState.waiting_for_player.username}</Text>
            <Text style={styles.waitingSubtitle}>They have {countdown ?? "..."} seconds to rejoin</Text>
            {countdown !== null && (
              <View style={styles.countdownBar}>
                <View style={[styles.countdownFill, { width: `${(countdown / 120) * 100}%` as any }]} />
              </View>
            )}
            <Text style={styles.waitingHint}>Game will continue automatically if they don't return</Text>
          </View>
        </View>
      )}

      {gameState.phase === "scoring" && (
        <View style={[StyleSheet.absoluteFill, styles.scoringOverlay, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20 }]}>
          <View style={styles.scoringSheet}>
            <Text style={styles.scoringTitle}>Round {gameState.current_round} Results</Text>
            
            <View style={styles.scoringTable}>
              <View style={styles.scoringHeaderRow}>
                <Text style={[styles.scoringHeaderCell, { flex: 2 }]}>Player</Text>
                <Text style={styles.scoringHeaderCell}>Bid</Text>
                <Text style={styles.scoringHeaderCell}>Won</Text>
                <Text style={styles.scoringHeaderCell}>Pts</Text>
              </View>
              {players.map(p => {
                const bid = gameState.bids[p.clerk_user_id] ?? 0;
                const won = gameState.tricks_collected[p.clerk_user_id] ?? 0;
                const pts = won >= bid ? bid : 0;
                return (
                  <View key={p.id} style={styles.scoringRow}>
                    <Text style={[styles.scoringCell, { flex: 2, fontWeight: "600" }]} numberOfLines={1}>{p.username}</Text>
                    <Text style={styles.scoringCell}>{bid}</Text>
                    <Text style={styles.scoringCell}>{won}</Text>
                    <Text style={[styles.scoringCell, { fontWeight: "700", color: pts > 0 ? colors.light.win : colors.light.mutedForeground }]}>+{pts}</Text>
                  </View>
                );
              })}
            </View>

            {room?.creator_id === myUserId ? (
              <Pressable onPress={startNextRound} disabled={startingNextRound} style={[styles.primaryBtn, { marginTop: 20 }, startingNextRound && styles.primaryBtnDisabled]}>
                {startingNextRound ? <ActivityIndicator color={colors.light.background} size="small" /> : <Text style={styles.primaryBtnText}>Start Next Round</Text>}
              </Pressable>
            ) : (
              <Text style={[styles.waitingText, { marginTop: 20 }]}>Waiting for Host to start next round...</Text>
            )}
          </View>
        </View>
      )}

      <Modal
        transparent
        visible={scoreModalVisible}
        animationType="fade"
        onRequestClose={() => setScoreModalVisible(false)}
      >
        <BlurView intensity={30} style={StyleSheet.absoluteFill} tint="dark">
          <View style={styles.modalOverlay}>
            <View style={styles.scoreModalCard}>
              <View style={styles.scoreModalHeader}>
                <Ionicons name="trophy" size={28} color={colors.light.gold} />
                <Text style={styles.scoreModalTitle}>Total Scores</Text>
              </View>

              <View style={styles.scoreModalTable}>
                <View style={styles.scoreModalHeaderRow}>
                  <Text style={[styles.scoreModalHeaderCell, { flex: 2, textAlign: "left" }]}>Player</Text>
                  <Text style={styles.scoreModalHeaderCell}>Seat</Text>
                  <Text style={[styles.scoreModalHeaderCell, { textAlign: "right" }]}>Score</Text>
                </View>
                {[...players]
                  .sort((a, b) => {
                    const scoreA = gameState.scores[a.clerk_user_id] ?? 0;
                    const scoreB = gameState.scores[b.clerk_user_id] ?? 0;
                    return scoreB - scoreA;
                  })
                  .map((p) => {
                    const score = gameState.scores[p.clerk_user_id] ?? 0;
                    const isMe = p.clerk_user_id === myUserId;
                    return (
                      <View key={p.id} style={[styles.scoreModalRow, isMe && styles.scoreModalRowMe]}>
                        <View style={{ flex: 2, flexDirection: "row", alignItems: "center", gap: 6 }}>
                          {p.avatar_url ? (
                            <Image source={{ uri: p.avatar_url }} style={styles.scoreModalAvatar} />
                          ) : (
                            <View style={styles.scoreModalAvatarPlaceholder}>
                              <Text style={styles.scoreModalAvatarText}>{p.username.charAt(0).toUpperCase()}</Text>
                            </View>
                          )}
                          <Text style={[styles.scoreModalCellText, { textAlign: "left" }, isMe && { fontWeight: "700", color: colors.light.gold }]} numberOfLines={1}>
                            {isMe ? "You" : p.username}
                          </Text>
                        </View>
                        <Text style={styles.scoreModalCellText}>{p.seat_order}</Text>
                        <Text style={[styles.scoreModalCellText, { fontWeight: "700", color: colors.light.gold, textAlign: "right" }]}>{score} pts</Text>
                      </View>
                    );
                  })}
              </View>

              <Pressable
                onPress={() => setScoreModalVisible(false)}
                style={({ pressed }) => [
                  styles.scoreModalCloseBtn,
                  pressed && { opacity: 0.8 },
                ]}
              >
                <Text style={styles.scoreModalCloseText}>Close</Text>
              </Pressable>
            </View>
          </View>
        </BlurView>
      </Modal>

      <Modal
        transparent
        visible={quitModalVisible}
        animationType="fade"
        onRequestClose={() => {
          setQuitModalVisible(false);
          setQuitAction(null);
        }}
      >
        <BlurView intensity={30} style={StyleSheet.absoluteFill} tint="dark">
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeaderIcon}>
                <Ionicons name="warning" size={32} color={colors.light.destructive} />
              </View>

              <Text style={styles.modalTitle}>Quit Game?</Text>
              <Text style={styles.modalDescription}>
                Are you sure you want to quit? Leaving now will remove you from this game session and interrupt the match.
              </Text>

              <View style={styles.modalButtonRow}>
                <Pressable
                  onPress={() => {
                    setQuitModalVisible(false);
                    setQuitAction(null);
                  }}
                  style={({ pressed }) => [
                    styles.modalCancelBtn,
                    pressed && styles.modalBtnPressed
                  ]}
                >
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </Pressable>

                <Pressable
                  onPress={confirmQuit}
                  style={({ pressed }) => [
                    styles.modalConfirmBtn,
                    pressed && styles.modalBtnPressed
                  ]}
                >
                  <Text style={styles.modalConfirmText}>Quit</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </BlurView>
      </Modal>

      {emojiBursts.map((e) => (
        <FloatingEmoji key={e.id} char={e.char} startX={e.startX} delay={e.delay} />
      ))}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.light.background },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  loadingText: { fontSize: 14, color: colors.light.mutedForeground, fontFamily: "Inter_400Regular" },

  // Top Bar
  topBar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 14, paddingVertical: 10, gap: 8 },
  topBarRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  iconBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.06)", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(255,255,255,0.12)" },
  exitBtn: { borderColor: "rgba(239,68,68,0.45)", backgroundColor: "rgba(239,68,68,0.1)" },
  scoresBtn: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: colors.light.goldGlow, borderWidth: 1, borderColor: "rgba(212,168,75,0.5)" },

  topCenter: { flex: 1, alignItems: "center", gap: 5 },
  roundPill: {
    flexDirection: "row", alignItems: "center", gap: 5,
    paddingHorizontal: 12, paddingVertical: 5, borderRadius: 12,
    shadowColor: colors.light.gold, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.4, shadowRadius: 6, elevation: 4,
  },
  roundPillText: { fontSize: 12, fontWeight: "800", color: "#3A2A08", fontFamily: "Inter_800ExtraBold", letterSpacing: 0.6 },
  phaseChip: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 9, backgroundColor: colors.light.goldGlow, borderWidth: 1, borderColor: "rgba(212,168,75,0.35)" },
  phaseChipPlaying: { backgroundColor: colors.light.emeraldGlow, borderColor: `${colors.light.accent}55` },
  phaseChipDealing: { backgroundColor: colors.light.purpleGlow, borderColor: `${colors.light.purple}55` },
  phaseDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.light.gold },
  phaseChipText: { fontSize: 9.5, fontWeight: "700", color: colors.light.foreground, fontFamily: "Inter_700Bold", textTransform: "uppercase", letterSpacing: 0.6 },

  staleBanner: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: "rgba(245, 158, 11, 0.15)", marginHorizontal: 14, marginTop: 8, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 8, borderWidth: 1, borderColor: "rgba(245, 158, 11, 0.3)" },
  staleBannerText: { fontSize: 12, fontWeight: "600", color: "#F59E0B", fontFamily: "Inter_600SemiBold", flex: 1, textAlign: "center" },

  // Turn indicator banner
  turnBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginHorizontal: 14,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 14,
    backgroundColor: "rgba(20,24,41,0.92)",
    borderWidth: 1,
    borderColor: "rgba(212,168,75,0.35)",
  },
  turnBannerPlaying: { borderColor: `${colors.light.accent}55` },
  turnBannerDealing: { borderColor: `${colors.light.purple}55` },
  turnAvatarWrap: { width: 32, height: 32 },
  turnAvatar: { width: 32, height: 32, borderRadius: 16, borderWidth: 1.5, borderColor: "rgba(244,221,151,0.6)" },
  turnAvatarPlaceholder: { backgroundColor: colors.light.secondary, alignItems: "center", justifyContent: "center" },
  turnAvatarText: { fontSize: 13, fontWeight: "800", color: colors.light.foreground, fontFamily: "Inter_800ExtraBold" },
  turnStatusText: { flex: 1, fontSize: 13, fontWeight: "600", color: "#FFFFFF", fontFamily: "Inter_600SemiBold", lineHeight: 17 },

  ambientSpotlight: {
    position: "absolute",
    top: 0, left: 0, right: 0,
    height: 260,
  },

  // Central Table REDESIGN
  tableArea: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "transparent",
  },
  tableContainer: {
    width: 340,
    height: 340,
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
  },
  // 3D premium felt table — concentric layers centered at (170,170)
  tableAmbientGlow: {
    position: "absolute",
    width: 300, height: 300, borderRadius: 150,
    top: 20, left: 20,
    backgroundColor: "rgba(212,168,75,0.05)",
    shadowColor: colors.light.gold,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 45,
  },
  tableDropShadow: {
    position: "absolute",
    width: 244, height: 244, borderRadius: 122,
    top: 58, left: 48,
    backgroundColor: "rgba(0,0,0,0.5)",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.6,
    shadowRadius: 22,
    elevation: 10,
  },
  tableRim: {
    position: "absolute",
    width: 240, height: 240, borderRadius: 120,
    top: 50, left: 50,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 14,
    elevation: 12,
  },
  tableFelt: {
    position: "absolute",
    width: 208, height: 208, borderRadius: 104,
    top: 66, left: 66,
  },
  tableInnerShadow: {
    position: "absolute",
    width: 208, height: 208, borderRadius: 104,
    top: 66, left: 66,
    borderWidth: 13,
    borderColor: "rgba(0,0,0,0.28)",
  },
  tableBettingLine: {
    position: "absolute",
    width: 184, height: 184, borderRadius: 92,
    top: 78, left: 78,
    borderWidth: 1.5,
    borderColor: "rgba(244,221,151,0.28)",
  },
  tableCenterGlow: {
    position: "absolute",
    width: 130, height: 130, borderRadius: 65,
    top: 105, left: 105,
    backgroundColor: "rgba(255,255,255,0.05)",
  },
  tableCenterDealing: {
    position: "absolute",
    top: 110,
    left: 110,
    width: 120,
    height: 120,
    alignItems: "center",
    justifyContent: "center",
  },
  tableCenterEmoji: {
    fontSize: 24,
  },
  tableCenterText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#6EAB8B",
    textTransform: "uppercase",
    letterSpacing: 1.5,
    textAlign: "center",
    marginTop: 2,
  },
  tablePlayedCard: {
    position: "absolute",
    width: 44,
    height: 60,
    backgroundColor: "#FFFFFF",
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 8,
    elevation: 9,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.9)",
    overflow: "hidden",
  },
  tableCardCenterWatermarkContainer: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: "center",
    justifyContent: "center",
    opacity: 0.08,
  },
  tableCardCenterWatermark: {
    fontSize: 30,
  },
  tablePlayedCardValue: {
    fontSize: 18,
    fontWeight: "800",
    color: "#111827",
    fontFamily: "Inter_800ExtraBold",
  },
  tablePlayedCardWinning: {
    borderColor: colors.light.gold,
    borderWidth: 2.5,
    shadowColor: colors.light.gold,
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 8,
  },
  winningCardCrown: {
    position: "absolute",
    top: -8,
    right: -8,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.light.gold,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
  },

  // Player Slot Info
  playerSlotPulse: {
    position: "absolute",
    width: 92,
    height: 87,
    borderRadius: 18,
    backgroundColor: "transparent",
    borderWidth: 2,
    borderColor: colors.light.gold,
    shadowColor: colors.light.gold,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 12,
    elevation: 6,
  },
  playerSlot: {
    position: "absolute",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    width: 80,
    height: 75,
    backgroundColor: "rgba(20, 24, 41, 0.92)",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    padding: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 6,
  },
  playerSlotActive: {
    borderColor: colors.light.gold,
    backgroundColor: "rgba(212, 168, 75, 0.22)",
    borderWidth: 1.5,
  },
  playerSlotMe: {
    backgroundColor: "rgba(45, 212, 168, 0.16)",
    borderColor: "rgba(45, 212, 168, 0.4)",
  },
  playerSlotAvatarContainer: {
    position: "relative",
    width: 32,
    height: 32,
    marginBottom: 4,
  },
  playerSlotAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "rgba(244,221,151,0.55)",
  },
  playerSlotAvatarPlaceholder: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.light.secondary,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "rgba(244,221,151,0.45)",
  },
  avatarPlaceholderText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.light.foreground,
  },
  slotDealerDot: {
    position: "absolute",
    bottom: -2,
    right: -2,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.light.gold,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.light.card,
  },
  slotDealerDotText: {
    fontSize: 7,
    fontWeight: "700",
    color: colors.light.background,
  },
  playerSlotInfo: {
    alignItems: "center",
    width: "100%",
  },
  playerSlotName: {
    fontSize: 9,
    fontWeight: "700",
    color: "#FFFFFF",
    textAlign: "center",
  },
  playerSlotPoints: {
    fontSize: 8,
    fontWeight: "600",
    color: colors.light.gold,
    textAlign: "center",
    marginTop: 1,
  },

  // Scores Modal Styles
  scoreModalCard: {
    backgroundColor: colors.light.card,
    borderRadius: 24,
    padding: 24,
    width: "100%",
    maxWidth: 320,
    borderWidth: 1,
    borderColor: colors.light.border,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 10,
  },
  scoreModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginBottom: 20,
  },
  scoreModalTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.light.foreground,
    fontFamily: "Inter_700Bold",
  },
  scoreModalTable: {
    gap: 8,
    marginBottom: 20,
  },
  scoreModalHeaderRow: {
    flexDirection: "row",
    paddingHorizontal: 8,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.light.border,
  },
  scoreModalHeaderCell: {
    flex: 1,
    fontSize: 11,
    fontWeight: "600",
    color: colors.light.mutedForeground,
    fontFamily: "Inter_600SemiBold",
    textAlign: "center",
  },
  scoreModalRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.light.background,
    borderRadius: 12,
    padding: 8,
    borderWidth: 1,
    borderColor: colors.light.border,
  },
  scoreModalRowMe: {
    borderColor: colors.light.gold,
    backgroundColor: "rgba(212, 175, 55, 0.05)",
  },
  scoreModalCellText: {
    flex: 1,
    fontSize: 13,
    color: colors.light.foreground,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
  },
  scoreModalAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
  scoreModalAvatarPlaceholder: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.light.muted,
    alignItems: "center",
    justifyContent: "center",
  },
  scoreModalAvatarText: {
    fontSize: 10,
    fontWeight: "700",
    color: colors.light.foreground,
  },
  scoreModalCloseBtn: {
    backgroundColor: colors.light.gold,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  scoreModalCloseText: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.light.background,
    fontFamily: "Inter_700Bold",
  },

  // Hand Panel
  handPanel: {
    backgroundColor: colors.light.cardElevated,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 0,
    paddingTop: 10,
    gap: 0,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 16,
  },
  handPanelGlow: { backgroundColor: "#1B2138" },
  turnTimerTrack: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 4,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: "hidden",
  },
  turnTimerFill: {
    height: "100%",
    borderTopLeftRadius: 24,
  },
  handHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 14 },
  handTitleWrap: { flexDirection: "row", alignItems: "center", gap: 6 },
  handTitle: { fontSize: 13, fontWeight: "700", color: colors.light.foreground, fontFamily: "Inter_700Bold", letterSpacing: 0.3 },
  handCountChip: { minWidth: 22, height: 20, paddingHorizontal: 6, borderRadius: 10, backgroundColor: colors.light.goldGlow, borderWidth: 1, borderColor: "rgba(212,168,75,0.4)", alignItems: "center", justifyContent: "center" },
  handCountText: { fontSize: 11, fontWeight: "800", color: colors.light.gold, fontFamily: "Inter_800ExtraBold" },
  statPillRow: { flexDirection: "row", gap: 8 },
  statPill: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: colors.light.muted, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, borderWidth: 1, borderColor: colors.light.border },
  statPillWon: { backgroundColor: colors.light.emeraldGlow, borderColor: `${colors.light.win}40` },
  statPillLabel: { fontSize: 9, fontWeight: "700", color: colors.light.mutedForeground, fontFamily: "Inter_700Bold", letterSpacing: 0.5 },
  statPillValue: { fontSize: 14, fontWeight: "800", color: colors.light.foreground, fontFamily: "Inter_800ExtraBold" },
  carouselItem: {
    width: ITEM_W,
    alignItems: "center",
    justifyContent: "flex-end",
  },
  handEmptyWrap: {
    height: CARD_H + 40,
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  handCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    width: CARD_W,
    height: CARD_H,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.22)",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 8,
    position: "relative",
    overflow: "hidden",
  },
  handCardPlayable: {
    borderColor: "#E7C25C",
    borderWidth: 1.5,
  },
  handCardDisabled: {
    opacity: 1,
  },
  handCardPressed: {
    borderColor: "#2DD4A8",
    borderWidth: 2,
  },
  cardSheen: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: "45%",
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    opacity: 0.5,
  },
  cardCornerTop: {
    position: "absolute",
    top: 6,
    left: 8,
    alignItems: "center",
  },
  cardCornerBottom: {
    position: "absolute",
    bottom: 6,
    right: 8,
    alignItems: "center",
    transform: [{ rotate: "180deg" }],
  },
  cornerValue: {
    fontSize: 12,
    fontWeight: "800",
    fontFamily: "Inter_800ExtraBold",
    lineHeight: 13,
  },
  cornerSuit: {
    fontSize: 11,
    marginTop: 1,
  },
  centerWatermarkContainer: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: "center",
    justifyContent: "center",
    opacity: 0.1,
  },
  centerWatermark: {
    fontSize: 46,
  },
  cardValue: {
    fontSize: 26,
    fontWeight: "800",
    fontFamily: "Inter_800ExtraBold",
  },
  noCardsText: { fontSize: 13, color: colors.light.mutedForeground, fontStyle: "italic", alignSelf: "center" },

  // Action Panels
  actionPanel: { backgroundColor: colors.light.card, borderTopWidth: 1, borderTopColor: colors.light.border, padding: 16, gap: 8 },
  actionTitle: { fontSize: 16, fontWeight: "700", color: colors.light.foreground, fontFamily: "Inter_700Bold" },
  bidRow: { flexDirection: "row", gap: 12, marginTop: 4 },
  bidInput: { flex: 1, backgroundColor: colors.light.input, borderWidth: 1, borderColor: colors.light.border, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14, fontSize: 24, color: colors.light.foreground, fontFamily: "Inter_700Bold", textAlign: "center" },
  bidBtn: { backgroundColor: colors.light.gold, borderRadius: 14, paddingHorizontal: 28, alignItems: "center", justifyContent: "center" },
  bidBtnDisabled: { opacity: 0.35 },
  bidBtnText: { fontSize: 15, fontWeight: "700", color: colors.light.background, fontFamily: "Inter_700Bold" },
  primaryBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, backgroundColor: colors.light.gold, borderRadius: 14, paddingVertical: 16 },
  primaryBtnDisabled: { opacity: 0.5 },
  primaryBtnText: { fontSize: 16, fontWeight: "700", color: colors.light.background, fontFamily: "Inter_700Bold" },
  waitingText: { fontSize: 14, color: colors.light.mutedForeground, textAlign: "center", paddingVertical: 8 },
  yourTurnText: { fontSize: 14, fontWeight: "700", color: colors.light.gold, textAlign: "center", fontFamily: "Inter_700Bold" },

  // Scoring Overlay
  scoringOverlay: { backgroundColor: "rgba(0,0,0,0.85)", justifyContent: "center", paddingHorizontal: 20, zIndex: 100 },
  scoringSheet: { backgroundColor: colors.light.card, borderRadius: 24, padding: 24, borderWidth: 1, borderColor: colors.light.border },
  scoringTitle: { fontSize: 20, fontWeight: "700", color: colors.light.foreground, fontFamily: "Inter_700Bold", textAlign: "center", marginBottom: 20 },
  scoringTable: { gap: 8 },
  scoringHeaderRow: { flexDirection: "row", paddingHorizontal: 12, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: colors.light.border },
  scoringHeaderCell: { flex: 1, fontSize: 12, fontWeight: "600", color: colors.light.mutedForeground, fontFamily: "Inter_600SemiBold", textAlign: "center" },
  scoringRow: { flexDirection: "row", alignItems: "center", backgroundColor: colors.light.background, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: colors.light.border },
  scoringCell: { flex: 1, fontSize: 14, color: colors.light.foreground, fontFamily: "Inter_400Regular", textAlign: "center" },

  // Quit Modal
  modalOverlay: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "rgba(0,0,0,0.6)", padding: 24 },
  modalCard: { backgroundColor: colors.light.card, borderRadius: 24, padding: 28, width: "100%", maxWidth: 320, alignItems: "center", borderWidth: 1, borderColor: colors.light.border, shadowColor: "#000", shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.3, shadowRadius: 20, elevation: 10 },
  modalHeaderIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: `${colors.light.destructive}15`, justifyContent: "center", alignItems: "center", marginBottom: 16 },
  modalTitle: { fontSize: 20, fontWeight: "700", color: colors.light.foreground, fontFamily: "Inter_700Bold", marginBottom: 8, textAlign: "center" },
  modalDescription: { fontSize: 14, color: colors.light.mutedForeground, fontFamily: "Inter_400Regular", lineHeight: 20, textAlign: "center", marginBottom: 24 },
  modalButtonRow: { flexDirection: "row", gap: 12, width: "100%" },
  modalCancelBtn: { flex: 1, paddingVertical: 14, borderRadius: 14, backgroundColor: colors.light.input, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.light.border },
  modalCancelText: { fontSize: 15, fontWeight: "600", color: colors.light.foreground, fontFamily: "Inter_600SemiBold" },
  modalConfirmBtn: { flex: 1, paddingVertical: 14, borderRadius: 14, backgroundColor: colors.light.destructive, alignItems: "center", justifyContent: "center" },
  modalConfirmText: { fontSize: 15, fontWeight: "600", color: "#FFFFFF", fontFamily: "Inter_600SemiBold" },
  modalBtnPressed: { opacity: 0.85 },

  // Waiting / Rejoin Overlay
  waitingOverlay: { backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "center", alignItems: "center", zIndex: 90, padding: 24 },
  waitingCard: { backgroundColor: colors.light.card, borderRadius: 24, padding: 28, width: "100%", maxWidth: 320, alignItems: "center", gap: 8, borderWidth: 1, borderColor: colors.light.border },
  waitingEmoji: { fontSize: 40, marginBottom: 4 },
  waitingTitle: { fontSize: 18, fontWeight: "700", color: colors.light.foreground, fontFamily: "Inter_700Bold", textAlign: "center" },
  waitingSubtitle: { fontSize: 14, color: colors.light.gold, fontFamily: "Inter_600SemiBold", textAlign: "center" },
  countdownBar: { width: "100%", height: 6, backgroundColor: colors.light.muted, borderRadius: 3, marginTop: 8, overflow: "hidden" },
  countdownFill: { height: "100%", backgroundColor: colors.light.gold, borderRadius: 3 },
  waitingHint: { fontSize: 11, color: colors.light.mutedForeground, textAlign: "center", fontFamily: "Inter_400Regular", marginTop: 4 },
});

