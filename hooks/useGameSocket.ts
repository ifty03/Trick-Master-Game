import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { useUser } from "@clerk/expo";
import { getSocket, joinLobby, joinRoomChannel, leaveRoomChannel, rejoinRoomChannel } from "@/lib/socket";
import { isLocalRoom, localSocket, watchTable } from "@/lib/offline";
import { useAuthContext } from "@/context/AuthContext";

type Handlers = {
  onLobbyUpdate?: () => void;
  onRoomUpdate?: (payload: unknown) => void;
  onRoomPlayers?: (players: unknown) => void;
  onGameState?: (gameState: unknown) => void;
  onRoastHit?: (e: { from_id: string; target_id: string; type: string }) => void;
  onRoastNickname?: (e: { from_id: string; target_id: string; nickname: string }) => void;
  onRoastRevenge?: (e: { from_id: string }) => void;
  onEmote?: (e: { from_id: string; emote: string }) => void;
  onRematch?: (e: import("@/lib/invites").InviteNote) => void;
};

export function useGameSocket(
  scope: "lobby" | "room" | "game",
  roomId: string | undefined,
  handlers: Handlers
) {
  const { isSocketReady } = useAuthContext();
  const { user } = useUser();
  const userId = user?.id;
  const handlersRef = useRef(handlers);

  useEffect(() => {
    handlersRef.current = handlers;
  }, [handlers]);

  // A table on this phone: its clock runs only while it is on screen.
  useEffect(() => {
    if (scope === "lobby" || !isLocalRoom(roomId)) return;
    const socket = localSocket(roomId);
    const h = handlersRef;
    const on: [string, (e: any) => void][] = [
      ["game:state", (e) => h.current.onGameState?.(e)],
      ["room:players", (e) => h.current.onRoomPlayers?.(e)],
      ["room:updated", (e) => h.current.onRoomUpdate?.(e)],
      ["roast:hit", (e) => h.current.onRoastHit?.(e)],
      ["roast:nickname", (e) => h.current.onRoastNickname?.(e)],
      ["roast:revenge", (e) => h.current.onRoastRevenge?.(e)],
      ["emote", (e) => h.current.onEmote?.(e)],
    ];
    on.forEach(([event, fn]) => socket.on(event, fn));
    const table = watchTable(roomId);
    if (AppState.currentState !== "background") table.resume();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") table.resume();
      else if (s === "background") table.pause();
    });
    return () => {
      sub.remove();
      on.forEach(([event, fn]) => socket.off(event, fn));
      table.pause();
    };
  }, [scope, roomId]);

  useEffect(() => {
    if (!isSocketReady || isLocalRoom(roomId)) return;

    const socket = getSocket();

    if (scope === "lobby") {
      joinLobby();
      const onLobby = () => handlersRef.current.onLobbyUpdate?.();
      socket.on("lobby:updated", onLobby);

      const handleConnect = () => {
        console.log("[useGameSocket] Lobby socket connected/reconnected, re-joining lobby");
        joinLobby();
      };
      socket.on("connect", handleConnect);

      return () => {
        socket.off("lobby:updated", onLobby);
        socket.off("connect", handleConnect);
      };
    }

    if (!roomId) return;

    joinRoomChannel(roomId, userId);

    const onRoom = (payload: unknown) => handlersRef.current.onRoomUpdate?.(payload);
    const onPlayers = (players: unknown) => handlersRef.current.onRoomPlayers?.(players);
    const onGame = (gameState: unknown) => handlersRef.current.onGameState?.(gameState);

    socket.on("room:updated", onRoom);
    socket.on("room:players", onPlayers);
    socket.on("game:state", onGame);
    const onHit = (e: any) => handlersRef.current.onRoastHit?.(e);
    const onNick = (e: any) => handlersRef.current.onRoastNickname?.(e);
    const onRevenge = (e: any) => handlersRef.current.onRoastRevenge?.(e);
    socket.on("roast:hit", onHit);
    socket.on("roast:nickname", onNick);
    socket.on("roast:revenge", onRevenge);
    const onEmote = (e: any) => handlersRef.current.onEmote?.(e);
    socket.on("emote", onEmote);
    const onRematch = (e: any) => handlersRef.current.onRematch?.(e);
    socket.on("rematch", onRematch);

    const handleConnect = () => {
      console.log(`[useGameSocket] Room socket connected/reconnected, re-joining room: ${roomId}`);
      rejoinRoomChannel(roomId, userId);
    };
    socket.on("connect", handleConnect);

    return () => {
      socket.off("room:updated", onRoom);
      socket.off("room:players", onPlayers);
      socket.off("game:state", onGame);
      socket.off("roast:hit", onHit);
      socket.off("roast:nickname", onNick);
      socket.off("roast:revenge", onRevenge);
      socket.off("emote", onEmote);
      socket.off("rematch", onRematch);
      socket.off("connect", handleConnect);
      leaveRoomChannel(roomId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, roomId, isSocketReady, userId]);
}

