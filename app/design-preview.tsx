// Live gallery of the Royal Mughal design system. Development builds only:
// open /design-preview (web) or navigate to it from the dev menu.
import React, { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Redirect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ArchOutline,
  Confetti,
  Avatar,
  Caps,
  Chip,
  Dialog,
  Field,
  Medallion,
  Sheet,
  Stepper,
  CountdownRing,
  GlassPanel,
  GoldText,
  PlayingCard,
  RoyalBackground,
  RoyalButton,
  RText,
  Stamp,
  Toggle,
  WaxSeal,
} from "@/components/royal";
import { colors, palette, space } from "@/theme/tokens";
import { TablePreview } from "@/components/game/TablePreview";
import { IrisReveal } from "@/components/game/IrisReveal";
import { playDeal, playSound, SOUND_NAMES } from "@/lib/sound";
import { say } from "@/lib/voiceHelper";
import { LINES, type VoiceLine } from "@/lib/voiceLines";
import { RoastStage } from "@/components/game/RoastStage";
import { ResultCard } from "@/components/game/ResultCard";
import { ChallengeDemo } from "@/components/game/ChallengeDemo";
import { bidHint } from "@/lib/bidHint";
import { TutorialCoach } from "@/components/game/TutorialCoach";
import { BrainSkills } from "@/components/game/BrainSkills";
import { startMusic } from "@/lib/music";
import { musicPref, usePref } from "@/lib/prefs";
import { SafetySheet, type SafetyTarget } from "@/components/SafetySheet";

