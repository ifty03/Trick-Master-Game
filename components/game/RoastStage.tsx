// "Dhora Kheyechhe!": the roast spotlight. Whoever missed their bid (or came
// last) stands in the middle; everyone else spam-taps slaps, punches, chappals,
// tomatoes and eggs, and can stick a preset nickname on them. Hits from other
// phones arrive over the socket and land on the same avatar.
import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import * as Haptics from "expo-haptics";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
} from "react-native-reanimated";
import { Avatar, Caps, GoldText, RText, Sheet, Stamp, useReducedMotion } from "@/components/royal";
import { colors, fonts, palette, radius, space } from "@/theme/tokens";
import { tNow, useT } from "@/lib/i18n";
import { tableSocket } from "@/lib/socket";
import { playSound } from "@/lib/sound";
import { say } from "@/lib/voiceHelper";
import {
  actionOf,
  nicknameOf,
  NICKNAMES,
  ROAST_ACTIONS,
  sendHit,
  sendNickname,
  sendRevenge,
  type RoastAction,
} from "@/lib/roast";

export interface RoastTarget {
  id: string;
  name: string;
  avatar?: string;
}

export interface RoastStageProps {
  /** The table this happens at. */
  roomId?: string;
  targets: RoastTarget[];
  myUserId: string;
  /** Names of everyone at the table, for the hit feed. */
  nameOf: (userId: string) => string;
  nicknames?: Record<string, { id: string; by: string }>;
  /** "round": after a round. "ceremony": last place at the end of the game, with bigger effects. */
  variant?: "round" | "ceremony";
  isHost?: boolean;
  onDisableRoast?: () => void;
  /** Gallery / tests: no server, and other players' hits are simulated. */
  demo?: boolean;
}

const SEND_GAP_MS = 125; // matches the server's 8 hits per second
const SPLAT_LIMIT = 7;

