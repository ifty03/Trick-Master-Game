// Opened by an invite link (trickmaster://join/ABC123), a rematch call or an
// invite banner. Finds the table, joins it (asking for the password only if
// needed), then goes to the waiting room.
import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useUser } from "@clerk/expo";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Field, GoldText, RoyalBackground, RoyalButton, RText } from "@/components/royal";
import { palette, space } from "@/theme/tokens";
import { apiFetch } from "@/lib/api";
import { joinTable } from "@/lib/invites";
import type { Room } from "@/types/game";
import { useT } from "@/lib/i18n";

const isRoomId = (v: string) => /^[a-f0-9]{24}$/i.test(v);

export default function JoinScreen() {
  const t = useT();
  const { code } = useLocalSearchParams<{ code: string }>();
  const { user } = useUser();
  const insets = useSafeAreaInsets();
  const username = user?.firstName || user?.username || user?.emailAddresses[0]?.emailAddress.split("@")[0] || "Player";

  const [room, setRoom] = useState<Room | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [askPassword, setAskPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  // The game has started: you can still watch it.
  const [started, setStarted] = useState(false);
  const watch = () => {
    if (!room) return;
    const tableCode = isRoomId(code ?? "") ? room.short_id : code;
    router.replace(`/(home)/watch/${room.id}${tableCode ? `?code=${encodeURIComponent(tableCode)}` : ""}` as never);
  };

  const attempt = useCallback(
    async (r: Room, pw?: string) => {
      setBusy(true);
      const res = await joinTable(r.id, username, pw);
      setBusy(false);
      if (res.ok) {
        router.replace(`/(home)/room/${r.id}`);
      } else if (res.needsPassword) {
        setAskPassword(true);
        setError(pw ? t("That password isn't right.", "পাসওয়ার্ড মেলেনি।") : null);
      } else {
        setError(res.message);
      }
    },
    [username, t],
  );

  useEffect(() => {
    if (!code) return;
    (async () => {
      try {
        const r = isRoomId(code)
          ? (await apiFetch<{ room: Room } | Room>(`/rooms/${code}`).then((d) => ("room" in d ? d.room : d)))
          : await apiFetch<Room>(`/rooms/search/${code.toUpperCase()}`);
        setRoom(r);
        if (r.status === "playing" && r.allow_spectators !== false && !r.practice) setStarted(true);
        else if (r.status !== "waiting") setError(t("This game has already started.", "এই খেলা শুরু হয়ে গেছে।"));
        else attempt(r);
      } catch {
        setError(t("No table found with that code. It may have closed.", "এই কোডে কোনো টেবিল নেই। হয়তো বন্ধ হয়ে গেছে।"));
      }
    })();
  }, [code, attempt]);

  return (
    <RoyalBackground style={{ paddingTop: insets.top + space.xl, paddingHorizontal: space.xl, gap: space.lg }}>
      <View style={{ alignItems: "center", gap: 4, marginTop: space.xxl }}>
        <RText variant="label" color={palette.gold300}>
          {code?.toUpperCase()}
        </RText>
        <GoldText variant="title" align="center">
          {room?.name ?? t("Finding the table…", "টেবিল খুঁজছি…")}
        </GoldText>
      </View>
      {!error && !askPassword && !started && <ActivityIndicator color={palette.gold300} />}
      {started && (
        <View style={{ gap: space.md }}>
          <RText variant="body" align="center" color={palette.textSoft}>
            {t("This game has already started. You can watch it live and grab a seat if they play again.", "খেলা শুরু হয়ে গেছে। লাইভ দেখতে পারো, আবার খেললে বসে পড়তে পারো।")}
          </RText>
          <RoyalButton label={t("Watch the game", "খেলাটা দেখো")} onPress={watch} />
          <RoyalButton label={t("Back to lobby", "লবিতে ফেরো")} variant="ghost" onPress={() => router.replace("/(home)/lobby")} />
        </View>
      )}
      {askPassword && (
        <View style={{ gap: space.md }}>
          <RText variant="body" align="center" color={palette.textSoft}>
            {t("This table is private. Ask the host for the password.", "এটা প্রাইভেট টেবিল। হোস্টের কাছে পাসওয়ার্ড চাও।")}
          </RText>
          <Field label={t("Password", "পাসওয়ার্ড")} password value={password} onChangeText={setPassword} autoFocus onSubmitEditing={() => room && attempt(room, password)} />
          <RoyalButton label={t("Join table", "টেবিলে বসো")} loading={busy} disabled={!password} onPress={() => room && attempt(room, password)} />
        </View>
      )}
      {error && (
        <RText variant="body" align="center" color={palette.rubyText}>
          {error}
        </RText>
      )}
      {(error || askPassword) && <RoyalButton label={t("Back to lobby", "লবিতে ফেরো")} variant="ghost" onPress={() => router.replace("/(home)/lobby")} />}
    </RoyalBackground>
  );
}
