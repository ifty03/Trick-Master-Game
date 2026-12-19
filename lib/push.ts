// Push notifications: "Your turn" while the app is in the background, invites
// and rematches. The server sends them through Expo's push service.
import { AppState, Platform } from "react-native";
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import Constants from "expo-constants";
import { router } from "expo-router";
import { apiFetch } from "@/lib/api";
import { getSocket } from "@/lib/socket";

let savedToken: string | null = null;
let asked = false;

// A notification arriving while the app is open is shown as a quiet banner.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

/**
 * Ask for permission (once per app run) and save this phone's push token on
 * the server. Called when it's useful: sitting down at a table.
 */
export async function registerForPush() {
  if (asked || Platform.OS === "web" || !Device.isDevice) return;
  asked = true;
  try {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "Game",
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 180, 120, 180],
      });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== "granted") status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== "granted") return;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const { data: token } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    savedToken = token;
    await apiFetch("/profiles/push-token", { method: "POST", body: JSON.stringify({ token }) });
  } catch (e) {
    console.warn("[push] registration failed:", e);
  }
}

/** On sign-out: stop pushes to this phone for that account. */
export async function unregisterPush() {
  if (!savedToken) return;
  const token = savedToken;
  savedToken = null;
  asked = false;
  await apiFetch("/profiles/push-token", { method: "DELETE", body: JSON.stringify({ token }) }).catch(() => {});
}

function openFromNotification(data: unknown) {
  const d = data as { type?: string; room_id?: string } | undefined;
  if (d?.type === "friend_request") return router.push("/(home)/friends?tab=requests" as never);
  if (d?.type === "friend_accept") return router.push("/(home)/friends" as never);
  if (!d?.room_id) return;
  if (d.type === "invite") router.push(`/(home)/join/${d.room_id}`);
  else if (d.type === "turn") router.push(`/(home)/game/${d.room_id}` as never);
}

/**
 * Start listening: notification taps open the table, and the server is told
 * when the app goes to the background so it knows when to push "Your turn".
 * Returns a cleanup function.
 */
export function startPushListeners() {
  if (Platform.OS === "web") return () => {};
  const tap = Notifications.addNotificationResponseReceivedListener((r) => openFromNotification(r.notification.request.content.data));
  // Opened by tapping a notification while the app was closed.
  Notifications.getLastNotificationResponseAsync()
    .then((r) => r && openFromNotification(r.notification.request.content.data))
    .catch(() => {});

  const report = (state: string) => getSocket().emit("presence", { background: state !== "active" });
  const sub = AppState.addEventListener("change", report);
  const onConnect = () => report(AppState.currentState);
  getSocket().on("connect", onConnect);

  return () => {
    tap.remove();
    sub.remove();
    getSocket().off("connect", onConnect);
  };
}