export function RoastStage({
  roomId,
  targets,
  myUserId,
  nameOf,
  nicknames = {},
  variant = "round",
  isHost,
  onDisableRoast,
  demo,
}: RoastStageProps) {
  const reduced = useReducedMotion();
  const big = variant === "ceremony";
  const victims = useRef<Record<string, VictimHandle | null>>({});
  const iAmTarget = targets.some((t) => t.id === myUserId);
  const others = targets.filter((t) => t.id !== myUserId);
  const t = useT();
  const [selected, setSelected] = useState<string | undefined>(others[0]?.id);
  const [combo, setCombo] = useState(0);
  const comboTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSend = useRef(0);
  const [nickSheet, setNickSheet] = useState(false);
  const [localNicks, setLocalNicks] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [revengeSent, setRevengeSent] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // whole-stage shake for the ceremony
  const shake = useSharedValue(0);
  const stageStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));

  useEffect(() => {
    if (!selected && others[0]) setSelected(others[0].id);
  }, [others, selected]);

  useEffect(() => {
    say(big ? "lastPlaceCeremony" : "roastStart");
  }, [big]);

  const lastReaction = useRef(0);
  const land = useCallback(
    (targetId: string, type: RoastAction, fromName?: string) => {
      const a = actionOf(type);
      if (!a) return;
      victims.current[targetId]?.hit(type, big, fromName);
      // the sound lands with the projectile
      const flies = type === "chappal" || type === "tomato" || type === "egg";
      playSound(a.sound, { delayMs: flies && !reduced ? 230 : 0, volume: fromName ? 0.7 : 1 });
      // Now and then a recorded meme reaction ("uff!"), never more than one every 2.5 s.
      const now = Date.now();
      if (now - lastReaction.current > 2500 && Math.random() < 0.5) {
        lastReaction.current = now;
        setTimeout(() => say("roastHit"), 280);
      }
      if (big && !reduced) {
        shake.value = withSequence(
          withTiming(-7, { duration: 40 }),
          withTiming(7, { duration: 40 }),
          withTiming(-4, { duration: 40 }),
          withTiming(0, { duration: 60 }),
        );
      }
    },
    [big, reduced, shake],
  );

  // ── hits, nicknames and revenge from the other phones ──
  useEffect(() => {
    if (demo) {
      // pretend two friends are hitting too
      const t = setInterval(() => {
        const target = targets[Math.floor(Math.random() * targets.length)];
        const a = ROAST_ACTIONS[Math.floor(Math.random() * ROAST_ACTIONS.length)];
        if (target) land(target.id, a.type, Math.random() < 0.5 ? "Nadia" : "Sami");
      }, 900);
      return () => clearInterval(t);
    }
    const s = tableSocket(roomId);
    const onHit = (e: { from_id: string; target_id: string; type: RoastAction }) => land(e.target_id, e.type, nameOf(e.from_id));
    const onNick = (e: { from_id: string; target_id: string; nickname: string }) => {
      setLocalNicks((m) => ({ ...m, [e.target_id]: e.nickname }));
      if (e.from_id !== myUserId) {
        const n = nicknameOf(e.nickname);
        if (n) say("nicknameGiven", { nick: n.label });
      }
    };
    const onRevenge = (e: { from_id: string }) => {
      setBanner(
        e.from_id === myUserId
          ? tNow("😤 You swear revenge next round!", "😤 তুমি পরের রাউন্ডে বদলা নেবে!")
          : tNow(`😤 ${nameOf(e.from_id)} swears revenge next round!`, `😤 ${nameOf(e.from_id)} পরের রাউন্ডে বদলা নেবে!`),
      );
      if (e.from_id !== myUserId) say("revenge");
      setTimeout(() => setBanner(null), 2600);
    };
    s.on("roast:hit", onHit);
    s.on("roast:nickname", onNick);
    s.on("roast:revenge", onRevenge);
    return () => {
      s.off("roast:hit", onHit);
      s.off("roast:nickname", onNick);
      s.off("roast:revenge", onRevenge);
    };
  }, [demo, land, myUserId, nameOf, targets]);

  // ── my own taps ──
  const hit = (type: RoastAction) => {
    if (!selected) return;
    const now = Date.now();
    if (now - lastSend.current < SEND_GAP_MS) return;
    lastSend.current = now;
    land(selected, type);
    Haptics.impactAsync(type === "punch" ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setCombo((c) => {
      const n = c + 1;
      if (n % 10 === 0) {
        playSound("combo");
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
      return n;
    });
    if (comboTimer.current) clearTimeout(comboTimer.current);
    comboTimer.current = setTimeout(() => setCombo(0), 1300);
    if (!demo) {
      sendHit(selected, type, roomId).then((res) => {
        if (!res.ok && res.reason === "Roast mode is off") setNotice(tNow("The host turned roasting off.", "হোস্ট রোস্ট বন্ধ করে দিয়েছে।"));
      });
    }
  };

  const giveNickname = (id: string) => {
    setNickSheet(false);
    if (!selected) return;
    setLocalNicks((m) => ({ ...m, [selected]: id }));
    playSound("seal");
    const n = nicknameOf(id);
    if (n) say("nicknameGiven", { nick: n.label });
    if (!demo) sendNickname(selected, id, roomId);
  };

  const swearRevenge = () => {
    setRevengeSent(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    if (demo) {
      setBanner("😤 You swear revenge next round!");
      say("revenge");
      setTimeout(() => setBanner(null), 2600);
    } else sendRevenge(roomId);
  };

  const size = targets.length === 1 ? (big ? 128 : 116) : targets.length === 2 ? 96 : 72;
  const selectedName = targets.find((t) => t.id === selected)?.name;

  return (
    <Animated.View style={[styles.stage, stageStyle]}>
      <View style={styles.header}>
        <Caps color={palette.rubyText}>{big ? "শেষের রাজা · Shesh-er Raja" : "ধরা খেয়েছে!"}</Caps>
        <GoldText variant="title" align="center" sheen={false}>
          {big ? t("Last place", "সবার শেষে") : t("Dhora Kheyechhe!", "ধরা খেয়েছে!")}
        </GoldText>
        <RText variant="bodySmall" color={palette.textMuted} align="center">
          {others.length === 0
            ? t("Everyone is coming for you. Brace yourself.", "সবাই তোমার দিকে আসছে। তৈরি থাকো।")
            : big
              ? t("Give them a send-off they'll never forget.", "এমন বিদায় দাও, যেন কখনো না ভোলে।")
              : t(`${targets.length === 1 ? "Missed the bid" : "Missed their bids"}. Tap to punish.`, "ডাক মেলেনি। শাস্তি দিতে চাপো।")}
        </RText>
      </View>

      <View style={styles.victims}>
        {targets.map((t) => (
          <Victim
            key={t.id}
            ref={(r) => {
              victims.current[t.id] = r;
            }}
            target={t}
            size={size}
            me={t.id === myUserId}
            selected={targets.length > 1 && t.id === selected}
            onPress={t.id !== myUserId && targets.length > 1 ? () => setSelected(t.id) : undefined}
            nickname={nicknameOf(localNicks[t.id] ?? nicknames[t.id]?.id)?.label}
            crown={big}
            reduced={reduced}
          />
        ))}
        {combo >= 3 && (
          <Animated.View key={`combo-${Math.floor(combo / 5)}`} entering={reduced ? undefined : ZoomIn.springify().damping(9)} style={styles.combo} pointerEvents="none">
            <Text style={styles.comboText}>x{combo}</Text>
            <Caps color={palette.gold200}>Combo!</Caps>
          </Animated.View>
        )}
      </View>

      {banner && (
        <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(300)} style={styles.banner}>
          <RText variant="label" color={palette.ivory} align="center">
            {banner}
          </RText>
        </Animated.View>
      )}
      {notice && (
        <RText variant="bodySmall" color={palette.rubyText} align="center">
          {notice}
        </RText>
      )}

      {others.length > 0 && !notice && (
        <>
          <View style={styles.tray}>
            {ROAST_ACTIONS.map((a) => (
              <Pressable
                key={a.type}
                onPress={() => hit(a.type)}
                accessibilityRole="button"
                accessibilityLabel={`${a.label} ${selectedName ?? ""}`}
                style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
              >
                <Text style={styles.actionEmoji}>{a.emoji}</Text>
                <RText style={styles.actionLabel} color={palette.gold200}>
                  {a.label}
                </RText>
              </Pressable>
            ))}
          </View>
          <View style={styles.row}>
            <Pressable onPress={() => setNickSheet(true)} accessibilityRole="button" style={styles.linkBtn}>
              <RText variant="label" color={palette.gold200}>
                🏷️ Give {selectedName ? `${selectedName} ` : ""}a nickname
              </RText>
            </Pressable>
          </View>
        </>
      )}

      {iAmTarget && (
        <Pressable
          onPress={swearRevenge}
          disabled={revengeSent}
          accessibilityRole="button"
          style={[styles.revenge, revengeSent && { opacity: 0.5 }]}
        >
          <RText variant="label" color={palette.rubyText}>
            {revengeSent ? "😤 Revenge sworn" : "😤 Revenge next round"}
          </RText>
        </Pressable>
      )}

      {isHost && onDisableRoast && (
        <Pressable onPress={onDisableRoast} accessibilityRole="button" style={styles.hostLink}>
          <RText variant="bodySmall" color={palette.textFaint}>
            Host: turn roasting off for this table
          </RText>
        </Pressable>
      )}

      <Sheet
        visible={nickSheet}
        onClose={() => setNickSheet(false)}
        eyebrow={t("Preset nicknames only", "শুধু ঠিক করা নামগুলো")}
        title={selectedName ? t(`A new name for ${selectedName}`, `${selectedName}-এর নতুন নাম`) : t("Give a nickname", "নতুন নাম দাও")}
      >
        <RText variant="bodySmall" color={palette.textMuted} style={{ marginBottom: space.md }}>
          {t("It sticks to their name badge through the next round.", "পরের রাউন্ড পর্যন্ত নামের পাশে থাকবে।")}
        </RText>
        <View style={styles.nickGrid}>
          {NICKNAMES.map((n) => (
            <Pressable key={n.id} onPress={() => giveNickname(n.id)} accessibilityRole="button" style={({ pressed }) => [styles.nick, pressed && styles.actionPressed]}>
              <RText variant="label" color={palette.gold200}>
                {n.label}
              </RText>
              <RText style={styles.nickBn} color={palette.textSoft}>
                {n.bn}
              </RText>
              <RText style={styles.nickHint} color={palette.textFaint}>
                {n.hint}
              </RText>
            </Pressable>
          ))}
        </View>
      </Sheet>
    </Animated.View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

interface VictimHandle {
  hit: (type: RoastAction, big: boolean, fromName?: string) => void;
}

type Fly = { id: number; type: RoastAction; fromLeft: boolean };
type Splat = { id: number; type: "tomato" | "egg"; x: number; y: number; r: number; s: number };
type Feed = { id: number; text: string; x: number };

let uid = 0;

const Victim = React.forwardRef<
  VictimHandle,
  {
    target: RoastTarget;
    size: number;
    me: boolean;
    selected: boolean;
    onPress?: () => void;
    nickname?: string;
    crown: boolean;
    reduced: boolean;
  }
>(function Victim({ target, size, me, selected, onPress, nickname, crown, reduced }, ref) {
  const t = useT();
  const x = useSharedValue(0);
  const rot = useSharedValue(0);
  const sqx = useSharedValue(1);
  const sqy = useSharedValue(1);
  const cheek = useSharedValue(0);
  const cheekSide = useSharedValue(1);
  const stars = useSharedValue(0);
  const starSpin = useSharedValue(0);
  const [flies, setFlies] = useState<Fly[]>([]);
  const [splats, setSplats] = useState<Splat[]>([]);
  const [feed, setFeed] = useState<Feed[]>([]);

  useEffect(() => {
    starSpin.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.linear }), -1, false);
  }, [starSpin]);

  const jolt = (k: number, dir: number) => {
    x.value = withSequence(withTiming(dir * 22 * k, { duration: 60 }), withSpring(0, { damping: 6, stiffness: 260 }));
    rot.value = withSequence(withTiming(dir * 16 * k, { duration: 60 }), withSpring(0, { damping: 6, stiffness: 220 }));
  };

  const addSplat = (type: "tomato" | "egg") =>
    setSplats((s) =>
      [
        ...s,
        { id: ++uid, type, x: (Math.random() - 0.5) * size * 0.6, y: (Math.random() - 0.5) * size * 0.6, r: Math.random() * 360, s: 0.7 + Math.random() * 0.5 },
      ].slice(-SPLAT_LIMIT),
    );

  useImperativeHandle(ref, () => ({
    hit(type, big, fromName) {
      const k = big ? 1.6 : 1;
      if (fromName) {
        const a = actionOf(type);
        setFeed((f) => [...f.slice(-6), { id: ++uid, text: `${a?.emoji ?? ""} ${fromName}`, x: (Math.random() - 0.5) * size }]);
      }
      if (reduced) {
        // calmer: a small nudge and the decal, no flying objects
        x.value = withSequence(withTiming(6, { duration: 60 }), withTiming(0, { duration: 120 }));
        if (type === "tomato" || type === "egg") addSplat(type);
        return;
      }
      const dir = Math.random() < 0.5 ? -1 : 1;
      switch (type) {
        case "slap":
          jolt(k, dir);
          cheekSide.value = -dir;
          cheek.value = withSequence(withTiming(1, { duration: 40 }), withDelay(500, withTiming(0, { duration: 600 })));
          break;
        case "punch":
          sqx.value = withSequence(withTiming(1 + 0.18 * k, { duration: 70 }), withSpring(1, { damping: 5, stiffness: 300 }));
          sqy.value = withSequence(withTiming(1 - 0.2 * k, { duration: 70 }), withSpring(1, { damping: 5, stiffness: 300 }));
          x.value = withSequence(
            withTiming(8 * k, { duration: 40 }),
            withTiming(-8 * k, { duration: 50 }),
            withTiming(5 * k, { duration: 50 }),
            withTiming(0, { duration: 60 }),
          );
          stars.value = withSequence(withTiming(1, { duration: 80 }), withDelay(700, withTiming(0, { duration: 300 })));
          break;
        case "chappal":
        case "tomato":
        case "egg": {
          const fly: Fly = { id: ++uid, type, fromLeft: dir < 0 };
          setFlies((f) => [...f.slice(-5), fly]);
          setTimeout(() => {
            jolt(type === "chappal" ? k : 0.5 * k, fly.fromLeft ? 1 : -1);
            if (type !== "chappal") addSplat(type);
          }, 230);
          break;
        }
      }
    },
  }));

  const body = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { rotate: `${rot.value}deg` }, { scaleX: sqx.value }, { scaleY: sqy.value }],
  }));
  const cheekStyle = useAnimatedStyle(() => ({
    opacity: cheek.value * 0.85,
    transform: [{ translateX: cheekSide.value * size * 0.24 }, { scale: 0.6 + 0.4 * cheek.value }],
  }));
  const starsStyle = useAnimatedStyle(() => ({
    opacity: stars.value,
    transform: [{ rotate: `${starSpin.value * 360}deg` }],
  }));

  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityLabel={`${target.name}${nickname ? `, ${nickname}` : ""}`} style={styles.victim}>
      <View style={{ width: size + 40, height: size + 40, alignItems: "center", justifyContent: "center" }}>
        {crown && (
          <View style={[styles.crown, { top: -size * 0.12 }]} pointerEvents="none">
            {[-2, -1, 0, 1, 2].map((i) => (
              <Text key={i} style={[styles.crownChappal, { transform: [{ rotate: `${i * 18}deg` }, { translateY: Math.abs(i) * 5 }] }]}>
                🩴
              </Text>
            ))}
          </View>
        )}
        <Animated.View style={body}>
          <Avatar name={target.name} uri={target.avatar} size={size} tone={selected ? "gold" : "ruby"} active={selected} />
          <Animated.View pointerEvents="none" style={[styles.cheek, { width: size * 0.32, height: size * 0.22, borderRadius: size, top: size * 0.5 }, cheekStyle]} />
          {splats.map((s) => (
            <SplatMark key={s.id} splat={s} size={size} />
          ))}
        </Animated.View>
        <Animated.View pointerEvents="none" style={[styles.stars, { width: size * 0.9, height: size * 0.9, top: -size * 0.05 }, starsStyle]}>
          {[0, 120, 240].map((d) => (
            <Text key={d} style={[styles.star, { transform: [{ rotate: `${d}deg` }, { translateY: -size * 0.45 }] }]}>
              ⭐
            </Text>
          ))}
        </Animated.View>
        {flies.map((f) => (
          <Projectile key={f.id} fly={f} size={size} onDone={() => setFlies((all) => all.filter((y) => y.id !== f.id))} />
        ))}
        {feed.map((f) => (
          <FeedTag key={f.id} text={f.text} x={f.x} size={size} onDone={() => setFeed((all) => all.filter((y) => y.id !== f.id))} />
        ))}
      </View>
      <RText variant="label" align="center" numberOfLines={1} style={{ maxWidth: size + 40 }} color={me ? palette.gold200 : colors.text}>
        {me ? t("You", "তুমি") : target.name}
      </RText>
      {nickname && (
        <View style={{ marginTop: 4 }}>
          <Stamp key={nickname} label={nickname} tone="ruby" size="sm" />
        </View>
      )}
    </Pressable>
  );
});

