// Every sound effect the game can play. The files themselves are real recordings
// in assets/sounds/real/ (see scripts/build-sounds.js); a name without one is silent.
export const SOUND_NAMES = [
  "shuffle",
  "deal",
  "slap",
  "seal",
  "turn",
  "tick",
  "sweep",
  "coins",
  "start",
  "chime",
  "win",
  "miss",
  "fanfare",
  "chicken",
  "slapHit",
  "punch",
  "chappal",
  "splat",
  "egg",
  "combo",
  "opening",
] as const;

export type SoundName = (typeof SOUND_NAMES)[number];
