/* ===========================================================
   generative.ts —— 生成式作曲
   ---------------------------------------------------------------
   不是一个"音频播放器"，而是一个在实时作曲的小乐队：
   和弦走向 + 随机游走旋律 + 呼吸感的节奏抖动 + 环境铺底。

   设计上的两个关键决定：
   1. 旋律不是随机音，而是"在音阶上随机游走并倾向回归主音"。
      纯随机会难听，纯固定会腻，游走是这两者之间的那条线。
   2. 节奏不落在严格网格上，每个音有 ±40ms 的抖动。
      这点不精确，正是它听起来"有人在弹"而不是"机器在放"的原因。
   =========================================================== */

import { AudioEngine } from './engine';
import { SCALES, degreeToMidi, midiToFreq, spreadPan, type Scale, type ScaleName } from './scales';
import { noiseBuffer, playVoice, type VoiceName } from './voices';
import type { AmbienceName, Track } from '@/data/tracks';

export type PlayerState = 'idle' | 'playing' | 'paused' | 'switching';

export interface PlayerStatus {
  state: PlayerState;
  track: Track | null;
  /** 当前进行到第几小节 */
  bar: number;
  /** 已经演奏的秒数（不含暂停） */
  elapsed: number;
}

const SCHEDULER_INTERVAL_MS = 80;
const LOOKAHEAD_S = 0.45;

/** 每拍可能用到的时值（以四分音符 = 1 计），按密度加权 */
const RHYTHM_CHOICES: Array<{ value: number; weightAtLow: number; weightAtHigh: number }> = [
  { value: 2, weightAtLow: 0.5, weightAtHigh: 0.1 },
  { value: 1, weightAtLow: 0.3, weightAtHigh: 0.2 },
  { value: 0.5, weightAtLow: 0.15, weightAtHigh: 0.45 },
  { value: 0.25, weightAtLow: 0.05, weightAtHigh: 0.25 },
];

export class GenerativePlayer {
  private readonly audio: AudioEngine;
  private track: Track | null = null;
  private scale: Scale = SCALES.gong;

  private schedulerId: number | null = null;
  private nextNoteTime = 0;
  private currentBeat = 0;
  private bar = 0;
  private startedAt = 0;
  private accumulated = 0;
  private state: PlayerState = 'idle';

  /** 旋律游走的位置（音级索引，可越界） */
  private melodyDegree = 0;
  /** 上一次的时值，用于避免时值突变太频繁 */
  private lastRhythm = 1;
  /** 和弦进行走到第几个 */
  private progressionIndex = 0;

  private listeners = new Set<(s: PlayerStatus) => void>();

  constructor(audio: AudioEngine) {
    this.audio = audio;
  }

  /* ---------------- 对外状态 ---------------- */

  get status(): PlayerStatus {
    return {
      state: this.state,
      track: this.track,
      bar: this.bar,
      elapsed: this.accumulated + (this.state === 'playing' ? this.audio.ctx.currentTime - this.startedAt : 0),
    };
  }

  onStatus(fn: (s: PlayerStatus) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    const s = this.status;
    for (const fn of this.listeners) fn(s);
  }

  /* ---------------- 演奏控制 ---------------- */

  /** 开始播放（可指定曲目；不指定则沿用当前） */
  async play(track?: Track): Promise<void> {
    // 只发起唤醒，不等结果：resume() 在部分环境下会永远 pending
    this.audio.unlock();
    if (track) {
      this.track = track;
      this.scale = SCALES[track.scale as ScaleName];
    }
    if (!this.track) return;

    if (this.state === 'paused') {
      // 从暂停恢复：不重置位置
      this.startedAt = this.audio.ctx.currentTime;
      this.state = 'playing';
      this.ensureScheduler();
      this.emit();
      return;
    }

    this.resetMusicalState();
    this.startedAt = this.audio.ctx.currentTime;
    this.nextNoteTime = this.audio.ctx.currentTime + 0.12;
    this.state = 'playing';
    this.startAmbienceFor(this.track);
    this.ensureScheduler();
    this.emit();
  }

