/**
 * Procedural Web Audio cat voice synthesizer for Miso.
 * Zero robotic speechSynthesis: builds warm formant-filtered mews, chirps, trills,
 * cozy 26 Hz purr rumbles, and soft grumpy hisses entirely on-device.
 */

export type CatVoiceKind =
  | 'happy'
  | 'celebrating'
  | 'idle'
  | 'annoyed'
  | 'angry'
  | 'pet'
  | 'treat'
  | 'play';

let sharedCtx: AudioContext | null = null;
let endTimer: number | null = null;
let activeNodes: Array<{ stop?: () => void; disconnect: () => void }> = [];

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedCtx || sharedCtx.state === 'closed') {
      sharedCtx = new AudioCtx();
    }
    if (sharedCtx.state === 'suspended') {
      void sharedCtx.resume().catch(() => {});
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

export function stopCatVoice(): void {
  if (endTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(endTimer);
    endTimer = null;
  }
  for (const node of activeNodes) {
    try {
      node.stop?.();
    } catch {
      // Already stopped
    }
    try {
      node.disconnect();
    } catch {
      // Already disconnected
    }
  }
  activeNodes = [];
}

function scheduleMew(
  ctx: AudioContext,
  startAt: number,
  duration: number,
  fStart: number,
  fPeak: number,
  fEnd: number,
  gainPeak: number,
  nasal = 0.25,
  vibratoHz = 6.2
): void {
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const subGain = ctx.createGain();
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  const f1 = ctx.createBiquadFilter();
  const f2 = ctx.createBiquadFilter();
  const env = ctx.createGain();

  osc1.type = 'sawtooth';
  osc2.type = 'triangle';
  subGain.gain.setValueAtTime(0.6, startAt);

  // Pitch contour: sweet "m-EE-ow" glide
  const tPeak = startAt + duration * 0.34;
  osc1.frequency.setValueAtTime(fStart, startAt);
  osc1.frequency.exponentialRampToValueAtTime(fPeak, tPeak);
  osc1.frequency.exponentialRampToValueAtTime(fEnd, startAt + duration);

  osc2.frequency.setValueAtTime(fStart * 0.998, startAt);
  osc2.frequency.exponentialRampToValueAtTime(fPeak * 1.002, tPeak);
  osc2.frequency.exponentialRampToValueAtTime(fEnd, startAt + duration);

  // Gentle vocal vibrato / trill
  lfo.type = 'sine';
  lfo.frequency.setValueAtTime(vibratoHz, startAt);
  lfoGain.gain.setValueAtTime(fPeak * 0.022, startAt);
  lfo.connect(lfoGain);
  lfoGain.connect(osc1.frequency);
  lfoGain.connect(osc2.frequency);

  // Dual vowel formant filters ("m" -> "ee" -> "ow")
  f1.type = 'bandpass';
  f1.Q.setValueAtTime(3.2 + nasal * 2.2, startAt);
  f1.frequency.setValueAtTime(520, startAt);
  f1.frequency.exponentialRampToValueAtTime(1020 + nasal * 280, tPeak);
  f1.frequency.exponentialRampToValueAtTime(640, startAt + duration);

  f2.type = 'peaking';
  f2.Q.setValueAtTime(4.0, startAt);
  f2.gain.setValueAtTime(6 + nasal * 6, startAt);
  f2.frequency.setValueAtTime(1450, startAt);
  f2.frequency.exponentialRampToValueAtTime(2250, tPeak);
  f2.frequency.exponentialRampToValueAtTime(1180, startAt + duration);

  // Smooth amplitude envelope
  env.gain.setValueAtTime(0.0001, startAt);
  env.gain.linearRampToValueAtTime(gainPeak, startAt + Math.min(0.045, duration * 0.2));
  env.gain.setValueAtTime(gainPeak * 0.92, tPeak);
  env.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

  osc1.connect(f1);
  osc2.connect(subGain);
  subGain.connect(f1);
  f1.connect(f2);
  f2.connect(env);
  env.connect(ctx.destination);

  osc1.start(startAt);
  osc2.start(startAt);
  lfo.start(startAt);
  const stopAt = startAt + duration + 0.03;
  osc1.stop(stopAt);
  osc2.stop(stopAt);
  lfo.stop(stopAt);

  activeNodes.push(osc1, osc2, lfo, env);
}

function schedulePurr(ctx: AudioContext, startAt: number, duration: number, volume = 0.09): void {
  const osc = ctx.createOscillator();
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  const lp = ctx.createBiquadFilter();
  const env = ctx.createGain();

  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(26, startAt);

  // 26 Hz rumble breathing modulation
  lfo.type = 'sine';
  lfo.frequency.setValueAtTime(1.8, startAt);
  lfoGain.gain.setValueAtTime(volume * 0.45, startAt);

  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(165, startAt);

  env.gain.setValueAtTime(0.0001, startAt);
  env.gain.linearRampToValueAtTime(volume, startAt + 0.14);
  env.gain.setValueAtTime(volume * 0.8, startAt + duration * 0.72);
  env.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

  lfo.connect(lfoGain);
  lfoGain.connect(env.gain);
  osc.connect(lp);
  lp.connect(env);
  env.connect(ctx.destination);

  osc.start(startAt);
  lfo.start(startAt);
  const stopAt = startAt + duration + 0.04;
  osc.stop(stopAt);
  lfo.stop(stopAt);

  activeNodes.push(osc, lfo, env);
}

function scheduleHiss(ctx: AudioContext, startAt: number, duration: number, volume = 0.07): void {
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }

  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(2600, startAt);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, startAt);
  env.gain.linearRampToValueAtTime(volume, startAt + 0.03);
  env.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

  src.connect(hp);
  hp.connect(env);
  env.connect(ctx.destination);
  src.start(startAt);
  src.stop(startAt + duration + 0.02);
  activeNodes.push(src, env);
}

