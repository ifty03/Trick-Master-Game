// Friends: your friends (playing and online first), requests both ways, and adding
// people by friend code, name, share link or from recent games.
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Share, StyleSheet, View } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Avatar, Caps, Dialog, Field, GlassPanel, IconButton, Medallion, RoyalBackground, RoyalButton, RText, Rise, ScreenHeader } from "@/components/royal";
import { apiFetch, ApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { registerForPush } from "@/lib/push";
import type { RecentPlayer } from "@/lib/invites";
import {
  acceptRequest,
  cancelRequest,
  declineRequest,
  friendShareMessage,
  loadFriends,
  prettyCode,
  relationsOf,
  removeFriend,
  searchPlayers,
  sendFriendRequest,
  statusLine,
  useFriendsEvents,
  type FoundPlayer,
  type Friend,
  type FriendsData,
  type FriendStatus,
  type Relation,
} from "@/lib/friends";
import { colors, fonts, palette, radius, space } from "@/theme/tokens";

type Tab = "friends" | "requests" | "add";

const DOT: Record<FriendStatus, string> = {
  playing: palette.gold300,
  table: palette.gold300,
  online: colors.success,
  away: palette.gold600,
  offline: palette.textFaint,
};

export default function FriendsScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === "requests" || params.tab === "add" ? params.tab : "friends");
  const [data, setData] = useState<FriendsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; bad?: boolean } | null>(null);
  const [removing, setRemoving] = useState<Friend | null>(null);

  // Add tab
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<FoundPlayer[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [recent, setRecent] = useState<FoundPlayer[] | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setData(await loadFriends());
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t("Couldn't load your friends", "বন্ধুদের তালিকা আনা গেল না"));
    }
  }, [t]);

  useFocusEffect(
    useCallback(() => {
      load();
      // Friends send requests and invites: ask for notifications here too.
      registerForPush();
    }, [load]),
  );
  useFriendsEvents(load);

  // Friends' status changes on its own (games start and end): refresh while open.
  useFocusEffect(
    useCallback(() => {
      const id = setInterval(load, 30_000);
      return () => clearInterval(id);
    }, [load]),
  );

  const loadRecent = useCallback(async () => {
    try {
      const players = await apiFetch<RecentPlayer[]>("/profiles/recent");
      const rel = players.length ? await relationsOf(players.map((p) => p.clerk_user_id)) : {};
      setRecent(players.map((p) => ({ ...p, relation: (rel[p.clerk_user_id] ?? "none") as Relation })));
    } catch {
      setRecent([]);
    }
  }, []);

  useEffect(() => {
    if (tab === "add" && recent === null) loadRecent();
  }, [tab, recent, loadRecent]);

  // Search as you type, a moment after the last key.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults(null);
      return;
    }
    setSearching(true);
    const id = setTimeout(async () => {
      try {
        setResults(await searchPlayers(q));
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 350);
    return () => clearTimeout(id);
  }, [query]);

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([load(), tab === "add" ? loadRecent() : null]);
    setRefreshing(false);
  };

  /** Run an action for one row; show the server's message if it fails. */
  const act = async (key: string, fn: () => Promise<unknown>, done?: string) => {
    setBusy(key);
    setNotice(null);
    try {
      await fn();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      if (done) setNotice({ text: done });
      await load();
      // Keep search and recent lists in step with what just changed.
      if (results) setResults(await searchPlayers(query.trim()).catch(() => results));
      if (recent) loadRecent();
    } catch (e) {
      setNotice({ text: e instanceof ApiError ? e.message : t("Something went wrong. Try again.", "কিছু একটা ভুল হলো। আবার চেষ্টা করো।"), bad: true });
    } finally {
      setBusy(null);
    }
  };

  const add = (p: FoundPlayer) =>
    act(p.clerk_user_id, () => sendFriendRequest({ user_id: p.clerk_user_id }), t(`Request sent to ${p.username}`, `${p.username}-কে অনুরোধ পাঠানো হলো`));

  const share = () => data && Share.share({ message: friendShareMessage(data.code) }).catch(() => {});

  const incoming = data?.incoming.length ?? 0;
  const online = useMemo(() => (data?.friends ?? []).filter((f) => f.status !== "offline").length, [data]);

  return (
    <RoyalBackground>
      <View style={{ flex: 1, paddingTop: insets.top }}>
        <ScreenHeader title={t("Friends", "বন্ধুরা")} onBack={() => router.back()} />

        <View style={styles.tabs} accessibilityRole="tablist">
          {(
            [
              ["friends", t("Friends", "বন্ধু"), data ? data.friends.length : null],
              ["requests", t("Requests", "অনুরোধ"), incoming || null],
              ["add", t("Add", "যোগ করো"), null],
            ] as const
          ).map(([key, label, n]) => (
            <Pressable
              key={key}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                setTab(key);
                setNotice(null);
              }}
              style={[styles.tab, tab === key && styles.tabOn]}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === key }}
            >
              <RText variant="label" color={tab === key ? colors.textOnGold : palette.gold200}>
                {label}
              </RText>
              {n != null && n > 0 && (
                <View style={[styles.count, key === "requests" && styles.countHot, tab === key && styles.countOn]}>
                  <RText variant="bodySmall" style={styles.countText} color={key === "requests" || tab === key ? "#fff" : palette.gold200}>
                    {n}
                  </RText>
                </View>
              )}
            </Pressable>
          ))}
        </View>

        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xxl }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={palette.gold300} />}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {notice && (
            <RText variant="bodySmall" align="center" color={notice.bad ? colors.danger : colors.success} style={styles.notice}>
              {notice.text}
            </RText>
          )}

          {!data && !error && <ActivityIndicator color={palette.gold300} size="large" style={{ marginTop: space.xxl }} />}
          {error && !data && (
            <Rise style={styles.empty}>
              <Medallion size={78} icon="cloud-offline-outline" spin={false} />
              <RText color={colors.danger} align="center">
                {error}
              </RText>
              <RoyalButton label={t("Try again", "আবার চেষ্টা করো")} variant="glass" onPress={load} />
            </Rise>
          )}

          {data && tab === "friends" && (
            <>
              {data.friends.length === 0 ? (
                <Rise style={styles.empty}>
                  <Medallion size={78} icon="people-outline" spin={false} />
                  <RText variant="heading" align="center">
                    {t("No friends yet", "এখনো কোনো বন্ধু নেই")}
                  </RText>
                  <RText color={palette.textMuted} align="center">
                    {t("Add the people you play with, then invite them to your tables in one tap.", "যাদের সাথে খেলো তাদের যোগ করো, তারপর এক ট্যাপে টেবিলে ডাকো।")}
                  </RText>
                  <RoyalButton label={t("Add friends", "বন্ধু যোগ করো")} onPress={() => setTab("add")} icon={<Ionicons name="person-add" size={15} color={colors.textOnGold} />} />
                </Rise>
              ) : (
                <>
                  {online > 0 && <Caps style={styles.section}>{t(`Online now · ${online}`, `এখন অনলাইনে · ${online}`)}</Caps>}
                  {data.friends.map((f, i) => {
                    const first = online > 0 && i === online;
                    return (
                      <React.Fragment key={f.clerk_user_id}>
                        {first && <Caps style={styles.section}>{t("Offline", "অফলাইনে")}</Caps>}
                        <GlassPanel radius={radius.lg} style={styles.row}>
                          <View>
                            <Avatar name={f.username} uri={f.avatar_url || null} size={44} />
                            <View style={[styles.dot, { backgroundColor: DOT[f.status] }]} />
                          </View>
                          <View style={styles.rowText}>
                            <RText numberOfLines={1} style={styles.name}>
                              {f.username}
                            </RText>
                            <RText variant="bodySmall" numberOfLines={1} color={f.status === "offline" ? palette.textFaint : palette.textMuted}>
                              {statusLine(f, t)}
                            </RText>
                          </View>
                          {f.activity?.kind === "table" && (
                            <RoyalButton
                              label={t("Join", "যোগ দাও")}
                              height={34}
                              sheen={false}
                              onPress={() => router.push(`/(home)/join/${f.activity!.room_id}`)}
                            />
                          )}
                          {f.activity?.kind === "playing" && f.activity.watchable !== false && (
                            <RoyalButton
                              label={t("Watch", "দেখো")}
                              variant="glass"
                              icon={<Ionicons name="eye-outline" size={15} color={palette.gold200} />}
                              height={34}
                              sheen={false}
                              onPress={() => router.push(`/(home)/watch/${f.activity!.room_id}` as never)}
                            />
                          )}
                          <IconButton icon="ellipsis-horizontal" size={34} label={t(`More for ${f.username}`, `${f.username}: আরও`)} onPress={() => setRemoving(f)} />
                        </GlassPanel>
                      </React.Fragment>
                    );
                  })}
                </>
              )}
            </>
          )}

          {data && tab === "requests" && (
            <>
              {data.incoming.length === 0 && data.outgoing.length === 0 && (
                <Rise style={styles.empty}>
                  <Medallion size={78} icon="mail-open-outline" spin={false} />
                  <RText color={palette.textMuted} align="center">
                    {t("No requests right now.", "এখন কোনো অনুরোধ নেই।")}
                  </RText>
                </Rise>
              )}
              {data.incoming.length > 0 && <Caps style={styles.section}>{t("Asking to be your friend", "বন্ধু হতে চায়")}</Caps>}
              {data.incoming.map((r) => (
                <GlassPanel key={r.id} radius={radius.lg} style={styles.row}>
                  <Avatar name={r.player.username} uri={r.player.avatar_url || null} size={44} />
                  <View style={styles.rowText}>
                    <RText numberOfLines={1} style={styles.name}>
                      {r.player.username}
                    </RText>
                  </View>
                  <RoyalButton
                    label={t("Accept", "গ্রহণ")}
                    height={34}
                    sheen={false}
                    loading={busy === r.id}
                    disabled={!!busy && busy !== r.id}
                    onPress={() => act(r.id, () => acceptRequest(r.id), t(`You and ${r.player.username} are friends now`, `তুমি আর ${r.player.username} এখন বন্ধু`))}
                  />
                  <IconButton
                    icon="close"
                    size={34}
                    label={t(`Decline ${r.player.username}`, `${r.player.username}-এর অনুরোধ বাতিল`)}
                    onPress={() => !busy && act(r.id + ":no", () => declineRequest(r.id))}
                  />
                </GlassPanel>
              ))}
              {data.outgoing.length > 0 && <Caps style={styles.section}>{t("Sent by you", "তোমার পাঠানো")}</Caps>}
              {data.outgoing.map((r) => (
                <GlassPanel key={r.id} radius={radius.lg} style={styles.row}>
                  <Avatar name={r.player.username} uri={r.player.avatar_url || null} size={40} />
                  <View style={styles.rowText}>
                    <RText numberOfLines={1} style={styles.name}>
                      {r.player.username}
                    </RText>
                    <RText variant="bodySmall" color={palette.textMuted}>
                      {t("Waiting for them to accept", "তাদের গ্রহণের অপেক্ষা")}
                    </RText>
                  </View>
                  <RoyalButton
                    label={t("Cancel", "বাতিল")}
                    variant="ghost"
                    height={34}
                    loading={busy === r.id}
                    disabled={!!busy && busy !== r.id}
                    onPress={() => act(r.id, () => cancelRequest(r.id))}
                  />
                </GlassPanel>
              ))}
            </>
          )}

          {data && tab === "add" && (
            <>
              <GlassPanel radius={radius.xl} style={styles.codeCard}>
                <Caps>{t("Your friend code", "তোমার ফ্রেন্ড কোড")}</Caps>
                <RText style={styles.code} accessibilityLabel={data.code.split("").join(" ")} selectable>
                  {prettyCode(data.code)}
                </RText>
                <RText variant="bodySmall" align="center" color={palette.textMuted}>
                  {t("Share it, or the link, so friends can add you.", "কোড বা লিংক পাঠাও, বন্ধুরা তোমাকে যোগ করতে পারবে।")}
                </RText>
                <RoyalButton label={t("Share my code", "কোড শেয়ার করো")} onPress={share} icon={<Ionicons name="share-social" size={15} color={colors.textOnGold} />} style={{ alignSelf: "stretch" }} />
              </GlassPanel>

              <Field
                icon="search"
                placeholder={t("Friend code or username", "ফ্রেন্ড কোড বা ইউজারনেম")}
                value={query}
                onChangeText={setQuery}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
              />
              {searching && <ActivityIndicator color={palette.gold300} style={{ marginTop: space.sm }} />}
              {!searching && results && results.length === 0 && (
                <RText variant="bodySmall" align="center" color={palette.textMuted}>
                  {t("No one found. Check the spelling or ask for their code.", "কাউকে পাওয়া গেল না। বানান দেখো বা কোডটা চেয়ে নাও।")}
                </RText>
              )}
              {results?.map((p) => (
                <PlayerRow key={p.clerk_user_id} p={p} busy={busy} onAdd={add} onOpenRequests={() => setTab("requests")} />
              ))}

              {!results && (
                <>
                  <Caps style={styles.section}>{t("Played with recently", "সম্প্রতি একসাথে খেলেছ")}</Caps>
                  {recent === null && <ActivityIndicator color={palette.gold300} />}
                  {recent?.length === 0 && (
                    <RText variant="bodySmall" color={palette.textMuted}>
                      {t("People you play with will show up here.", "যাদের সাথে খেলবে তারা এখানে দেখা যাবে।")}
                    </RText>
                  )}
                  {recent?.map((p) => (
                    <PlayerRow key={p.clerk_user_id} p={p} busy={busy} onAdd={add} onOpenRequests={() => setTab("requests")} />
                  ))}
                </>
              )}
            </>
          )}
        </ScrollView>
      </View>

      <Dialog
        visible={!!removing}
        onClose={() => setRemoving(null)}
        icon="person-remove-outline"
        tone="ruby"
        title={removing ? t(`Remove ${removing.username}?`, `${removing.username}-কে সরাবে?`) : ""}
        message={t("You'll stop being friends. You can add each other again later.", "তোমরা আর বন্ধু থাকবে না। পরে আবার যোগ করতে পারবে।")}
        footer={
          <>
            <RoyalButton label={t("Keep", "রাখো")} variant="ghost" onPress={() => setRemoving(null)} style={{ flex: 1 }} />
            <RoyalButton
              label={t("Remove", "সরাও")}
              variant="ruby"
              loading={!!removing && busy === removing.clerk_user_id}
              onPress={async () => {
                const f = removing;
                if (!f) return;
                await act(f.clerk_user_id, () => removeFriend(f.clerk_user_id));
                setRemoving(null);
              }}
              style={{ flex: 1 }}
            />
          </>
        }
      />
    </RoyalBackground>
  );
}