  pause(): void {
    if (this.state !== 'playing') return;
    this.accumulated += this.audio.ctx.currentTime - this.startedAt;
    this.state = 'paused';
    this.stopScheduler();
    this.audio.stopAmbience();
    this.emit();
  }

  stop(): void {
    this.state = 'idle';
    this.accumulated = 0;
    this.bar = 0;
    this.currentBeat = 0;
    this.stopScheduler();
    this.audio.stopAmbience();
    this.emit();
  }

  /** 播放/暂停切换，供主按钮用 */
  async toggle(track?: Track): Promise<void> {
    if (this.state === 'playing') this.pause();
    else await this.play(track);
  }

  /**
   * 换曲：不做生硬切断，但也**不能阻塞界面**。
   *
   * 踩过的坑：最初用 window.setTimeout(整个淡出时长) 来收尾，
   * 结果换曲期间的任何交互（比如用户直接切到别的页面）都被这段等待吞掉了，
   * 界面上表现为"点了没反应，几秒后突然跳回去"。
   * 现在改成：淡出走音频时钟（采样级精确，不需要 JS 定时器），
   * 重新排程由排程器自己按期接管，不再有长定时器。
   */
  async switchTo(track: Track): Promise<void> {
    if (!this.track || this.state !== 'playing') {
      this.track = track;
      this.scale = SCALES[track.scale as ScaleName];
      await this.play();
      return;
    }

    // 2 拍淡出足够听出"换曲了"，也不会让用户等太久
    const fadeBeats = 2;
    const beatSec = 60 / this.track.bpm;
    const fadeSec = Math.max(0.9, beatSec * fadeBeats);

    this.state = 'switching';
    this.emit();

    const ctx = this.audio.ctx;
    const musicGain = this.audio.musicBus.gain;
    const now = ctx.currentTime;
    musicGain.cancelScheduledValues(now);
    musicGain.setValueAtTime(musicGain.value, now);
    musicGain.linearRampToValueAtTime(0.0001, now + fadeSec);

    this.audio.stopAmbience();

    // 换参数，但把起播时间往后推到淡出结束——排程器会自己等到那个时刻
    this.track = track;
    this.scale = SCALES[track.scale as ScaleName];
    this.accumulated = 0;
    this.resetMusicalState();
    this.startedAt = now + fadeSec;
    this.nextNoteTime = now + fadeSec + 0.1;

    // 淡入同样交给音频时钟
    musicGain.setValueAtTime(0.0001, now + fadeSec);
    musicGain.linearRampToValueAtTime(0.9, now + fadeSec + fadeSec * 0.8);

    this.state = 'playing';
    this.startAmbienceFor(track);
    this.ensureScheduler();
    this.emit();
  }

  private resetMusicalState(): void {
    this.currentBeat = 0;
    this.bar = 0;
    this.progressionIndex = 0;
    this.melodyDegree = 0;
    this.lastRhythm = 1;
  }

  private startAmbienceFor(track: Track): void {
    const kind = track.ambience as AmbienceName;
    if (kind) this.audio.startAmbience(kind, 0.2);
    else this.audio.stopAmbience();
  }

  /* ---------------- 排程循环 ---------------- */

  private ensureScheduler(): void {
    if (this.schedulerId !== null) return;
    this.schedulerId = window.setInterval(() => {
      this.tick();
    }, SCHEDULER_INTERVAL_MS);
  }

  private stopScheduler(): void {
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
  }

  private tick(): void {
    if (this.state !== 'playing' || !this.track) return;
    const horizon = this.audio.ctx.currentTime + LOOKAHEAD_S;
    // 一次 tick 内可能排多个音，用 while 而不是 if
    let guard = 0;
    while (this.nextNoteTime < horizon && guard < 64) {
      this.scheduleSlot(this.nextNoteTime);
      guard++;
    }
    if (guard > 0) this.emit();
  }

  /* ---------------- 一个"时值槽"的编排 ---------------- */

