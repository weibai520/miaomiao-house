/* ===========================================================
   voices.ts —— 音色合成
   ---------------------------------------------------------------
   这里没有采样、没有音频文件。每一种音色都是
   振荡器 + 噪声 + 包络 + 滤波器 现场搭出来的。
   好处：体积极小、零版权风险、参数可以跟着界面实时变。

   约定：所有 play* 函数都在"已经确定好的"时刻上排程，
   不在函数内部读 currentTime，否则会有抖动。
   =========================================================== */

import { midiToFreq } from './scales';

export type VoiceName = 'pluck' | 'chime' | 'bell' | 'wood' | 'water';

export interface VoiceContext {
  ctx: AudioContext;
  /** 音色统一汇入的总线 */
  out: AudioNode;
}

/** 通用：一段指数衰减的增益包络 */
function envelope(
  ctx: AudioContext,
  start: number,
  attack: number,
  decay: number,
  peak: number,
): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, start);
  g.gain.linearRampToValueAtTime(peak, start + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, start + attack + decay);
  return g;
}

/** 通用：声像 */
function panner(ctx: AudioContext, pan: number): StereoPannerNode {
  const p = ctx.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan));
  return p;
}

/* ------------------------------------------------------------------
   拨弦：三角波 + 快速衰减 + 低通从亮扫到暗
   听感像古筝/吉他，是"雨落空山""归途"的主角。
   ------------------------------------------------------------------ */
export function playPluck(
  vc: VoiceContext,
  midi: number,
  time: number,
  gain = 0.5,
  pan = 0,
  decayScale = 1,
): void {
  const { ctx, out } = vc;
  const freq = midiToFreq(midi);
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, time);

  // 轻微的音高下滑，比纯静态音高更像真实的弦
  osc.frequency.exponentialRampToValueAtTime(freq * 0.998, time + 0.6 * decayScale);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 0.6;
  filter.frequency.setValueAtTime(Math.min(freq * 9, 9000), time);
  filter.frequency.exponentialRampToValueAtTime(Math.max(freq * 1.6, 300), time + 0.5 * decayScale);

  const env = envelope(ctx, time, 0.006, 1.7 * decayScale, gain);
  const p = panner(ctx, pan);

  osc.connect(filter).connect(env).connect(p).connect(out);
  osc.start(time);
  osc.stop(time + 0.02 + 2 * decayScale);
}

/* ------------------------------------------------------------------
   风铃：正弦基音 + 几个非谐波泛音 + 长衰减
   泛音比不是整数倍，所以听起来"金属"而不是"电子"。
   ------------------------------------------------------------------ */
export function playChime(
  vc: VoiceContext,
  midi: number,
  time: number,
  gain = 0.32,
  pan = 0,
): void {
  const { ctx, out } = vc;
  const base = midiToFreq(midi);
  const partials: Array<[number, number, number]> = [
    // [频率比, 相对音量, 衰减秒数]
    [1, 1, 3.4],
    [2.76, 0.42, 2.2],
    [5.4, 0.2, 1.4],
    [8.93, 0.09, 0.9],
  ];
  const p = panner(ctx, pan);
  p.connect(out);

  for (const [ratio, amp, decay] of partials) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = base * ratio;
    const env = envelope(ctx, time, 0.004, decay, gain * amp);
    osc.connect(env).connect(p);
    osc.start(time);
    osc.stop(time + 0.02 + decay + 0.1);
  }
}

/* ------------------------------------------------------------------
   钟：更多泛音、更慢起音、极长衰减
   ------------------------------------------------------------------ */
export function playBell(
  vc: VoiceContext,
  midi: number,
  time: number,
  gain = 0.3,
  pan = 0,
): void {
  const { ctx, out } = vc;
  const base = midiToFreq(midi);
  const partials: Array<[number, number, number]> = [
    [0.5, 0.7, 6.5],
    [1, 1, 5.5],
    [2.01, 0.5, 3.8],
    [3.46, 0.26, 2.6],
    [5.1, 0.14, 1.8],
    [7.2, 0.06, 1.2],
  ];
  const p = panner(ctx, pan);
  p.connect(out);

  for (const [ratio, amp, decay] of partials) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = base * ratio;
    const env = envelope(ctx, time, 0.02, decay, gain * amp);
    osc.connect(env).connect(p);
    osc.start(time);
    osc.stop(time + 0.05 + decay + 0.1);
  }
}