/** A chappal, tomato or egg flying in from the side; the chappal bounces off. */
function Projectile({ fly, size, onDone }: { fly: Fly; size: number; onDone: () => void }) {
  const p = useSharedValue(0);
  const from = fly.fromLeft ? -1 : 1;
  useEffect(() => {
    p.value = withTiming(fly.type === "chappal" ? 2 : 1, { duration: fly.type === "chappal" ? 720 : 260, easing: Easing.linear }, (done) => {
      if (done) runOnJS(onDone)();
    });
  }, [fly.type, onDone, p]);
  const st = useAnimatedStyle(() => {
    const t = Math.min(1, p.value);
    const back = Math.max(0, p.value - 1); // 0→1 after impact (chappal only)
    const sx = from * (size * 1.6) * (1 - t) - from * back * size * 0.9;
    const sy = -size * 0.9 * (1 - t) * (1 - t) + back * back * size * 1.4 - back * size * 0.5;
    return {
      opacity: fly.type === "chappal" ? 1 - Math.max(0, back - 0.6) * 2.5 : 1 - Math.max(0, t - 0.92) * 12,
      transform: [{ translateX: sx }, { translateY: sy }, { rotate: `${(t + back) * from * -540}deg` }, { scale: 1 + (1 - t) * 0.4 }],
    };
  });
  const emoji = fly.type === "chappal" ? "🩴" : fly.type === "tomato" ? "🍅" : "🥚";
  return (
    <Animated.View pointerEvents="none" style={[styles.projectile, st]}>
      <Text style={{ fontSize: size * 0.38 }}>{emoji}</Text>
    </Animated.View>
  );
}

