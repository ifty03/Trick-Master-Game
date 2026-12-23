// How to play with friends nearby, and what to try when phones don't find each other.
import React from "react";
import { Linking, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Caps, RoyalButton, RText, Sheet } from "@/components/royal";
import { useT } from "@/lib/i18n";
import { palette, radius, space } from "@/theme/tokens";

type Icon = keyof typeof Ionicons.glyphMap;

export function NearbyHelp({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useT();
  const { height } = useWindowDimensions();

  const steps: [Icon, string, string][] = [
    [
      "wifi",
      t("Get on the same network", "একই নেটওয়ার্কে আসো"),
      t(
        "Join the same Wi-Fi. No Wi-Fi around? One of you turns on the phone's hotspot, and the others connect to it from their Wi-Fi settings.",
        "সবাই একই ওয়াইফাইতে যুক্ত হও। ওয়াইফাই নেই? একজন ফোনের হটস্পট চালু করো, বাকিরা ওয়াইফাই সেটিংস থেকে সেটায় যুক্ত হও।",
      ),
    ],
    [
      "home-outline",
      t("One person opens a table", "একজন টেবিল খোলো"),
      t("That phone is the host. The game runs on it, so keep the app open and the battery charged.", "সেই ফোনটা হোস্ট। খেলা ওই ফোনেই চলে, তাই অ্যাপ খোলা রাখো আর চার্জ দেখে নাও।"),
    ],
    [
      "search",
      t("The others find it", "বাকিরা খুঁজে নাও"),
      t("Tap Find a friend's table, then Join. Up to 10 can play.", "‘বন্ধুর টেবিল খোঁজো’ চেপে ‘যোগ দাও’ চাপো। সর্বোচ্চ ১০ জন খেলতে পারো।"),
    ],
    [
      "play",
      t("The host starts", "হোস্ট শুরু করো"),
      t("The rules are the same as online. The result is saved on every phone, and ratings don't change.", "নিয়ম অনলাইনের মতোই। ফলাফল সবার ফোনে থাকে, রেটিং বদলায় না।"),
    ],
  ];

  const fixes: [string, string][] = [
    [
      t("The phone says this Wi-Fi has no internet", "ফোন বলছে এই ওয়াইফাইতে ইন্টারনেট নেই"),
      t("That's fine. Choose to stay connected.", "সমস্যা নেই। যুক্ত থাকার অপশনটা বেছে নাও।"),
    ],
    [
      t("An iPhone can't find the table", "আইফোন টেবিল খুঁজে পাচ্ছে না"),
      t("Allow Local Network for Trick Master in the iPhone's Settings, then search again.", "আইফোনের Settings-এ Trick Master-এর Local Network চালু করে আবার খোঁজো।"),
    ],
    [
      t("Nobody can find the table", "কেউই টেবিল খুঁজে পাচ্ছে না"),
      t(
        "Turn off any VPN. Wi-Fi in cafés, offices and hostels often keeps phones apart: use a phone's hotspot instead. You can also type the number shown on the host's screen.",
        "VPN থাকলে বন্ধ করো। ক্যাফে, অফিস বা হোস্টেলের ওয়াইফাই অনেক সময় ফোনগুলোকে আলাদা রাখে, তখন কারও হটস্পট ব্যবহার করো। হোস্টের স্ক্রিনের নম্বরটা লিখেও যোগ দেওয়া যায়।",
      ),
    ],
    [
      t("Will the hotspot use my data?", "হটস্পটে কি আমার ডেটা খরচ হবে?"),
      t(
        "The game uses none. Other apps on your friends' phones might, so turn mobile data off on an Android hotspot phone. An iPhone's hotspot needs mobile data switched on.",
        "খেলায় কোনো ডেটা লাগে না। তবে বন্ধুদের ফোনের অন্য অ্যাপ ডেটা নিতে পারে, তাই হটস্পটের ফোন অ্যান্ড্রয়েড হলে মোবাইল ডেটা বন্ধ রাখো। আইফোনের হটস্পটে মোবাইল ডেটা চালু থাকতে হয়।",
      ),
    ],
    [
      t("Someone's app closed", "কারও অ্যাপ বন্ধ হয়ে গেছে"),
      t(
        "Open this page again. A friend taps Get back in, the host taps Open it again. Seats, cards and scores are kept.",
        "আবার এই পাতায় আসো। বন্ধু ‘খেলায় ফেরো’ চাপো, হোস্ট ‘আবার খোলো’ চাপো। জায়গা, কার্ড আর স্কোর সব থাকে।",
      ),
    ],
  ];

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      eyebrow={t("No internet needed", "ইন্টারনেট লাগবে না")}
      title={t("Playing with friends nearby", "পাশের বন্ধুদের সাথে খেলা")}
      footer={<RoyalButton label={t("Got it", "বুঝেছি")} onPress={onClose} style={{ flex: 1 }} />}
    >
      <ScrollView style={{ maxHeight: height * 0.56 }} contentContainerStyle={{ gap: space.lg, paddingBottom: space.md }} showsVerticalScrollIndicator={false}>
        {steps.map(([icon, title, body], i) => (
          <View key={icon} style={styles.step}>
            <View style={styles.icon}>
              <Ionicons name={icon} size={17} color={palette.gold300} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <RText variant="label">{`${i + 1}. ${title}`}</RText>
              <RText variant="bodySmall" color={palette.textSoft}>{body}</RText>
            </View>
          </View>
        ))}
        <Caps color={palette.gold300}>{t("If something goes wrong", "সমস্যা হলে")}</Caps>
        {fixes.map(([title, body]) => (
          <View key={title} style={{ gap: 2 }}>
            <RText variant="label">{title}</RText>
            <RText variant="bodySmall" color={palette.textSoft}>{body}</RText>
          </View>
        ))}
        {Platform.OS === "ios" && (
          <RoyalButton label={t("Open iPhone Settings", "আইফোনের Settings খোলো")} variant="ghost" height={44} onPress={() => Linking.openSettings().catch(() => {})} />
        )}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  step: { flexDirection: "row", gap: space.md },
  icon: {
    width: 34,
    height: 34,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: palette.gold500,
    alignItems: "center",
    justifyContent: "center",
  },
});
