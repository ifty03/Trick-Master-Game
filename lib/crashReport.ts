// Sends crashes to our own server (POST /api/client-errors), so they can be read
// without a Sentry account: GET /api/admin/errors with the admin key.

import { Platform } from "react-native";
import Constants from "expo-constants";
import { getApiToken, getApiUrl } from "@/lib/api";

let screen = "";
let sentThisRun = 0;
const recent = new Map<string, number>();

/** The screen on show, sent with a report (set by the root layout). */
export function setCrashScreen(path: string) {
  screen = path;
}

type Kind = "boundary" | "global" | "promise";

export function reportError(error: unknown, o: { kind: Kind; fatal?: boolean; extra?: string }) {
  if (__DEV__) return; // during development the red screen says it all
  const err = error instanceof Error ? error : new Error(String(error));
  const message = (err.message || err.name || "Unknown error").slice(0, 500);
  // At most one report of the same error every 30 s, and 20 per run.
  const now = Date.now();
  if ((recent.get(message) ?? 0) > now - 30_000 || sentThisRun >= 20) return;
  recent.set(message, now);
  sentThisRun += 1;

  void (async () => {
    try {
      const token = await getApiToken().catch(() => null);
      await fetch(`${getApiUrl()}/api/client-errors`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          message,
          stack: `${err.stack ?? ""}${o.extra ? `\n--\n${o.extra}` : ""}`.slice(0, 4000),
          kind: o.kind,
          fatal: !!o.fatal,
          platform: Platform.OS,
          app_version: Constants.expoConfig?.version ?? "",
          screen,
        }),
      });
    } catch {
      // Reporting must never cause another error.
    }
  })();
}

let installed = false;

/** Report uncaught errors, then let React Native handle them as before. */
export function installCrashReporting() {
  if (installed) return;
  installed = true;
  const EU = (globalThis as { ErrorUtils?: { getGlobalHandler: () => (e: unknown, fatal?: boolean) => void; setGlobalHandler: (h: (e: unknown, fatal?: boolean) => void) => void } }).ErrorUtils;
  if (!EU) return;
  const previous = EU.getGlobalHandler();
  EU.setGlobalHandler((e, fatal) => {
    reportError(e, { kind: "global", fatal });
    previous(e, fatal);
  });
}