function scheduleBellChime(ctx: AudioContext, startAt: number, freq: number, volume = 0.055): void {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, startAt);
  env.gain.setValueAtTime(0.0001, startAt);
  env.gain.linearRampToValueAtTime(volume, startAt + 0.015);
  env.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.38);
  osc.connect(env);
  env.connect(ctx.destination);
  osc.start(startAt);
  osc.stop(startAt + 0.4);
  activeNodes.push(osc, env);
}

/**
 * Plays a cute synthesized cat vocalization matching the requested interaction/mood.
 * Returns true if audio playback started, false if unavailable.
 */
export function playCatVoice(kind: CatVoiceKind, onEnd?: () => void): boolean {
  const ctx = getAudioContext();
  if (!ctx) {
    onEnd?.();
    return false;
  }

  stopCatVoice();
  const now = ctx.currentTime + 0.01;
  let totalSec = 0.55;

  switch (kind) {
    case 'pet':
      // Sweet rising "mrrp-mew~" + cozy purr
      scheduleMew(ctx, now, 0.22, 560, 880, 740, 0.14, 0.12, 24);
      scheduleMew(ctx, now + 0.2, 0.34, 620, 920, 560, 0.13, 0.08, 6.5);
      schedulePurr(ctx, now + 0.15, 0.85, 0.095);
      totalSec = 1.02;
      break;
    case 'happy':
      // Cheerful soft "mew~" + purr
      scheduleMew(ctx, now, 0.36, 590, 940, 610, 0.15, 0.15, 7.0);
      schedulePurr(ctx, now + 0.22, 0.62, 0.075);
      totalSec = 0.86;
      break;
    case 'celebrating':
      // Joyful double chirp "mrrp! nyaa~" + soft collar chime
      scheduleMew(ctx, now, 0.18, 640, 1080, 890, 0.15, 0.16, 26);
      scheduleMew(ctx, now + 0.2, 0.42, 680, 1140, 720, 0.17, 0.22, 7.5);
      scheduleBellChime(ctx, now + 0.05, 1318, 0.05);
      scheduleBellChime(ctx, now + 0.22, 1760, 0.045);
      totalSec = 0.68;
      break;
    case 'treat':
      // Excited "mrrp!" + happy nibble purr
      scheduleMew(ctx, now, 0.16, 610, 1020, 840, 0.15, 0.18, 28);
      scheduleMew(ctx, now + 0.22, 0.24, 580, 840, 620, 0.12, 0.1, 22);
      schedulePurr(ctx, now + 0.25, 0.65, 0.085);
      totalSec = 0.92;
      break;
    case 'play':
      // Bouncy questioning "prrrt?" upward trill
      scheduleMew(ctx, now, 0.24, 520, 980, 1060, 0.14, 0.14, 29);
      scheduleBellChime(ctx, now + 0.1, 1568, 0.032);
      totalSec = 0.34;
      break;
    case 'idle':
      // Tiny calm "mew"
      scheduleMew(ctx, now, 0.3, 540, 720, 500, 0.095, 0.08, 5.2);
      totalSec = 0.34;
      break;
    case 'annoyed':
      // Slow downward "mrrrow..."
      scheduleMew(ctx, now, 0.46, 510, 490, 320, 0.13, 0.45, 9.5);
      totalSec = 0.5;
      break;
    case 'angry':
      // Dramatic low nasal "mraow!" + tiny puff hiss
      scheduleMew(ctx, now, 0.36, 420, 560, 260, 0.16, 0.85, 16);
      scheduleHiss(ctx, now + 0.28, 0.22, 0.065);
      totalSec = 0.54;
      break;
  }

  if (onEnd && typeof window !== 'undefined') {
    endTimer = window.setTimeout(() => {
      endTimer = null;
      onEnd();
    }, Math.ceil(totalSec * 1000));
  }
  return true;
}
