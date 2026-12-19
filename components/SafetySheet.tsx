// Report a table's name or a player, or block a player. Apple and Google ask for
// this wherever players can see names and tables made by strangers.

import React, { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { RoyalButton, RText, Sheet } from "@/components/royal";
import { apiFetch, ApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { palette, radius, space } from "@/theme/tokens";

export interface SafetyTarget {
  /** The player to report or block (a table's host, or someone at the table). */
  person?: { id: string; name: string };
  /** The table, when reporting its name. */
  room?: { id: string; name: string };
}

type Reason = "name" | "behaviour" | "cheating" | "other";
type Step = "menu" | "reason" | "block" | "done";

export const isBotUser = (id: string | undefined) => !!id && id.startsWith("bot:");

export function SafetySheet({
  target,
  onClose,
  onBlocked,
}: {
  target: SafetyTarget | null;
  onClose: () => void;
  /** Called after a block, e.g. to refresh the list of tables. */
  onBlocked?: (userId: string) => void;
}) {
  const t = useT();
  const [step, setStep] = useState<Step>("menu");
  const [about, setAbout] = useState<"room" | "person">("person");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneText, setDoneText] = useState("");

  // Start from the menu each time the sheet opens.
  useEffect(() => {
    if (target) {
      setStep("menu");
      setError(null);
      setBusy(false);
    }
  }, [target]);

  const person = target?.person && !isBotUser(target.person.id) ? target.person : undefined;
  const room = target?.room;

  const sendReport = async (reason: Reason) => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch("/reports", {
        method: "POST",
        body: JSON.stringify({
          reason,
          room_id: room?.id,
          target_user_id: about === "person" ? person?.id : undefined,
        }),
      });
      setDoneText(t("Thanks. We'll look at it soon.", "ধন্যবাদ। আমরা শিগগিরই দেখব।"));
      setStep("done");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t("Could not send the report", "রিপোর্ট পাঠানো গেল না"));
    } finally {
      setBusy(false);
    }
  };

  const doBlock = async () => {
    if (!person) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch("/profiles/block", { method: "POST", body: JSON.stringify({ user_id: person.id }) });
      onBlocked?.(person.id);
      setDoneText(
        t(
          `${person.name} is blocked. You won't see their tables or get their invites. Undo it in Settings.`,
          `${person.name} ব্লক হলো। তার টেবিল আর আমন্ত্রণ আর দেখবে না। সেটিংস থেকে ফেরানো যাবে।`
        )
      );
      setStep("done");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t("Could not block", "ব্লক করা গেল না"));
    } finally {
      setBusy(false);
    }
  };

  const title = room && !person ? room.name : person?.name ?? room?.name ?? "";

  return (
    <Sheet
      visible={!!target}
      onClose={onClose}
      eyebrow={t("Report or block", "রিপোর্ট বা ব্লক")}
      title={title}
      footer={<RoyalButton label={step === "done" ? t("Done", "ঠিক আছে") : t("Cancel", "বাতিল")} variant="ghost" onPress={onClose} style={{ flex: 1 }} />}
    >
      <View style={{ gap: space.sm }}>
        {step === "menu" && (
          <>
            {room && (
              <Option
                icon="flag-outline"
                label={t("Report this table's name", "এই টেবিলের নাম রিপোর্ট করো")}
                onPress={() => {
                  setAbout("room");
                  setStep("reason");
                }}
              />
            )}
            {person && (
              <Option
                icon="alert-circle-outline"
                label={t(`Report ${person.name}`, `${person.name}-কে রিপোর্ট করো`)}
                onPress={() => {
                  setAbout("person");
                  setStep("reason");
                }}
              />
            )}
            {person && <Option icon="ban-outline" danger label={t(`Block ${person.name}`, `${person.name}-কে ব্লক করো`)} onPress={() => setStep("block")} />}
          </>
        )}

        {step === "reason" && (
          <>
            <RText variant="bodySmall" color={palette.textMuted}>
              {t("What's wrong?", "সমস্যা কী?")}
            </RText>
            <Option icon="text-outline" label={t("Offensive name", "আপত্তিকর নাম")} onPress={() => sendReport("name")} disabled={busy} />
            {about === "person" && (
              <>
                <Option icon="sad-outline" label={t("Bad behaviour", "খারাপ আচরণ")} onPress={() => sendReport("behaviour")} disabled={busy} />
                <Option icon="eye-off-outline" label={t("Cheating", "প্রতারণা")} onPress={() => sendReport("cheating")} disabled={busy} />
              </>
            )}
            <Option icon="ellipsis-horizontal" label={t("Something else", "অন্য কিছু")} onPress={() => sendReport("other")} disabled={busy} />
          </>
        )}

        {step === "block" && person && (
          <>
            <RText color={palette.textSoft}>
              {t(
                `Block ${person.name}? You won't see tables they host, they can't invite you, and they won't show in your recent players.`,
                `${person.name}-কে ব্লক করবে? তার খোলা টেবিল দেখবে না, সে তোমাকে আমন্ত্রণ জানাতে পারবে না।`
              )}
            </RText>
            <RoyalButton label={t("Block", "ব্লক করো")} variant="ruby" loading={busy} onPress={doBlock} />
          </>
        )}

        {step === "done" && (
          <View style={styles.done}>
            <Ionicons name="checkmark-circle" size={36} color={palette.gold300} />
            <RText align="center" color={palette.textSoft}>
              {doneText}
            </RText>
          </View>
        )}

        {error && (
          <RText variant="bodySmall" color={palette.rubySoft}>
            {error}
          </RText>
        )}
      </View>
    </Sheet>
  );
}

function Option({
  icon,
  label,
  onPress,
  danger,
  disabled,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <RoyalButton
      label={label}
      variant="glass"
      onPress={onPress}
      disabled={disabled}
      icon={<Ionicons name={icon} size={18} color={danger ? palette.rubySoft : palette.gold300} />}
      style={[styles.option, danger && { borderColor: palette.rubySoft }]}
    />
  );
}

const styles = StyleSheet.create({
  option: { justifyContent: "flex-start", borderRadius: radius.lg },
  done: { alignItems: "center", gap: space.sm, paddingVertical: space.md },
});
