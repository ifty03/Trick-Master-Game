import type { DuelResult } from "@/types/game";

const signed = (n: number) => `${n < 0 ? "−" : "+"}${Math.abs(n)}`;

/** One short line about a challenge on the round results. The points come first: a long name may be cut. */
export function duelText(d: DuelResult, other: string, t: (en: string, bn: string) => string): string {
  if (d.role === "challenger") {
    const pts = signed(d.delta);
    return d.won ? t(`Right ${pts} · ${other}`, `ঠিক ${pts} · ${other}`) : t(`Wrong ${pts} · ${other}`, `ভুল ${pts} · ${other}`);
  }
  // Being challenged moves no points today; in games under the old rule it did.
  const pts = d.delta ? ` ${signed(d.delta)}` : "";
  return d.won ? t(`Made it${pts} · vs ${other}`, `পেরেছে${pts} · বনাম ${other}`) : t(`🐔 Caught${pts} · by ${other}`, `🐔 ধরা${pts} · বনাম ${other}`);
}
