import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";
import { reduceMotionPref, usePref } from "@/lib/prefs";

/**
 * True when the user asked for less motion, either in the phone's accessibility
 * settings or with the app's own "Reduce motion" switch in Settings.
 */
export function useReducedMotion(): boolean {
  const [system, setSystem] = useState(false);
  const [app] = usePref(reduceMotionPref);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => alive && setSystem(v))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setSystem);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return system || app;
}
