// Fog Lighthouse Maze — tiny sounds, made with the Web Audio API.
// One job: a blip for a step, a chime for a key, a thunk for a door, a fanfare
// for the exit. No audio files, no network: every tone is synthesised here.

let audioContext = null;
let muted = false;

/** Create the audio context on the first user gesture (browsers require it). */
export function ensureAudio() {
  if (audioContext !== null || muted) return;
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) audioContext = new AudioContextClass();
  } catch {
    audioContext = null;
  }
}

/** Toggle sound on and off; returns the new muted state. */
export function toggleMute() {
  muted = !muted;
  return muted;
}

/** Play the named game event's sound, silently doing nothing without audio. */
export function playSound(event) {
  if (muted || audioContext === null) return;
  try {
    if (event === 'step') tone(520, 0.05, 'sine', 0.05);
    else if (event === 'blocked') tone(140, 0.06, 'square', 0.03);
    else if (event === 'key') {
      tone(660, 0.09, 'sine', 0.08);
      setTimeout(() => tone(880, 0.12, 'sine', 0.08), 90);
    } else if (event === 'door-open') tone(220, 0.18, 'triangle', 0.1);
    else if (event === 'door-locked') tone(180, 0.1, 'square', 0.05);
    else if (event === 'fog') tone(330, 0.25, 'sawtooth', 0.04);
    else if (event === 'exit') {
      tone(523, 0.14, 'sine', 0.09);
      setTimeout(() => tone(659, 0.14, 'sine', 0.09), 130);
      setTimeout(() => tone(784, 0.24, 'sine', 0.1), 260);
    }
  } catch {
    // Sound is garnish: a failure here must never break the game.
  }
}

/** One oscillator note: frequency, length in seconds, wave shape, volume. */
function tone(frequency, duration, type, volume) {
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(volume, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  oscillator.start();
  oscillator.stop(audioContext.currentTime + duration);
}
