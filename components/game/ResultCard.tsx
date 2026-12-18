// The shareable result card: podium and "today's roast champion", captured as a
// picture and sent to WhatsApp / Messenger via the share sheet.
import React, { forwardRef } from "react";
import { Platform, Share, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { captureRef } from "react-native-view-shot";
import * as Sharing from "expo-sharing";
import { Avatar, Caps, JaliPattern, RText } from "@/components/royal";
import { fonts, palette } from "@/theme/tokens";

export interface ResultCardEntry {
  id: string;
  name: string;
  score: number;
  rank: number;
}

export interface ResultCardProps {
  standings: ResultCardEntry[];
  roastChampion?: string;
  highlight?: string; // e.g. "Most slapped: Rafi ×143"
}

const W = 360;

export const ResultCard = forwardRef<View, ResultCardProps>(function ResultCard({ standings, roastChampion, highlight }, ref) {
  const top = standings.slice(0, 3);
  return (
    <View ref={ref} collapsable={false} style={styles.card}>
      <LinearGradient colors={["#3A0F1D", "#1C060E", "#12040A"]} style={StyleSheet.absoluteFill} />
      <JaliPattern opacity={0.08} spacing={16} />
      <View style={styles.frame} />
      <Caps color={palette.gold300} align="center">
        Card game · Brain training
      </Caps>
      <RText style={styles.title} color={palette.gold200} align="center">
        Trick Master
      </RText>
      <RText style={styles.bn} color={palette.gold300} align="center">
        বুদ্ধির খেলা
      </RText>
      <View style={{ gap: 8, marginTop: 14 }}>
        {top.map((e) => (
          <View key={e.id} style={[styles.row, e.rank === 1 && styles.rowWin]}>
            <RText style={styles.rank} color={e.rank === 1 ? palette.gold200 : palette.textSoft}>
              {e.rank === 1 ? "👑" : `#${e.rank}`}
            </RText>
            <Avatar name={e.name} size={30} />
            <RText style={styles.name} numberOfLines={1} color={palette.ivory}>
              {e.name}
            </RText>
            <RText style={styles.score} color={e.score < 0 ? palette.rubyText : palette.gold200}>
              {e.score.toLocaleString()}
            </RText>
          </View>
        ))}
      </View>
      {roastChampion && (
        <View style={styles.roast}>
          <RText style={{ fontSize: 26 }}>🩴</RText>
          <View style={{ flex: 1 }}>
            <Caps color={palette.rubyText}>Today&apos;s roast champion</Caps>
            <RText style={styles.name} color={palette.ivory}>
              {roastChampion} · Shesh-er Raja
            </RText>
            {highlight && (
              <RText style={styles.small} color={palette.textSoft}>
                {highlight}
              </RText>
            )}
          </View>
        </View>
      )}
    </View>
  );
});

/** Capture the card and open the share sheet (text on web, where pictures can't be shared). */
export async function shareResultCard(ref: React.RefObject<View | null>, fallbackText: string) {
  if (Platform.OS === "web" || !(await Sharing.isAvailableAsync().catch(() => false))) {
    await Share.share({ message: fallbackText }).catch(() => {});
    return;
  }
  const uri = await captureRef(ref, { format: "png", quality: 1, result: "tmpfile" });
  await Sharing.shareAsync(uri, { mimeType: "image/png", dialogTitle: "Share the result", UTI: "public.png" });
}

const styles = StyleSheet.create({
  card: { width: W, padding: 22, overflow: "hidden", borderRadius: 18, backgroundColor: palette.night },
  frame: { ...StyleSheet.absoluteFillObject, margin: 8, borderRadius: 12, borderWidth: 1, borderColor: "rgba(227,195,132,0.4)" },
  title: { fontFamily: fonts.displayBold, fontSize: 34, lineHeight: 40 },
  bn: { fontFamily: fonts.bangla, fontSize: 18, lineHeight: 28 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 10, backgroundColor: "rgba(255,251,242,0.05)" },
  rowWin: { backgroundColor: "rgba(212,174,104,0.14)", borderWidth: 1, borderColor: "rgba(227,195,132,0.4)" },
  rank: { width: 28, fontFamily: fonts.bodyBold, fontSize: 14, textAlign: "center" },
  name: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 15 },
  score: { fontFamily: fonts.displayBold, fontSize: 20 },
  roast: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 14, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: "rgba(255,107,134,0.35)", backgroundColor: "rgba(142,27,54,0.25)" },
  small: { fontSize: 12, marginTop: 2 },
});
