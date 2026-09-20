/* ===========================================================
   scales.ts —— 音阶与音高
   全部用半音偏移表示。和弦与旋律都从这里派生，
   这样"换一个调式"就只是换一张表，不用改任何逻辑。
   =========================================================== */

export type ScaleName = 'gong' | 'minor' | 'dorian' | 'insen' | 'lydian';

export interface Scale {
  name: string;
  label: string;
  /** 相对根音的半音偏移，长度即音级数 */
  steps: number[];
  /** 这个调式的性格，用于界面上一句描述 */
  character: string;
}

export const SCALES: Record<ScaleName, Scale> = {
  gong: {
    name: 'gong',
    label: '五声宫调',
    steps: [0, 2, 4, 7, 9],
    character: '干净、开阔，像没有人声的山谷。',
  },
  minor: {
    name: 'minor',
    label: '自然小调',
    steps: [0, 2, 3, 5, 7, 8, 10],
    character: '沉，适合夜里听。',
  },
  dorian: {
    name: 'dorian',
    label: '多利亚调式',
    steps: [0, 2, 3, 5, 7, 9, 10],
    character: '忧郁里带一点亮，旧唱片的味道。',
  },
  insen: {
    name: 'insen',
    label: '都节音阶',
    steps: [0, 1, 5, 7, 8],
    character: '两个半音造成的紧张感，像走在雪地上。',
  },
  lydian: {
    name: 'lydian',
    label: '利底亚调式',
    steps: [0, 2, 4, 6, 7, 9, 11],
    character: '明亮、悬空，像清早还没散开的雾。',
  },
};

/** MIDI 音高转频率。69 = A4 = 440Hz */
export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * 把音级索引取成 MIDI 音高，索引可以越界（用于上下行跨越）。
 * 例如 root=60, steps=[0,2,4,7,9], index=5 → 高八度的第 0 级 = 72
 */
export function degreeToMidi(root: number, scale: Scale, degree: number): number {
  const n = scale.steps.length;
  const octave = Math.floor(degree / n);
  const idx = ((degree % n) + n) % n;
  return root + octave * 12 + (scale.steps[idx] as number);
}

/** 限制在可听且不刺耳的范围内 */
export function clampMidi(midi: number, lo = 36, hi = 96): number {
  return Math.min(hi, Math.max(lo, midi));
}

/**
 * 柔和的声像分布：让旋律不完全堆在正中间。
 * 返回 -1~1。
 */
export function spreadPan(degree: number, width = 0.4): number {
  const wave = Math.sin(degree * 1.7) * Math.cos(degree * 0.6);
  return Math.max(-1, Math.min(1, wave * width));
}