/** A tomato or egg splat that stays on the face until the next round. */
function SplatMark({ splat, size }: { splat: Splat; size: number }) {
  const d = size * 0.34 * splat.s;
  const main = splat.type === "tomato" ? "rgba(214,38,61,0.88)" : "rgba(255,248,225,0.92)";
  const yolk = splat.type === "egg" ? "#F6B93B" : "rgba(160,20,40,0.9)";
  return (
    <Animated.View
      entering={ZoomIn.springify().damping(10).stiffness(260)}
      pointerEvents="none"
      style={[styles.splat, { left: size / 2 + splat.x - d / 2, top: size / 2 + splat.y - d / 2, width: d, height: d, transform: [{ rotate: `${splat.r}deg` }] }]}
    >
      <View style={{ position: "absolute", width: d, height: d * 0.8, borderRadius: d, backgroundColor: main }} />
      <View style={{ position: "absolute", left: d * 0.6, top: -d * 0.1, width: d * 0.35, height: d * 0.3, borderRadius: d, backgroundColor: main }} />
      <View style={{ position: "absolute", left: -d * 0.15, top: d * 0.55, width: d * 0.28, height: d * 0.22, borderRadius: d, backgroundColor: main }} />
      <View style={{ position: "absolute", left: d * 0.3, top: d * 0.2, width: d * 0.38, height: d * 0.34, borderRadius: d, backgroundColor: yolk }} />
    </Animated.View>
  );
}

