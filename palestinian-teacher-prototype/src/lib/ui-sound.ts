/**
 * UI sound feedback — optional, programmatic tones via Web Audio API.
 * No external audio assets. All sounds are short, non-intrusive beeps/chimes.
 * Respects user preference and never autoplays.
 */
type SoundEvent = "success" | "save" | "error";

let audioContext: AudioContext | null = null;

function ensureContext(): AudioContext | null {
  if (audioContext) return audioContext;
  if (typeof AudioContext === "undefined" && typeof (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext === "undefined")
    return null;
  const Ctx = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  try { audioContext = new Ctx(); } catch { return null; }
  return audioContext;
}

function playTone(frequency: number, durationMs: number, type: OscillatorType = "sine", volume = 0.08) {
  const ctx = ensureContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, t);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + durationMs / 1000);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + durationMs / 1000);
}

/** Play a short sound for a UI event. Returns false if audio is unavailable or muted. */
export function playUISound(event: SoundEvent, enabled: boolean): boolean {
  if (!enabled) return false;
  switch (event) {
    case "success": // ascending gentle double chime
      playTone(660, 120, "sine", 0.07);
      setTimeout(() => playTone(880, 180, "sine", 0.07), 110);
      break;
    case "save": // single soft click
      playTone(520, 90, "sine", 0.05);
      break;
    case "error": // low descending buzz
      playTone(220, 160, "sawtooth", 0.09);
      setTimeout(() => playTone(180, 200, "sawtooth", 0.09), 90);
      break;
  }
  return true;
}

export type { SoundEvent };