  private scheduleSlot(time: number): void {
    const track = this.track;
    if (!track) return;

    const beatSec = 60 / track.bpm;
    const rhythm = this.pickRhythm(track.density);
    const duration = rhythm * beatSec;

    // 呼吸感：±40ms 的起音抖动。这点不精确正是"人味"的来源。
    const jitter = (Math.random() - 0.5) * 0.08;
    const onset = Math.max(this.audio.ctx.currentTime, time + jitter);

    // 是否换和弦：每小节（4 拍）换一次
    const beatsPerBar = 4;
    const barIndex = Math.floor(this.currentBeat / beatsPerBar);
    if (barIndex !== this.bar) {
      this.bar = barIndex;
      this.progressionIndex = (this.progressionIndex + 1) % track.progression.length;
      this.playChordPulse(onset);
    }

    this.playMelodyNote(onset, duration);

    // 节奏层：只在强拍上偶尔敲一下，密度高的曲目更频繁
    const beatInBar = this.currentBeat % beatsPerBar;
    const onBeat = Math.abs(beatInBar - Math.round(beatInBar)) < 1e-6;
    if (onBeat && (track.voice === 'wood' ? Math.random() < 0.5 : Math.random() < 0.24)) {
      const woodMidi = degreeToMidi(track.root - 12, this.scale, 0) + (beatInBar === 0 ? 0 : 5);
      playVoice(
        { ctx: this.audio.ctx, out: this.audio.musicBus },
        'wood',
        woodMidi,
        onset,
        0.16,
        beatInBar === 0 ? -0.12 : 0.12,
      );
    }

    const division = rhythm;
    this.lastRhythm = rhythm;
    this.currentBeat += division;
    this.nextNoteTime = time + duration;
  }

  /** 旋律音：在音阶上随机游走，并倾向回归主音 */
  private playMelodyNote(time: number, duration: number): void {
    const track = this.track;
    if (!track) return;

    // 偶发休止：没有空隙的旋律会让人累
    if (Math.random() < 0.25 - track.density * 0.18) return;

    // 游走步长：大部分是 ±1，偶尔跳一下
    const r = Math.random();
    let step: number;
    if (r < 0.42) step = 1;
    else if (r < 0.7) step = -1;
    else if (r < 0.85) step = 2;
    else if (r < 0.95) step = -2;
    else step = Math.random() < 0.5 ? 3 : -3;

    this.melodyDegree += step;

    // 倾向回归：跑远了就被拉回来（这就是"好听的随机"和"难听的随机"的分界）
    if (Math.abs(this.melodyDegree) > 7) this.melodyDegree -= Math.sign(this.melodyDegree) * 2;
    // 30% 概率直接回到主音，给旋律一个"落点"
    if (Math.random() < 0.3) this.melodyDegree = 0;

    // 和弦进行把旋律往当拍的和弦音上靠
    const chordOffset = track.progression[this.progressionIndex] ?? 0;
    const degree = this.melodyDegree + chordOffset;

    const midi = degreeToMidi(track.root + 12, this.scale, degree);
    const pan = spreadPan(degree, 0.38);

    // 长音弱一点，短音亮一点，避免长音顶在脸上
    const gain = duration > 1 ? 0.26 : 0.34;

    playVoice({ ctx: this.audio.ctx, out: this.audio.musicBus }, track.voice as VoiceName, midi, time, gain, pan);

    // 混响湿度：按曲目设置实时调整，而不是每首重建节点
    const now = this.audio.ctx.currentTime;
    this.audio.reverbSend.gain.setTargetAtTime(track.reverb, now, 0.4);
  }

  /** 小节开始的低音：给进行一个地基 */
  private playChordPulse(time: number): void {
    const track = this.track;
    if (!track) return;
    const chordOffset = track.progression[this.progressionIndex] ?? 0;
    const bassMidi = degreeToMidi(track.root - 12, this.scale, chordOffset);
    const kind = track.mood === '沉' || track.mood === '静' ? 'bell' : 'pluck';
    playVoice(
      { ctx: this.audio.ctx, out: this.audio.musicBus },
      kind,
      bassMidi,
      time,
      kind === 'bell' ? 0.2 : 0.3,
      0,
    );
  }