/** "👋 Nadia" rising off the victim when someone else lands a hit. */
function FeedTag({ text, x, size, onDone }: { text: string; x: number; size: number; onDone: () => void }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(1, { duration: 1100, easing: Easing.out(Easing.quad) }, (done) => {
      if (done) runOnJS(onDone)();
    });
  }, [onDone, p]);
  const st = useAnimatedStyle(() => ({
    opacity: 1 - p.value,
    transform: [{ translateX: x }, { translateY: size * 0.3 - p.value * size * 0.9 }],
  }));
  return (
    <Animated.View pointerEvents="none" style={[styles.feed, st]}>
      <RText style={styles.feedText} color={palette.ivory}>
        {text}
      </RText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  stage: { alignItems: "center", gap: space.md, paddingVertical: space.sm },
  header: { alignItems: "center", gap: 2 },
  victims: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: space.md, minHeight: 150 },
  victim: { alignItems: "center" },
  cheek: { position: "absolute", alignSelf: "center", backgroundColor: "rgba(255,70,90,0.75)" },
  stars: { position: "absolute", alignSelf: "center", alignItems: "center", justifyContent: "center" },
  star: { position: "absolute", fontSize: 16 },
  crown: { position: "absolute", flexDirection: "row", zIndex: 3 },
  crownChappal: { fontSize: 20, marginHorizontal: -3 },
  projectile: { position: "absolute", zIndex: 5 },
  splat: { position: "absolute" },
  feed: { position: "absolute", top: "50%", zIndex: 6, backgroundColor: "rgba(18,4,10,0.7)", borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  feedText: { fontFamily: fonts.bodyBold, fontSize: 11 },
  combo: { position: "absolute", right: 0, top: 0, alignItems: "center", transform: [{ rotate: "8deg" }] },
  comboText: { fontFamily: fonts.displayBold, fontSize: 30, color: palette.gold200, textShadowColor: palette.ruby, textShadowRadius: 8 },
  banner: { backgroundColor: "rgba(142,27,54,0.85)", borderRadius: radius.pill, paddingHorizontal: space.lg, paddingVertical: 6 },
  // five buttons always on one row: they share the width, up to 64 each
  tray: { flexDirection: "row", justifyContent: "center", gap: 6, alignSelf: "stretch" },
  action: {
    flex: 1,
    maxWidth: 64,
    height: 64,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,251,242,0.06)",
    borderWidth: 1,
    borderColor: colors.hairlineStrong,
  },
  actionPressed: { transform: [{ scale: 0.9 }], backgroundColor: "rgba(212,174,104,0.18)" },
  actionEmoji: { fontSize: 26, lineHeight: 32 },
  actionLabel: { fontFamily: fonts.bodyBold, fontSize: 10, marginTop: 2 },
  row: { flexDirection: "row", gap: space.md },
  linkBtn: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.hairline },
  revenge: { paddingVertical: 8, paddingHorizontal: 16, borderRadius: radius.pill, borderWidth: 1, borderColor: "rgba(255,107,134,0.45)" },
  hostLink: { paddingVertical: 4 },
  nickGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  nick: {
    width: "48%",
    padding: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: "rgba(255,251,242,0.04)",
  },
  nickBn: { fontFamily: fonts.bangla, fontSize: 13, marginTop: 2 },
  nickHint: { fontSize: 11, marginTop: 2 },
});
