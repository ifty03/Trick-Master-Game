import { useUser } from "@clerk/expo";
import { isLocalRoom, localMe } from "@/lib/offline";

/** Who you are at this table: your account, or just "you" at an offline one. */
export function useMyId(roomId?: string): string | undefined {
  const { user } = useUser();
  return isLocalRoom(roomId) ? localMe(roomId) : user?.id;
}
