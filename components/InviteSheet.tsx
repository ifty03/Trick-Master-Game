// Invite friends to a waiting table: a QR code to scan, a link to share, and
// the people you've played with lately (they can join without the password).
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Share, StyleSheet, View } from "react-native";
import * as Haptics from "expo-haptics";
import QRCode from "react-native-qrcode-svg";
import { Avatar, Caps, RoyalButton, RText, Sheet } from "@/components/royal";
import { colors, palette, radius, space } from "@/theme/tokens";
import { apiFetch, ApiError } from "@/lib/api";
import { inviteMessage, joinLink, type RecentPlayer } from "@/lib/invites";
import type { Room, RoomPlayer } from "@/types/game";
import { useT } from "@/lib/i18n";

export function InviteSheet({
  visible,
  onClose,
  room,
  players,
}: {
  visible: boolean;
  onClose: () => void;
  room: Room;
  players: RoomPlayer[];
}) {
  const t = useT();
  const [recent, setRecent] = useState<RecentPlayer[] | null>(null);
  const [invited, setInvited] = useState<Set<string>>(new Set());
  const [sending, setSending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || recent) return;
    apiFetch<RecentPlayer[]>("/profiles/recent")
      .then(setRecent)
      .catch(() => setRecent([]));
  }, [visible, recent]);

  const code = room.short_id ?? "";
  const seated = new Set(players.map((p) => p.clerk_user_id));
  const list = (recent ?? []).filter((p) => !seated.has(p.clerk_user_id));

  const invite = async (uid: string) => {
    setSending(uid);
    setError(null);
    try {
      await apiFetch(`/rooms/${room.id}/invite`, { method: "POST", body: JSON.stringify({ user_ids: [uid] }) });
      setInvited((s) => new Set(s).add(uid));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t("Could not send the invite", "আমন্ত্রণ পাঠানো গেল না"));
    } finally {
      setSending(null);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} eyebrow={t(`Table code ${code}`, `টেবিল কোড ${code}`)} title={t("Invite friends", "বন্ধুদের ডাকো")}>
      <View style={{ gap: space.lg }}>
        <View style={styles.qrRow}>
          <View style={styles.qr}>
            {code ? <QRCode value={joinLink(code)} size={132} color={palette.night} backgroundColor={palette.ivory} /> : null}
          </View>
          <View style={{ flex: 1, gap: space.sm }}>
            <RText variant="bodySmall" color={palette.textSoft}>
              {t(
                "Friends scan this with their phone camera, or open the link you share, to land right at this table.",
                "বন্ধুরা ফোনের ক্যামেরায় এটা স্ক্যান করলে বা তোমার পাঠানো লিংক খুললেই সোজা এই টেবিলে চলে আসবে।",
              )}
            </RText>
            <RoyalButton
              label={t("Share link", "লিংক পাঠাও")}
              height={44}
              onPress={() => Share.share({ message: inviteMessage(room) }).catch(() => {})}
            />
          </View>
        </View>

        <View style={{ gap: space.sm }}>
          <Caps>{t("Played with recently", "সম্প্রতি যাদের সাথে খেলেছ")}</Caps>
          {recent === null ? (
            <ActivityIndicator color={palette.gold300} />
          ) : list.length === 0 ? (
            <RText variant="bodySmall" color={palette.textMuted}>
              {t("People you play with will show up here.", "যাদের সাথে খেলবে, তারা এখানে দেখাবে।")}
            </RText>
          ) : (
            list.map((p) => {
              const done = invited.has(p.clerk_user_id);
              return (
                <View key={p.clerk_user_id} style={styles.row}>
                  <Avatar name={p.username} uri={p.avatar_url || undefined} size={36} />
                  <View style={{ flex: 1 }}>
                    <RText variant="label" numberOfLines={1}>
                      {p.username}
                    </RText>
                    <RText variant="bodySmall" color={palette.textMuted}>
                      {t(`${p.games} ${p.games === 1 ? "game" : "games"} together`, `একসাথে ${p.games}টি খেলা`)}
                    </RText>
                  </View>
                  <Pressable
                    disabled={done || sending === p.clerk_user_id}
                    onPress={() => invite(p.clerk_user_id)}
                    accessibilityRole="button"
                    accessibilityLabel={done ? `${p.username} invited` : `Invite ${p.username}`}
                    style={[styles.invite, done && styles.invited]}
                  >
                    {sending === p.clerk_user_id ? (
                      <ActivityIndicator size="small" color={palette.night} />
                    ) : (
                      <RText variant="label" style={{ fontSize: 12 }} color={done ? palette.gold200 : palette.night}>
                        {done ? t("Invited ✓", "ডাকা হয়েছে ✓") : t("Invite", "ডাকো")}
                      </RText>
                    )}
                  </Pressable>
                </View>
              );
            })
          )}
          {error && (
            <RText variant="bodySmall" color={palette.rubyText}>
              {error}
            </RText>
          )}
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  qrRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  qr: { padding: 10, borderRadius: radius.md, backgroundColor: palette.ivory },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.hairline,
  },
  invite: { minWidth: 84, alignItems: "center", paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: palette.gold300 },
  invited: { backgroundColor: "transparent", borderWidth: 1, borderColor: colors.hairlineStrong },
});
