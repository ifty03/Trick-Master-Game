// Invite people to a waiting table: your friends first (online ones on top, with
// "Invite all online friends"), then people you've played with lately, plus a QR
// code and a link to share. Invited players join without the password, and each
// row shows whether they were invited, said no, or are already at the table.
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, Share, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import QRCode from "react-native-qrcode-svg";
import { Avatar, Caps, RoyalButton, RText, Sheet } from "@/components/royal";
import { colors, palette, radius, space } from "@/theme/tokens";
import { apiFetch, ApiError } from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { inviteMessage, joinLink, type RecentPlayer } from "@/lib/invites";
import { loadFriends, statusLine, type Friend, type FriendStatus } from "@/lib/friends";
import type { Room, RoomPlayer } from "@/types/game";
import { useT } from "@/lib/i18n";

type Invites = { invited: string[]; declined: string[] };
type Person = { id: string; name: string; avatar: string; sub: string; status?: FriendStatus };

const DOT: Partial<Record<FriendStatus, string>> = {
  playing: palette.gold300,
  table: palette.gold300,
  online: colors.success,
  away: palette.gold600,
};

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
  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [recent, setRecent] = useState<RecentPlayer[] | null>(null);
  const [status, setStatus] = useState<Invites>({ invited: [], declined: [] });
  const [sending, setSending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = useCallback(() => {
    apiFetch<{ invites?: Invites }>(`/rooms/${room.id}`)
      .then((d) => d.invites && setStatus(d.invites))
      .catch(() => {});
  }, [room.id]);

  useEffect(() => {
    if (!visible) return;
    loadFriends()
      .then((d) => setFriends(d.friends))
      .catch(() => setFriends([]));
    apiFetch<RecentPlayer[]>("/profiles/recent")
      .then(setRecent)
      .catch(() => setRecent([]));
    loadStatus();
  }, [visible, loadStatus]);

  // The server says when someone is invited or says no.
  useEffect(() => {
    if (!visible) return;
    const s = getSocket();
    s.on("invites", loadStatus);
    return () => {
      s.off("invites", loadStatus);
    };
  }, [visible, loadStatus]);

  const code = room.short_id ?? "";
  const seated = useMemo(() => new Set(players.map((p) => p.clerk_user_id)), [players]);
  const invited = useMemo(() => new Set(status.invited), [status]);
  const declined = useMemo(() => new Set(status.declined), [status]);

  // Free to come first: online, in the background, at a waiting table; then busy, then offline.
  const RANK: Record<FriendStatus, number> = { online: 0, away: 1, table: 2, playing: 3, offline: 4 };
  const friendRows: Person[] = [...(friends ?? [])].sort((x, y) => RANK[x.status] - RANK[y.status]).map((f) => ({
    id: f.clerk_user_id,
    name: f.username,
    avatar: f.avatar_url,
    sub: statusLine(f, t),
    status: f.status,
  }));
  const friendIds = new Set(friendRows.map((f) => f.id));
  const recentRows: Person[] = (recent ?? [])
    .filter((p) => !friendIds.has(p.clerk_user_id) && !seated.has(p.clerk_user_id))
    .map((p) => ({
      id: p.clerk_user_id,
      name: p.username,
      avatar: p.avatar_url,
      sub: t(`${p.games} ${p.games === 1 ? "game" : "games"} together`, `একসাথে ${p.games}টি খেলা`),
    }));

  // Online friends not yet asked (someone playing elsewhere is left out).
  const onlineToAsk = friendRows.filter(
    (f) => (f.status === "online" || f.status === "away" || f.status === "table") && !seated.has(f.id) && !invited.has(f.id),
  );

  const invite = async (ids: string[], key: string) => {
    if (!ids.length) return;
    setSending(key);
    setError(null);
    try {
      await apiFetch(`/rooms/${room.id}/invite`, { method: "POST", body: JSON.stringify({ user_ids: ids }) });
      setStatus((s) => ({ invited: [...new Set([...s.invited, ...ids])], declined: s.declined.filter((d) => !ids.includes(d)) }));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t("Could not send the invite", "আমন্ত্রণ পাঠানো গেল না"));
    } finally {
      setSending(null);
    }
  };

  const row = (p: Person) => {
    const atTable = seated.has(p.id);
    const said = declined.has(p.id);
    const asked = invited.has(p.id);
    return (
      <View key={p.id} style={styles.row}>
        <View>
          <Avatar name={p.name} uri={p.avatar || undefined} size={36} />
          {p.status && DOT[p.status] && <View style={[styles.dot, { backgroundColor: DOT[p.status] }]} />}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <RText variant="label" numberOfLines={1}>
            {p.name}
          </RText>
          <RText variant="bodySmall" numberOfLines={1} color={said ? palette.rubyText : palette.textMuted}>
            {said ? t("Can't make it this time", "এবার আসতে পারছে না") : p.sub}
          </RText>
        </View>
        {atTable ? (
          <RText variant="bodySmall" color={colors.success}>
            {t("At the table", "টেবিলে আছে")}
          </RText>
        ) : (
          <Pressable
            disabled={(asked && !said) || !!sending}
            onPress={() => invite([p.id], p.id)}
            accessibilityRole="button"
            accessibilityLabel={asked && !said ? t(`${p.name} invited`, `${p.name}-কে ডাকা হয়েছে`) : t(`Invite ${p.name}`, `${p.name}-কে ডাকো`)}
            style={[styles.invite, asked && !said && styles.invited]}
          >
            {sending === p.id ? (
              <ActivityIndicator size="small" color={palette.night} />
            ) : (
              <RText variant="label" style={{ fontSize: 12 }} color={asked && !said ? palette.gold200 : palette.night}>
                {asked && !said ? t("Invited ✓", "ডাকা হয়েছে ✓") : said ? t("Ask again", "আবার ডাকো") : t("Invite", "ডাকো")}
              </RText>
            )}
          </Pressable>
        )}
      </View>
    );
  };

  return (
    <Sheet visible={visible} onClose={onClose} eyebrow={t(`Table code ${code}`, `টেবিল কোড ${code}`)} title={t("Invite friends", "বন্ধুদের ডাকো")}>
      <View style={{ gap: space.lg }}>
        <View style={{ gap: space.sm }}>
          <View style={styles.headRow}>
            <Caps style={{ flex: 1 }}>{t("Your friends", "তোমার বন্ধুরা")}</Caps>
            {onlineToAsk.length > 1 && (
              <RoyalButton
                label={t(`Invite all online (${onlineToAsk.length})`, `অনলাইনে সবাইকে ডাকো (${onlineToAsk.length})`)}
                height={32}
                sheen={false}
                loading={sending === "all"}
                disabled={!!sending}
                onPress={() => invite(onlineToAsk.map((f) => f.id), "all")}
              />
            )}
          </View>
          {friends === null ? (
            <ActivityIndicator color={palette.gold300} />
          ) : friendRows.length === 0 ? (
            <Pressable
              onPress={() => {
                onClose();
                router.push("/(home)/friends?tab=add" as never);
              }}
              accessibilityRole="link"
            >
              <RText variant="bodySmall" color={palette.textMuted}>
                {t("Add friends to invite them in one tap. ", "বন্ধু যোগ করলে এক ট্যাপে ডাকতে পারবে। ")}
                <RText variant="bodySmall" color={palette.gold300}>
                  {t("Add friends →", "বন্ধু যোগ করো →")}
                </RText>
              </RText>
            </Pressable>
          ) : (
            friendRows.map(row)
          )}
        </View>

        {recentRows.length > 0 && (
          <View style={{ gap: space.sm }}>
            <Caps>{t("Played with recently", "সম্প্রতি যাদের সাথে খেলেছ")}</Caps>
            {recentRows.map(row)}
          </View>
        )}

        {error && (
          <RText variant="bodySmall" color={palette.rubyText}>
            {error}
          </RText>
        )}

        <View style={styles.qrRow}>
          <View style={styles.qr}>
            {code ? <QRCode value={joinLink(code)} size={112} color={palette.night} backgroundColor={palette.ivory} /> : null}
          </View>
          <View style={{ flex: 1, gap: space.sm }}>
            <RText variant="bodySmall" color={palette.textSoft}>
              {room.friends_only
                ? t("Scan or open the link to land at this table. Only your friends and people you invite can sit.", "স্ক্যান করো বা লিংক খোলো। শুধু তোমার বন্ধু আর যাদের ডেকেছ তারাই বসতে পারবে।")
                : t(
                    "Friends scan this with their phone camera, or open the link you share, to land right at this table.",
                    "বন্ধুরা ফোনের ক্যামেরায় এটা স্ক্যান করলে বা তোমার পাঠানো লিংক খুললেই সোজা এই টেবিলে চলে আসবে।",
                  )}
            </RText>
            <RoyalButton
              label={t("Share link", "লিংক পাঠাও")}
              variant="glass"
              height={40}
              onPress={() => Share.share({ message: inviteMessage(room) }).catch(() => {})}
            />
          </View>
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  headRow: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 32 },
  qrRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  qr: { padding: 8, borderRadius: radius.md, backgroundColor: palette.ivory },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.hairline,
  },
  dot: { position: "absolute", right: -1, bottom: -1, width: 11, height: 11, borderRadius: 6, borderWidth: 2, borderColor: palette.night },
  invite: { minWidth: 84, alignItems: "center", paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: palette.gold300 },
  invited: { backgroundColor: "transparent", borderWidth: 1, borderColor: colors.hairlineStrong },
});