/* ------------------------------------------------------------------
   木鱼 / 木块：极短的带通噪声脉冲 + 一点点体共鸣
   用于打节奏，不刺耳。
   ------------------------------------------------------------------ */
export function playWood(
  vc: VoiceContext,
  midi: number,
  time: number,
  gain = 0.5,
  pan = 0,
): void {
  const { ctx, out } = vc;
  const dur = 0.11;
  const freq = midiToFreq(midi);

  // 噪声部分：木头被敲的"哒"
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer(ctx, dur);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(Math.min(freq * 3.2, 4200), time);
  bp.Q.value = 3.4;
  const nEnv = envelope(ctx, time, 0.001, 0.075, gain * 0.9);

  // 体共鸣：一个很短的正弦，给木头一点"音高感"
  const body = ctx.createOscillator();
  body.type = 'sine';
  body.frequency.setValueAtTime(freq * 1.5, time);
  body.frequency.exponentialRampToValueAtTime(freq * 1.1, time + 0.08);
  const bEnv = envelope(ctx, time, 0.002, 0.1, gain * 0.5);

  const p = panner(ctx, pan);
  p.connect(out);
  noise.connect(bp).connect(nEnv).connect(p);
  body.connect(bEnv).connect(p);

  noise.start(time);
  noise.stop(time + dur + 0.02);
  body.start(time);
  body.stop(time + 0.2);
}

/* ------------------------------------------------------------------
   流水：一段滤波噪声，作为环境音的一层
   返回 stop 函数，由调用方负责收尾。
   ------------------------------------------------------------------ */
export function playWaterSplash(
  vc: VoiceContext,
  time: number,
  gain = 0.18,
  pan = 0,
): () => void {
  const { ctx, out } = vc;
  const dur = 1.4;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, dur);

  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 0.9;
  bp.frequency.setValueAtTime(900, time);
  bp.frequency.exponentialRampToValueAtTime(3200, time + 0.5);

  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 260;

  const env = envelope(ctx, time, 0.05, dur * 0.85, gain);
  const p = panner(ctx, pan);
  src.connect(bp).connect(hp).connect(env).connect(p).connect(out);
  src.start(time);
  src.stop(time + dur + 0.05);
  return () => {
    try {
      src.stop();
    } catch {
      /* 已经停了 */
    }
  };
}

/* ------------------------------------------------------------------
   噪声缓冲区：缓存起来复用，别每次都新建，省内存也省 GC
   ------------------------------------------------------------------ */
const noiseCache = new WeakMap<AudioContext, Map<number, AudioBuffer>>();

export function noiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
  let perCtx = noiseCache.get(ctx);
  if (!perCtx) {
    perCtx = new Map();
    noiseCache.set(ctx, perCtx);
  }
  // 量化到 0.5 秒粒度，避免为每个音符生成新 buffer
  const bucket = Math.max(0.5, Math.ceil(seconds * 2) / 2);
  const cached = perCtx.get(bucket);
  if (cached) return cached;

  const len = Math.floor(ctx.sampleRate * bucket);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  perCtx.set(bucket, buf);
  return buf;
}

/** 统一入口：按音色名分发 */
export function playVoice(
  vc: VoiceContext,
  voice: VoiceName,
  midi: number,
  time: number,
  gain = 0.4,
  pan = 0,
): void {
  switch (voice) {
    case 'pluck':
      playPluck(vc, midi, time, gain, pan);
      break;
    case 'chime':
      playChime(vc, midi, time, gain, pan);
      break;
    case 'bell':
      playBell(vc, midi, time, gain, pan);
      break;
    case 'wood':
      playWood(vc, midi, time, gain, pan);
      break;
    case 'water':
      playWaterSplash(vc, time, gain * 0.5, pan);
      break;
  }
}