/** A search result or recent player, with the right button for how you're related. */
function PlayerRow({
  p,
  busy,
  onAdd,
  onOpenRequests,
}: {
  p: FoundPlayer;
  busy: string | null;
  onAdd: (p: FoundPlayer) => void;
  onOpenRequests: () => void;
}) {
  const t = useT();
  return (
    <GlassPanel radius={radius.lg} style={styles.row}>
      <Avatar name={p.username} uri={p.avatar_url || null} size={40} />
      <View style={styles.rowText}>
        <RText numberOfLines={1} style={styles.name}>
          {p.username}
        </RText>
      </View>
      {p.relation === "none" && (
        <RoyalButton
          label={t("Add", "যোগ করো")}
          height={34}
          sheen={false}
          loading={busy === p.clerk_user_id}
          disabled={!!busy && busy !== p.clerk_user_id}
          onPress={() => onAdd(p)}
          icon={<Ionicons name="person-add" size={13} color={colors.textOnGold} />}
        />
      )}
      {p.relation === "outgoing" && (
        <RText variant="bodySmall" color={palette.textMuted}>
          {t("Request sent", "অনুরোধ গেছে")}
        </RText>
      )}
      {p.relation === "incoming" && <RoyalButton label={t("Respond", "উত্তর দাও")} height={34} sheen={false} onPress={onOpenRequests} />}
      {p.relation === "friends" && (
        <View style={styles.friendTag}>
          <Ionicons name="checkmark" size={13} color={colors.success} />
          <RText variant="bodySmall" color={colors.success}>
            {t("Friends", "বন্ধু")}
          </RText>
        </View>
      )}
    </GlassPanel>
  );
}

