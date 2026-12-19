// Push notifications: "Your turn" while the app is in the background, invites
// and rematches. The server sends them through Expo's push service.
import { AppState, Platform } from "react-native";
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import Constants from "expo-constants";
import { router } from "expo-router";
import { apiFetch } from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { tNow } from "@/lib/i18n";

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
      // Table invites: shown on top of whatever is open, like a call.
      await Notifications.setNotificationChannelAsync("invites", {
        name: "Table invites",
        description: "When a friend invites you to a table",
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 150, 250],
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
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

/** Join / Decline buttons on invite notifications. */
async function setUpInviteButtons() {
  await Notifications.setNotificationCategoryAsync("invite", [
    { identifier: "join", buttonTitle: tNow("Join", "যোগ দাও"), options: { opensAppToForeground: true } },
    { identifier: "decline", buttonTitle: tNow("Decline", "না"), options: { opensAppToForeground: false, isDestructive: true } },
  ]).catch(() => {});
}

/** Remove any invite notification for this table that is still showing. */
export async function dismissInvite(roomId: string) {
  if (Platform.OS === "web") return;
  try {
    const shown = await Notifications.getPresentedNotificationsAsync();
    for (const n of shown) {
      const d = n.request.content.data as { type?: string; room_id?: string } | undefined;
      if (d?.type === "invite" && d.room_id === roomId) await Notifications.dismissNotificationAsync(n.request.identifier);
    }
  } catch {
    // Nothing to tidy.
  }
}

export const declineInvite = (roomId: string) =>
  apiFetch(`/rooms/${roomId}/invite/decline`, { method: "POST" }).catch(() => {});

function respond(r: Notifications.NotificationResponse) {
  const data = r.notification.request.content.data as { type?: string; room_id?: string } | undefined;
  if (data?.type === "invite" && data.room_id && r.actionIdentifier === "decline") {
    declineInvite(data.room_id);
    Notifications.dismissNotificationAsync(r.notification.request.identifier).catch(() => {});
    return;
  }
  openFromNotification(data);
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
  setUpInviteButtons();
  const tap = Notifications.addNotificationResponseReceivedListener(respond);
  // Opened by tapping a notification (or one of its buttons) while the app was closed.
  Notifications.getLastNotificationResponseAsync()
    .then((r) => {
      if (!r) return;
      respond(r);
      Notifications.clearLastNotificationResponseAsync?.().catch(() => {});
    })
    .catch(() => {});

  // An invite that lapsed (the game started or the table closed): clear it.
  const onGone = (p: { room_id?: string }) => p?.room_id && dismissInvite(p.room_id);
  getSocket().on("invite:gone", onGone);

  const report = (state: string) => getSocket().emit("presence", { background: state !== "active" });
  const sub = AppState.addEventListener("change", report);
  const onConnect = () => report(AppState.currentState);
  getSocket().on("connect", onConnect);

  return () => {
    tap.remove();
    sub.remove();
    getSocket().off("connect", onConnect);
    getSocket().off("invite:gone", onGone);
  };
}
