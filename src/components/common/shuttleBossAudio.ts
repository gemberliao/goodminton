import type { BossOpponent } from './shuttleBoss';

type Tone = { wave: OscillatorType; from: number; to: number; at: number; length: number; peak: number };
type Noise = { filter: BiquadFilterType; from: number; to: number; at: number; length: number; peak: number };

const noiseByContext = new WeakMap<AudioContext, AudioBuffer>();

function tone(ctx: AudioContext, base: number, { wave, from, to, at, length, peak }: Tone) {
  const oscillator = ctx.createOscillator();
  const envelope = ctx.createGain();
  const start = base + at;
  oscillator.type = wave;
  oscillator.frequency.setValueAtTime(from, start);
  oscillator.frequency.exponentialRampToValueAtTime(to, start + length);
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.exponentialRampToValueAtTime(peak, start + Math.min(0.04, length / 4));
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + length);
  oscillator.connect(envelope).connect(ctx.destination);
  oscillator.start(start);
  oscillator.stop(start + length);
  oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
}

function noise(ctx: AudioContext, base: number, { filter, from, to, at, length, peak }: Noise) {
  let buffer = noiseByContext.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    let seed = 113;
    for (let i = 0; i < samples.length; i += 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      samples[i] = (seed / 4294967296 - 0.5) * 2;
    }
    noiseByContext.set(ctx, buffer);
  }
  const source = ctx.createBufferSource();
  const shape = ctx.createBiquadFilter();
  const envelope = ctx.createGain();
  const start = base + at;
  source.buffer = buffer;
  shape.type = filter;
  shape.frequency.setValueAtTime(from, start);
  shape.frequency.exponentialRampToValueAtTime(to, start + length);
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.exponentialRampToValueAtTime(peak, start + Math.min(0.09, length / 3));
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + length);
  source.connect(shape).connect(envelope).connect(ctx.destination);
  source.start(start);
  source.stop(start + length);
  source.onended = () => { source.disconnect(); shape.disconnect(); envelope.disconnect(); };
}

export function playBossAwakening(ctx: AudioContext | null, opponent: BossOpponent) {
  if (!ctx || ctx.state === 'closed') return;
  const now = ctx.currentTime;
  if (opponent === 'power') {
    tone(ctx, now, { wave: 'sine', from: 46, to: 96, at: 0.12, length: 0.66, peak: 0.09 });
    noise(ctx, now, { filter: 'bandpass', from: 160, to: 860, at: 0.23, length: 0.58, peak: 0.14 });
    noise(ctx, now, { filter: 'lowpass', from: 2000, to: 145, at: 0.80, length: 0.65, peak: 0.25 });
    tone(ctx, now, { wave: 'sine', from: 92, to: 34, at: 0.80, length: 0.52, peak: 0.16 });
  } else if (opponent === 'control') {
    for (let i = 0; i < 4; i += 1) {
      tone(ctx, now, { wave: 'triangle', from: 570 + i * 160, to: 88 + i * 90, at: 0.24 + i * 0.132, length: 0.098, peak: 0.056 });
    }
    noise(ctx, now, { filter: 'highpass', from: 3300, to: 1100, at: 0.80, length: 0.19, peak: 0.20 });
    noise(ctx, now, { filter: 'lowpass', from: 300, to: 52, at: 0.85, length: 0.58, peak: 0.22 });
    tone(ctx, now, { wave: 'triangle', from: 1450, to: 330, at: 1.15, length: 0.25, peak: 0.065 });
  } else {
    [220, 330, 440, 660].forEach((frequency, i) => {
      tone(ctx, now, { wave: 'sine', from: frequency * 0.85, to: frequency, at: 0.21 + i * 0.12, length: 0.72, peak: 0.057 });
    });
    [96, 660, 997].forEach((frequency, i) => {
      tone(ctx, now, { wave: i === 0 ? 'sine' : 'triangle', from: frequency, to: frequency * 0.92, at: 0.80 + i * 0.105, length: 0.77, peak: i === 0 ? 0.126 : 0.042 });
    });
  }
}

export function playInfernoCharge(ctx: AudioContext | null, chargeMs: number) {
  if (!ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  const length = chargeMs / 1000;
  tone(ctx, now, { wave: 'triangle', from: 92, to: 164, at: 0, length, peak: 0.075 });
  noise(ctx, now, { filter: 'bandpass', from: 210, to: 1050, at: 0.06, length: length - 0.06, peak: 0.11 });
}

export function playBossImpact(ctx: AudioContext | null, opponent: BossOpponent, impact: 'hit' | 'fireball' | 'score' | 'absorb' | 'shield-break') {
  if (!ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  if (opponent === 'power') {
    noise(ctx, now, { filter: 'bandpass', from: impact === 'fireball' ? 1450 : 730, to: 180, at: 0, length: impact === 'hit' ? 0.16 : 0.34, peak: impact === 'hit' ? 0.07 : 0.16 });
    if (impact !== 'hit') tone(ctx, now, { wave: 'sine', from: 125, to: 46, at: 0, length: 0.23, peak: 0.09 });
  } else if (opponent === 'control') {
    noise(ctx, now, { filter: 'highpass', from: 3800, to: 700, at: 0, length: 0.14, peak: 0.115 });
    tone(ctx, now, { wave: 'triangle', from: 1280, to: 320, at: 0, length: 0.15, peak: 0.052 });
  } else {
    tone(ctx, now, { wave: 'sine', from: 150, to: 63, at: 0, length: 0.24, peak: 0.09 });
    const broken = impact === 'shield-break';
    tone(ctx, now, { wave: 'triangle', from: broken ? 1280 : 645, to: broken ? 230 : 603, at: 0.01, length: 0.30, peak: 0.058 });
    if (broken) noise(ctx, now, { filter: 'bandpass', from: 3600, to: 320, at: 0.02, length: 0.26, peak: 0.12 });
  }
}
