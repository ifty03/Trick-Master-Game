// The phone's side of nearby play (modules/nearby-link). It is missing on the
// web and in app versions built before it existed, so always check for null.
import { requireOptionalNativeModule } from "expo";

export interface Address {
  name: string;
  address: string;
  prefix: number;
}

interface Events {
  onAccept: { id: number; address: string };
  onLine: { id: number; text: string };
  onClose: { id: number };
}

export interface NearbyNative {
  getAddresses(): Promise<Address[]>;
  listen(port: number): Promise<number>;
  connect(host: string, port: number, timeoutMs: number): Promise<number>;
  scan(hosts: string[], port: number, timeoutMs: number): Promise<string[]>;
  send(id: number, text: string): void;
  close(id: number): Promise<void>;
  stop(): Promise<void>;
  addListener<E extends keyof Events>(event: E, fn: (e: Events[E]) => void): { remove: () => void };
}

export const nearbyNative = requireOptionalNativeModule<NearbyNative>("NearbyLink");