const styles = StyleSheet.create({
  tabs: {
    flexDirection: "row",
    marginHorizontal: space.xl,
    marginBottom: space.md,
    padding: 3,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.glassFill,
  },
  tab: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 8, borderRadius: radius.pill },
  tabOn: { backgroundColor: palette.gold300 },
  count: { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, alignItems: "center", justifyContent: "center", backgroundColor: colors.glassFillStrong },
  countHot: { backgroundColor: palette.ruby },
  countOn: { backgroundColor: palette.wine600 },
  countText: { fontSize: 11, lineHeight: 14, fontFamily: fonts.bodyBold },
  content: { paddingHorizontal: space.xl, gap: space.sm },
  notice: { marginBottom: space.xs },
  empty: { alignItems: "center", gap: space.md, marginTop: space.xxl, paddingHorizontal: space.lg },
  section: { marginTop: space.md, marginBottom: space.xxs },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontFamily: fonts.bodyBold },
  dot: {
    position: "absolute",
    right: -1,
    bottom: -1,
    width: 13,
    height: 13,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: palette.night,
  },
  codeCard: { alignItems: "center", gap: space.sm, padding: space.lg, marginBottom: space.sm },
  code: { fontFamily: fonts.display, fontSize: 38, lineHeight: 46, letterSpacing: 6, color: palette.gold200 },
  friendTag: { flexDirection: "row", alignItems: "center", gap: 4 },
});
