import { io, type Socket } from "socket.io-client";
import { getApiToken, getApiUrl } from "./api";
import { isLocalRoom, localSocket } from "./offline";

/**
 * Bump when the app and server stop understanding each other. The server can
 * then refuse older apps (MIN_PROTOCOL) and they show "Please update".
 */
export const PROTOCOL_VERSION = 1;

// "Please update" state, set when the server refuses this app version.
let updateRequired = false;
const updateListeners = new Set<() => void>();
export const updateRequiredStore = {
  get: () => updateRequired,
  subscribe: (fn: () => void) => {
    updateListeners.add(fn);
    return () => updateListeners.delete(fn);
  },
};

let socket: Socket | null = null;
/** The signed-in player, for the personal invite channel. */
let currentUserId: string | null = null;

/** The live connection for one table: the server's, or this phone's own for offline play. */
export function tableSocket(roomId?: string): Socket {
  return isLocalRoom(roomId) ? (localSocket(roomId) as unknown as Socket) : getSocket();
}

export function getSocket(): Socket {
  if (!socket) {
    socket = io(getApiUrl(), {
      transports: ["websocket", "polling"],
      autoConnect: true,
      // Sent on every (re)connect, so the server knows who this is and which app version.
      auth: (cb) => {
        getApiToken()
          .then((token) => cb({ token, v: PROTOCOL_VERSION }))
          .catch(() => cb({ v: PROTOCOL_VERSION }));
      },
    });
    socket.on("connect_error", (e) => {
      if (e.message === "update_required" && !updateRequired) {
        updateRequired = true;
        updateListeners.forEach((fn) => fn());
      }
    });
    // Re-join the personal channel after every reconnect.
    socket.on("connect", () => {
      if (currentUserId) socket?.emit("join:user", { userId: currentUserId });
    });
  }
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
    currentUserId = null;
    roomUsers.clear();
  }
}

/**
 * After sign-in: reconnect if the socket connected before there was a token,
 * so the server knows who this is.
 */
export function connectSignedIn() {
  const s = getSocket();
  if (s.connected) s.disconnect();
  s.connect();
}

/** Receive invites and rematch calls addressed to this player. */
export function joinUserChannel(userId: string) {
  currentUserId = userId;
  const s = getSocket();
  if (s.connected) s.emit("join:user", { userId });
}

export function joinLobby() {
  getSocket().emit("join:lobby");
}

// Screens join a room's channel on mount and leave on unmount. When one screen
// replaces another for the same room (game table → leaderboard), the new one
// mounts before the old one unmounts, so membership is counted: the channel is
// only left when the last screen using it goes away.
const roomUsers = new Map<string, number>();

export function joinRoomChannel(roomId: string, userId?: string) {
  roomUsers.set(roomId, (roomUsers.get(roomId) ?? 0) + 1);
  getSocket().emit("join:room", userId ? { roomId, userId } : roomId);
}

/** Join again after a reconnect, without counting another user of the room. */
export function rejoinRoomChannel(roomId: string, userId?: string) {
  getSocket().emit("join:room", userId ? { roomId, userId } : roomId);
}

export function leaveRoomChannel(roomId: string) {
  const left = (roomUsers.get(roomId) ?? 1) - 1;
  if (left > 0) {
    roomUsers.set(roomId, left);
    return;
  }
  roomUsers.delete(roomId);
  getSocket().emit("leave:room", roomId);
}
