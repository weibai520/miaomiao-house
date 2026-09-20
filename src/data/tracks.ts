/* ===========================================================
   tracks.ts —— 音乐厅的曲目预设
   注意：这里没有音频文件。一个 track 只是一组"生成参数"，
   声音全部由 Web Audio 实时合成（见 core/audio/generative.ts）。
   =========================================================== */

export type ScaleName = 'gong' | 'minor' | 'dorian' | 'insen' | 'lydian';
export type VoiceName = 'pluck' | 'chime' | 'bell' | 'wood' | 'water';
export type AmbienceName = 'water' | 'wind' | 'night' | null;
export type Mood = '静' | '缓' | '明' | '沉';

export interface Track {
  id: string;
  name: string;
  /** 一句话意境，显示在曲名下面 */
  scene: string;
  /** 根音，MIDI 音高。60 = 中央 C */
  root: number;
  scale: ScaleName;
  bpm: number;
  /** 和弦级数序列（0 = 主和弦），每小节一个 */
  progression: number[];
  voice: VoiceName;
  /** 混响湿度 0~1 */
  reverb: number;
  ambience: AmbienceName;
  mood: Mood;
  /** 旋律密度 0~1：越大音符越密 */
  density: number;
}

export const tracks: readonly Track[] = [
  {
    id: 't-rain-hollow',
    name: '雨停之后',
    scene: '屋檐还在滴水，世界像被洗过一遍。',
    root: 57, // A3
    scale: 'gong',
    bpm: 58,
    progression: [0, 3, 4, 0],
    voice: 'pluck',
    reverb: 0.62,
    ambience: 'water',
    mood: '静',
    density: 0.32,
  },
  {
    id: 't-night-flight',
    name: '便利店的灯',
    scene: '半夜两点，只剩它亮着。推门进去就暖和了。',
    root: 50, // D3
    scale: 'minor',
    bpm: 66,
    progression: [0, 5, 3, 4],
    voice: 'bell',
    reverb: 0.74,
    ambience: 'night',
    mood: '沉',
    density: 0.26,
  },
  {
    id: 't-market-morning',
    name: '早市',
    scene: '摊子刚支起来，秤还没校准，人已经来了。',
    root: 62, // D4
    scale: 'lydian',
    bpm: 96,
    progression: [0, 4, 5, 3],
    voice: 'wood',
    reverb: 0.3,
    ambience: 'wind',
    mood: '明',
    density: 0.68,
  },
  {
    id: 't-old-record',
    name: '老唱片',
    scene: '有底噪，有跳针，但那年的声音就是这个样子。',
    root: 55, // G3
    scale: 'dorian',
    bpm: 72,
    progression: [0, 3, 5, 4],
    voice: 'chime',
    reverb: 0.55,
    ambience: null,
    mood: '缓',
    density: 0.42,
  },
  {
    id: 't-snowline',
    name: '初雪',
    scene: '第一片落下来的时候，所有人都抬起了头。',
    root: 53, // F3
    scale: 'insen',
    bpm: 52,
    progression: [0, 2, 0, 4],
    voice: 'chime',
    reverb: 0.8,
    ambience: 'wind',
    mood: '静',
    density: 0.2,
  },
  {
    id: 't-homeward',
    name: '回家路上',
    scene: '车票是站票，但心里那一趟已经坐下了。',
    root: 60, // C4
    scale: 'gong',
    bpm: 84,
    progression: [0, 4, 3, 0],
    voice: 'pluck',
    reverb: 0.46,
    ambience: null,
    mood: '缓',
    density: 0.54,
  },
];

export function trackById(id: string): Track | undefined {
  return tracks.find((t) => t.id === id);
}

/** 四档情绪对应的默认曲目，供"跟着心情听" */
export const moodPresets: Record<Mood, string> = {
  静: 't-rain-hollow',
  缓: 't-homeward',
  明: 't-market-morning',
  沉: 't-night-flight',
};

/**
 * 按当前时间段挑一首：早上明亮，深夜低沉，"跟随时间"开着时用。
 */
export function trackForHour(hour: number): Track {
  if (hour >= 5 && hour < 11) return trackById('t-market-morning') ?? (tracks[2] as Track);
  if (hour >= 11 && hour < 17) return trackById('t-homeward') ?? (tracks[5] as Track);
  if (hour >= 17 && hour < 22) return trackById('t-old-record') ?? (tracks[3] as Track);
  return trackById('t-night-flight') ?? (tracks[1] as Track);
}
