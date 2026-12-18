import React, { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useUser } from "@clerk/expo";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { apiFetch } from "@/lib/api";
import { Caps, Dialog, Field, GlassPanel, RoyalButton, RText } from "@/components/royal";
import { palette, radius, space } from "@/theme/tokens";
import { useT } from "@/lib/i18n";

export default function UserProfileWrapper() {
  const t = useT();
  const { user } = useUser();
  const [username, setUsername] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [loading, setLoading] = useState(false);

  // Alert State
  const [alertConfig, setAlertConfig] = useState<{
    visible: boolean;
    type: "success" | "error" | "info";
    title: string;
    message: string;
  }>({
    visible: false,
    type: "info",
    title: "",
    message: "",
  });

  const showAlert = (type: "success" | "error" | "info", title: string, message: string) => {
    setAlertConfig({ visible: true, type, title, message });
  };

  useEffect(() => {
    if (user) {
      // Fallback to email username if Clerk username is null/empty
      const emailPrefix = user.emailAddresses[0]?.emailAddress?.split("@")[0] || "";
      setUsername(user.username || emailPrefix || "Player");
      setFirstName(user.firstName || "");
      setLastName(user.lastName || "");
    }
  }, [user]);

  if (!user) return null;

  const handleSave = async () => {
    if (!firstName.trim()) {
      showAlert("error", t("Error", "সমস্যা"), t("First name can't be empty", "নামের প্রথম অংশ খালি রাখা যাবে না"));
      return;
    }
    setLoading(true);
    try {
      const email = user.emailAddresses[0]?.emailAddress || "";
      const displayName = firstName.trim();

      // 1. Sync/Update details in the MongoDB backend first (validates uniqueness of display name/first name)
      await apiFetch("/profiles/sync", {
        method: "POST",
        body: JSON.stringify({
          username: displayName,
          email: email,
          avatarUrl: user.imageUrl,
        }),
      });

      // 2. Only if DB update succeeds, update Clerk details (username is read-only)
      await user.update({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
      });

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showAlert("success", t("Done", "হয়ে গেছে"), t("Profile updated.", "প্রোফাইল বদলানো হয়েছে।"));
    } catch (e: any) {
      console.error("Update profile error:", e);
      showAlert("error", t("Error", "সমস্যা"), e?.message || t("Failed to update your profile", "প্রোফাইল বদলানো গেল না"));
    } finally {
      setLoading(false);
    }
  };

  const email = user.emailAddresses[0]?.emailAddress || t("No email linked", "কোনো ইমেইল যুক্ত নেই");
  const changed = firstName.trim() !== (user.firstName || "") || lastName.trim() !== (user.lastName || "");

  return (
    <View style={styles.container}>
      <Caps style={styles.label}>{t("Your name at the table", "টেবিলে তোমার নাম")}</Caps>
      <GlassPanel radius={radius.xl} style={styles.card}>
        <View style={styles.nameRow}>
          <View style={{ flex: 1 }}>
            <Field label={t("First name", "নামের প্রথম অংশ")} value={firstName} onChangeText={setFirstName} placeholder={t("First name", "নামের প্রথম অংশ")} autoComplete="given-name" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label={t("Last name", "নামের শেষ অংশ")} value={lastName} onChangeText={setLastName} placeholder={t("Last name", "নামের শেষ অংশ")} autoComplete="family-name" />
          </View>
        </View>
        <View style={styles.readOnly}>
          <ReadOnly label={t("Username", "ইউজারনেম")} value={username} />
          <ReadOnly label={t("Email", "ইমেইল")} value={email} />
        </View>
        <RoyalButton label={t("Save changes", "সেভ করো")} onPress={handleSave} loading={loading} disabled={!changed || !firstName.trim()} />
      </GlassPanel>

      <Dialog
        visible={alertConfig.visible}
        onClose={() => setAlertConfig((prev) => ({ ...prev, visible: false }))}
        tone={alertConfig.type === "error" ? "ruby" : "gold"}
        icon={alertConfig.type === "success" ? "checkmark-circle-outline" : alertConfig.type === "error" ? "alert-circle-outline" : "information-circle-outline"}
        title={alertConfig.title}
        message={alertConfig.message}
        footer={<RoyalButton label="OK" onPress={() => setAlertConfig((prev) => ({ ...prev, visible: false }))} style={{ flex: 1 }} />}
      />
    </View>
  );
}

function ReadOnly({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.readOnlyRow}>
      <Caps style={{ width: 82 }}>{label}</Caps>
      <RText variant="bodySmall" color={palette.textSoft} numberOfLines={1} style={{ flex: 1 }}>
        {value}
      </RText>
      <Ionicons name="lock-closed-outline" size={12} color={palette.textFaint} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: "100%", gap: space.sm },
  label: { marginLeft: space.xs },
  card: { padding: space.lg, gap: space.lg },
  nameRow: { flexDirection: "row", gap: space.md },
  readOnly: { gap: space.sm, paddingHorizontal: space.xs },
  readOnlyRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
});
