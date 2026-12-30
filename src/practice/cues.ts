import type { VoiceRole } from '../db/types';

// Rising two notes = switch to the target voice; falling = switch to the other.
const CHIMES: Record<VoiceRole, [number, number]> = {
  target: [660, 990],
  inefficient: [880, 587],
};
// No iPhone browser supports vibration; this is a bonus on Android.
const BUZZ: Record<VoiceRole, number[]> = {
  target: [250],
  inefficient: [120, 90, 120],
};

let audioContext: AudioContext | null = null;

// Must be called directly inside a tap handler: phones only let a page make
// sound after the user has touched it.
export function unlockCues() {
  try {
    audioContext ??= new AudioContext();
    void audioContext.resume();
  } catch {
    audioContext = null;
  }
}

export function playCue(voice: VoiceRole) {
  navigator.vibrate?.(BUZZ[voice]);
  const ctx = audioContext;
  if (!ctx) return;
  void ctx.resume();
  CHIMES[voice].forEach((frequency, i) => {
    const start = ctx.currentTime + i * 0.22;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.5, start + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.5);
  });
}