export default function DesignPreview() {
  const insets = useSafeAreaInsets();
  const [faceUp, setFaceUp] = useState(true);
  const [toggle, setToggle] = useState(true);
  const [replay, setReplay] = useState(0);
  const [ceremony, setCeremony] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [safety, setSafety] = useState<SafetyTarget | null>(null);
  const [dialog, setDialog] = useState(false);
  const [count, setCount] = useState(10);
  const [name, setName] = useState("");
  const [confetti, setConfetti] = useState(false);
  const [music, setMusic] = usePref(musicPref);
  useEffect(() => startMusic(), []);
  // A strong demo hand: 4 players, 6 cards each (cards 5…120).
  const demoHint = bidHint([120, 115, 90, 60, 35, 10], 4);

  if (!__DEV__) return <Redirect href="/" />;

  return (
    <RoyalBackground>
      <IrisReveal key={`iris-${replay}`} title="Friday night" subtitle="Round 1 of 5" />
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 40 }]}>
        <View style={styles.hero} key={`hero-${replay}`}>
          <ArchOutline width={220} height={150} style={styles.arch} />
          <Caps align="center" color={palette.gold300}>
            Card game · Brain training
          </Caps>
          <GoldText variant="hero" align="center">
            Trick Master
          </GoldText>
          <RText variant="bangla" align="center" color={palette.gold200}>
            বুদ্ধির খেলা
          </RText>
        </View>

        <Section title="Game table">
          <TablePreview />
        </Section>

        <Section title="Buttons">
          <RoyalButton label="Create table" onPress={() => setReplay((r) => r + 1)} />
          <RoyalButton label="Challenge" variant="ruby" />
          <View style={styles.row}>
            <RoyalButton label="Join" variant="ghost" style={styles.flex} />
            <RoyalButton label="Glass" variant="glass" style={styles.flex} />
          </View>
          <RoyalButton label="Disabled" disabled />
        </Section>

        <Section title="Players">
          <View style={[styles.row, styles.spread]}>
            <Avatar name="Rafi" size={56} active dealer />
            <Avatar name="Nadia" size={56} status="away" />
            <Avatar name="Sami" size={56} status="autopilot" />
            <Avatar name="Tania" size={56} tone="ruby" />
            <Avatar name="Omar" size={56} status="left" />
          </View>
          <View style={[styles.row, styles.center, { gap: space.lg }]}>
            <View style={styles.ringWrap}>
              <CountdownRing size={64} durationMs={15000} remainingMs={15000} key={`ring-${replay}`} />
              <Avatar name="Rafi" size={50} style={styles.ringAvatar} />
            </View>
            <WaxSeal size={34} key={`seal-${replay}`} />
            <Chip tone="gold">
              <RText variant="label" color={colors.accent}>
                80 / 100
              </RText>
            </Chip>
            <Chip tone="ruby">
              <RText variant="label" color={colors.danger}>
                −150
              </RText>
            </Chip>
          </View>
        </Section>

        <Section title="Cards · tap to flip">
          <View style={[styles.row, styles.center]}>
            {[5, 25, 45, 60].map((v, i) => (
              <View key={v} onTouchEnd={() => setFaceUp((f) => !f)}>
                <PlayingCard value={v} faceUp={faceUp} flipDelay={i * 90} high={v === 60} glow={v === 60 && faceUp} width={60} />
              </View>
            ))}
          </View>
          <RoyalButton label={faceUp ? "Flip down" : "Flip up"} variant="ghost" onPress={() => setFaceUp((f) => !f)} />
        </Section>

        <Section title="Stamps & controls">
          <View style={[styles.row, styles.center, { gap: space.lg, flexWrap: "wrap" }]} key={`stamps-${replay}`}>
            <Stamp label="MADE" />
            <Stamp label="MISSED" tone="ruby" delay={250} />
            <Stamp label="🐔 CHICKEN" tone="ruby" delay={500} />
          </View>
          <View style={[styles.row, styles.spread]}>
            <RText>Sound effects</RText>
            <Toggle value={toggle} onChange={setToggle} />
          </View>
        </Section>

        <Section title="Challenge window (demo)">
          <View style={{ marginHorizontal: -space.md }}>
            <ChallengeDemo />
          </View>
        </Section>

        <Section title="Roast (demo: two friends hit too)">
          <RoastStage
            demo
            targets={[
              { id: "r", name: "Rafi" },
              { id: "me", name: "You" },
            ]}
            myUserId="me"
            nameOf={(id) => (id === "me" ? "You" : id)}
            nicknames={{ r: { id: "daak_raja", by: "n" } }}
            isHost
            onDisableRoast={() => {}}
          />
          <RoyalButton label="Last-place ceremony" variant="ruby" onPress={() => setCeremony(true)} style={{ marginTop: space.md }} />
          {ceremony && (
            <View style={{ marginTop: space.md }}>
              <RoastStage demo variant="ceremony" targets={[{ id: "t", name: "Tania" }]} myUserId="me" nameOf={(id) => id} />
              <RoyalButton label="Close ceremony" variant="ghost" onPress={() => setCeremony(false)} />
            </View>
          )}
          <View style={{ alignItems: "center", marginTop: space.lg }}>
            <ResultCard
              standings={[
                { id: "a", name: "Nadia", score: 420, rank: 1 },
                { id: "b", name: "Sami", score: 310, rank: 2 },
                { id: "c", name: "Rafi", score: 95, rank: 3 },
              ]}
              roastChampion="Tania"
              highlight="Most slapped: Tania ×143"
            />
          </View>
        </Section>

        <Section title="Brain skills (demo)">
          <BrainSkills
            stats={{
              games: 24, practiceGames: 3, wins: 7, winPercent: 29, podiums: 15, lastPlaces: 3, bestScore: 1240, averageScore: 610,
              averageFinish: 2.4, rounds: 140, bidsMade: 93, bidPercent: 66, bestBidStreak: 9, currentBidStreak: 4, zeroBidsMade: 6,
              biggestBidMade: 820, duelsWon: 5, duelsLost: 2, duelPoints: 340, chickens: 1, roastTaken: {}, rival: null,
            }}
          />
        </Section>

        <Section title="Guided game tip (demo)">
          <View style={{ height: 150 }}>
            <TutorialCoach
              top={0}
              state={{ phase: "bidding", isMyTurn: true, isDealer: false, hasBid: false, collectedTotal: 0, trickCards: 0, round: 1, totalRounds: 2 }}
            />
          </View>
        </Section>

        <Section title="Bid hint, music & confetti">
          <RText color={palette.textSoft}>
            Hand 120 · 115 · 90 · 60 · 35 · 10 at 4 players: about {demoHint?.expected} points, safe {demoHint?.safe}, bold {demoHint?.bold},{" "}
            {demoHint?.sureWinners} strong cards.
          </RText>
          <View style={styles.soundGrid}>
            <SoundChip label={music ? "music: on" : "music: off"} onPress={() => setMusic(!music)} />
            <SoundChip label="confetti" onPress={() => setConfetti(true)} />
          </View>
        </Section>

        <Section title="Sounds">
          <View style={styles.soundGrid}>
            {SOUND_NAMES.map((n) => (
              <SoundChip key={n} label={n} onPress={() => playSound(n)} />
            ))}
            <SoundChip label="deal × 8" onPress={() => playDeal(8)} />
          </View>
          <View style={styles.soundGrid}>
            {(Object.keys(LINES) as VoiceLine[]).map((l) => (
              <SoundChip key={l} label={`🗣 ${l}`} voice onPress={() => say(l, { name: "Rafi", bid: 120, card: 95 })} />
            ))}
          </View>
        </Section>

        <Section title="Sheets & inputs">
          <RoyalButton
            label="Report or block (demo)"
            variant="glass"
            onPress={() => setSafety({ room: { id: "demo", name: "Friday night" }, person: { id: "demo-user", name: "Rafi" } })}
          />
          <SafetySheet target={safety} onClose={() => setSafety(null)} />
          <View style={styles.row}>
            <RoyalButton label="Open sheet" variant="glass" onPress={() => setSheet(true)} style={styles.flex} />
            <RoyalButton label="Dialog" variant="ghost" onPress={() => setDialog(true)} style={styles.flex} />
          </View>
          <View style={styles.row}>
            <View style={styles.flex}>
              <Stepper value={count} onChange={setCount} min={10} max={15} />
            </View>
            <View style={styles.flex}>
              <Stepper value={count + 3} onChange={(v) => setCount(v - 3)} min={13} max={18} />
            </View>
          </View>
          <Field label="Table name" icon="ribbon-outline" value={name} onChangeText={setName} placeholder="Friday night" />
          <Field label="Password" icon="lock-closed-outline" password placeholder="Password" error={name === "x" ? "Wrong password" : undefined} />
          <View style={[styles.row, styles.center]}>
            <Medallion size={72} icon="sparkles-outline" />
          </View>
        </Section>

        <Section title="Type">
          <RText variant="title">Cormorant title</RText>
          <RText variant="heading">Heading · 1,250 pts</RText>
          <RText variant="body" color={colors.textSecondary}>
            Manrope body text for everything you read in the interface.
          </RText>
          <Caps>Small caps label</Caps>
        </Section>
      </ScrollView>
      <Sheet
        visible={sheet}
        onClose={() => setSheet(false)}
        eyebrow="New table"
        title="Set the table"
        footer={
          <>
            <RoyalButton label="Cancel" variant="ghost" onPress={() => setSheet(false)} style={styles.flex} />
            <RoyalButton label="Create" onPress={() => setSheet(false)} style={styles.flex} />
          </>
        }
      >
        <View style={{ gap: space.lg }}>
          <Field label="Table name" icon="ribbon-outline" placeholder="Friday night at Rafi's" />
          <Stepper value={count} onChange={setCount} min={10} max={15} />
        </View>
      </Sheet>
      <Dialog
        visible={dialog}
        onClose={() => setDialog(false)}
        tone="ruby"
        icon="exit-outline"
        title="Leave the table?"
        message="A bot plays your seat for the rest of the game."
        footer={
          <>
            <RoyalButton label="Stay" variant="ghost" onPress={() => setDialog(false)} style={styles.flex} />
            <RoyalButton label="Leave" variant="ruby" onPress={() => setDialog(false)} style={styles.flex} />
          </>
        }
      />
      {confetti && <Confetti onDone={() => setConfetti(false)} />}
    </RoyalBackground>
  );
}

function SoundChip({ label, onPress, voice }: { label: string; onPress: () => void; voice?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Play ${label}`}>
      <Chip tone={voice ? "default" : "gold"}>
        <RText variant="label" color={voice ? palette.textSoft : palette.gold200}>
          {label}
        </RText>
      </Chip>
    </Pressable>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <GlassPanel style={styles.section}>
      <Caps style={styles.sectionTitle}>{title}</Caps>
      <View style={{ gap: space.md }}>{children}</View>
    </GlassPanel>
  );
}

const styles = StyleSheet.create({
  soundGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 10 },
  content: { paddingHorizontal: space.xl, gap: space.xl },
  hero: { alignItems: "center", paddingTop: 70, paddingBottom: 10, gap: 4 },
  arch: { position: "absolute", top: 0 },
  section: { padding: space.lg },
  sectionTitle: { marginBottom: space.md },
  row: { flexDirection: "row", gap: space.sm, alignItems: "center" },
  spread: { justifyContent: "space-between" },
  center: { justifyContent: "center" },
  flex: { flex: 1 },
  ringWrap: { width: 64, height: 64, alignItems: "center", justifyContent: "center" },
  ringAvatar: { position: "absolute" },
});
