import { tNow } from "@/lib/i18n";
import { localRequest, LocalError } from "@/lib/offline";
import { say } from "@/lib/offline/say";

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:5000";

type GetToken = () => Promise<string | null>;

let getTokenFn: GetToken = async () => null;

export function setApiTokenGetter(fn: GetToken) {
  getTokenFn = fn;
}

/** The signed-in user's session token, or null when signed out. */
export function getApiToken(): Promise<string | null> {
  return getTokenFn();
}

export function getApiUrl(): string {
  return API_URL.replace(/\/$/, "");
}

export class ApiError extends Error {
  status: number;
  /** A machine-readable reason, when the server sends one. */
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const GATEWAY = new Set([502, 503, 504]);

/** How long to wait for the server. A free-plan server can take ~50 s to wake up. */
const TIMEOUT_MS = 25_000;

function friendlyNetworkError(timedOut: boolean) {
  return new ApiError(
    timedOut
      ? tNow("The server is taking too long. It may be waking up: try again in a moment.", "সার্ভার সাড়া দিতে দেরি করছে। একটু পরে আবার চেষ্টা করো।")
      : tNow("Can't reach the server. Check your internet and try again.", "সার্ভারে পৌঁছানো যাচ্ছে না। ইন্টারনেট দেখে আবার চেষ্টা করো।"),
    0
  );
}

async function fetchOnce(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch {
    throw friendlyNetworkError(controller.signal.aborted);
  } finally {
    clearTimeout(timer);
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  // A table on this phone (offline play) answers for itself.
  const local = localRequest(path, options);
  if (local) {
    return (await local.catch((e) => {
      throw e instanceof LocalError ? new ApiError(say(e.message), e.status) : e;
    })) as T;
  }

  const token = await getTokenFn();
  const headers = new Headers(options.headers);
  headers.set("Content-Type", "application/json");
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const url = `${getApiUrl()}/api${path}`;
  const init = { ...options, headers };
  // Reading is safe to repeat once; a move or other change is not.
  const canRetry = (options.method ?? "GET").toUpperCase() === "GET";
  let res: Response;
  try {
    res = await fetchOnce(url, init);
  } catch (e) {
    if (!canRetry) throw e;
    res = await fetchOnce(url, init);
  }
  // 502/503/504 come from the host while the server starts or restarts.
  if (canRetry && GATEWAY.has(res.status)) {
    await new Promise((r) => setTimeout(r, 3000));
    res = await fetchOnce(url, init);
  }

  const body = await res.json().catch(() => ({}));

  if (!res.ok) {
    const fallback =
      res.status === 429
        ? tNow("Too many requests. Please wait a moment and try again.", "অনেক বেশি অনুরোধ। একটু অপেক্ষা করে আবার চেষ্টা করো।")
        : GATEWAY.has(res.status)
          ? tNow("The game server is starting up or offline. Try again in a minute.", "গেম সার্ভার চালু হচ্ছে বা বন্ধ আছে। এক মিনিট পরে আবার চেষ্টা করো।")
          : res.status === 401
            ? tNow("Your sign-in has expired. Please sign in again.", "তোমার সাইন-ইনের মেয়াদ শেষ। আবার সাইন ইন করো।")
            : tNow(`Something went wrong (error ${res.status}). Please try again.`, `কিছু একটা গোলমাল হয়েছে (ত্রুটি ${res.status})। আবার চেষ্টা করো।`);
    const b = body as { error?: string; code?: string };
    throw new ApiError(b.error ?? fallback, res.status, typeof b.code === "string" ? b.code : undefined);
  }

  return body as T;
}