  /* ---------------- 工具 ---------------- */

  /** 按密度在时值选项里加权抽一个，并抑制时值突变 */
  private pickRhythm(density: number): number {
    const d = Math.max(0, Math.min(1, density));
    const weights = RHYTHM_CHOICES.map((c) => {
      const base = c.weightAtLow + (c.weightAtHigh - c.weightAtLow) * d;
      // 跟上一次差太远的时值降权，让节奏有惯性
      const dist = Math.abs(Math.log2(c.value / this.lastRhythm));
      return base * Math.exp(-dist * 1.2);
    });
    const total = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * total;
    for (let i = 0; i < RHYTHM_CHOICES.length; i++) {
      r -= weights[i] as number;
      if (r <= 0) return (RHYTHM_CHOICES[i] as { value: number }).value;
    }
    return 1;
  }

  /**
   * 录制成 webm 下载。
   * 记录的是引擎的实际输出，所以录下来的东西和听到的完全一致。
   */
  createRecorder(): MediaRecorder {
    const dest = this.audio.ctx.createMediaStreamDestination();
    this.audio.master.connect(dest);
    const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : 'audio/webm';
    const rec = new MediaRecorder(dest.stream, { mimeType: mime });
    rec.addEventListener('stop', () => {
      try {
        this.audio.master.disconnect(dest);
      } catch {
        /* 已经断了 */
      }
    });
    return rec;
  }
}

/** 一个 UI 反馈音：极短，音量很小，用于悬停和点击 */
export function playUiTick(audio: AudioEngine, kind: 'hover' | 'click' | 'open' | 'close'): void {
  const { ctx, sfxBus } = audio;
  const t = ctx.currentTime + 0.005;
  const freq = kind === 'hover' ? 3200 : kind === 'click' ? 1800 : kind === 'open' ? 900 : 620;
  const gain = kind === 'hover' ? 0.045 : 0.09;

  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(freq * 0.72, t + 0.06);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(gain, t + 0.004);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);

  osc.connect(env).connect(sfxBus);
  osc.start(t);
  osc.stop(t + 0.12);
}

/** 一声木质"推门"，给首次进入用 */
export function playDoorCreak(audio: AudioEngine): void {
  const { ctx, sfxBus } = audio;
  const t = ctx.currentTime + 0.02;

  // 木头的摩擦：带通噪声 + 缓慢上扬
  const dur = 1.1;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, dur);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 9;
  bp.frequency.setValueAtTime(420, t);
  bp.frequency.linearRampToValueAtTime(760, t + dur * 0.7);
  bp.frequency.linearRampToValueAtTime(300, t + dur);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(0.14, t + 0.12);
  env.gain.linearRampToValueAtTime(0.08, t + dur * 0.75);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  src.connect(bp).connect(env).connect(sfxBus);
  src.start(t);
  src.stop(t + dur + 0.05);

  // 门轴的低频"吱"
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(78, t);
  osc.frequency.linearRampToValueAtTime(126, t + 0.5);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 640;
  const oEnv = ctx.createGain();
  oEnv.gain.setValueAtTime(0.0001, t);
  oEnv.gain.linearRampToValueAtTime(0.05, t + 0.1);
  oEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
  osc.connect(lp).connect(oEnv).connect(sfxBus);
  osc.start(t);
  osc.stop(t + 1);
}

/** 首页点击的拨弦，音高由点击位置决定 */
export function playSpatialNote(audio: AudioEngine, midi: number, pan: number, gain = 0.3): void {
  const t = audio.ctx.currentTime + 0.01;
  playVoice({ ctx: audio.ctx, out: audio.musicBus }, 'pluck', midi, t, gain, pan);
}

/** 供界面显示：把 MIDI 转成音名 */
export function midiLabel(midi: number): string {
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const name = names[((midi % 12) + 12) % 12] as string;
  const octave = Math.floor(midi / 12) - 1;
  return `${name}${octave}`;
}

export { midiToFreq };
