// Settings → Blocked players: who you blocked, with Unblock.

import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import { Avatar, RoyalButton, RText, Sheet } from "@/components/royal";
import { apiFetch, ApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { palette, space } from "@/theme/tokens";

interface Blocked {
  clerk_user_id: string;
  username: string;
}

export function BlockedSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useT();
  const [list, setList] = useState<Blocked[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setList(await apiFetch<Blocked[]>("/profiles/blocked"));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t("Could not load the list", "তালিকা আনা গেল না"));
    }
  }, [t]);

  useEffect(() => {
    if (visible) load();
  }, [visible, load]);

  const unblock = async (id: string) => {
    setBusyId(id);
    try {
      await apiFetch(`/profiles/block/${encodeURIComponent(id)}`, { method: "DELETE" });
      setList((l) => (l ?? []).filter((b) => b.clerk_user_id !== id));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t("Could not unblock", "আনব্লক করা গেল না"));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      eyebrow={t("Safety", "নিরাপত্তা")}
      title={t("Blocked players", "ব্লক করা খেলোয়াড়")}
      footer={<RoyalButton label={t("Close", "বন্ধ")} variant="ghost" onPress={onClose} style={{ flex: 1 }} />}
    >
      <ScrollView contentContainerStyle={{ gap: space.sm }} showsVerticalScrollIndicator={false}>
        {!list && !error && <ActivityIndicator color={palette.gold300} />}
        {list?.length === 0 && (
          <RText color={palette.textMuted} align="center">
            {t("You haven't blocked anyone.", "তুমি কাউকে ব্লক করোনি।")}
          </RText>
        )}
        {list?.map((b) => (
          <View key={b.clerk_user_id} style={styles.row}>
            <Avatar name={b.username} size={34} />
            <RText variant="label" style={{ flex: 1 }} numberOfLines={1}>
              {b.username}
            </RText>
            <RoyalButton
              label={t("Unblock", "আনব্লক")}
              variant="glass"
              loading={busyId === b.clerk_user_id}
              onPress={() => unblock(b.clerk_user_id)}
            />
          </View>
        ))}
        {error && (
          <RText variant="bodySmall" color={palette.rubySoft}>
            {error}
          </RText>
        )}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: 4 },
});
