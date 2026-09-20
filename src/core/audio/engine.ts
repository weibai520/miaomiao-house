/* ===========================================================
   engine.ts —— 音频引擎
   ---------------------------------------------------------------
   三条总线：music（走混响）/ sfx（干脆）/ ambience（环境铺底）
   混响的脉冲响应是程序化生成的，不下载 IR 文件。
   全站零音频文件——这一点可以用 DevTools 的 Network 面板验证。
   =========================================================== */

import { noiseBuffer } from './voices';

export type BusName = 'music' | 'sfx' | 'ambience';

export class AudioEngine {
  readonly ctx: AudioContext;
  readonly master: GainNode;
  readonly compressor: DynamicsCompressorNode;
  readonly analyser: AnalyserNode;
  readonly musicBus: GainNode;
  readonly sfxBus: GainNode;
  readonly ambienceBus: GainNode;
  readonly reverbSend: GainNode;

  /** 总音量（用户设置的那个） */
  private userVolume = 0.7;
  /** 是否静音。静音不改变 userVolume，取消静音后能回到原来的音量 */
  private muted = false;
  private unlocked = false;
  private analyserData: Uint8Array | null = null;

  constructor() {
    const Ctor: typeof AudioContext =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) throw new Error('这个浏览器不支持 Web Audio API，声音功能无法启用');
    this.ctx = new Ctor({ latencyHint: 'interactive' });

    // 压缩器兜底：叠音多的时候不让它爆掉
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.knee.value = 26;
    this.compressor.ratio.value = 3.2;
    this.compressor.attack.value = 0.006;
    this.compressor.release.value = 0.22;

    this.master = this.ctx.createGain();
    this.master.gain.value = this.userVolume;

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.82;

    // 接法：总线 → compressor → master → analyser → 输出
    this.compressor.connect(this.master).connect(this.analyser).connect(this.ctx.destination);

    this.musicBus = this.ctx.createGain();
    this.sfxBus = this.ctx.createGain();
    this.ambienceBus = this.ctx.createGain();
    this.musicBus.gain.value = 0.9;
    this.sfxBus.gain.value = 0.75;
    this.ambienceBus.gain.value = 0.5;

    this.musicBus.connect(this.compressor);
    this.sfxBus.connect(this.compressor);
    this.ambienceBus.connect(this.compressor);

    // 程序化混响：给音乐总线加一层空间
    const convolver = this.ctx.createConvolver();
    convolver.buffer = this.buildImpulseResponse(2.6, 2.4);
    this.reverbSend = this.ctx.createGain();
    this.reverbSend.gain.value = 0.6;
    this.musicBus.connect(this.reverbSend).connect(convolver).connect(this.compressor);
  }

  /* ---------------- 生命周期 ---------------- */

  /**
   * 浏览器要求音频必须在用户手势之后启动。
   * 这个方法在第一次点击/按键时被调用。
   *
   * 关键点：**绝不 await resume()**。
   * 在某些环境（例如无头浏览器、或被策略限制的上下文）里，
   * resume() 返回的 Promise 会永远处于 pending 状态。
   * 一旦 await 它，调用链上所有东西都会被挂住——
   * 表现就是整页空白、没有任何报错。这里只发起唤醒，不等结果。
   */
  unlock(): void {
    if (this.ctx.state === 'running') {
      this.unlocked = true;
      return;
    }
    // 先按"能出声"处理，允许后续音符被排程；
    // resume 真正落地之前 Web Audio 会静默丢弃它们，不会报错。
    this.unlocked = true;
    void this.ctx.resume().then(
      () => {
        this.unlocked = this.ctx.state === 'running';
      },
      () => {
        this.unlocked = false;
      },
    );
  }

  get isUnlocked(): boolean {
    return this.unlocked && this.ctx.state === 'running';
  }

  get volume(): number {
    return this.userVolume;
  }

  get isMuted(): boolean {
    return this.muted;
  }

  /** 实际送到扬声器的增益：静音时是 0，但 userVolume 保持不变 */
  private effectiveGain(): number {
    return this.muted ? 0 : this.userVolume;
  }

  /** 设置总音量，带极短的平滑，避免拖动滑块时出现"滋"声 */
  setVolume(v: number): void {
    this.userVolume = Math.max(0, Math.min(1, v));
    // 音量被调起来时自动取消静音，避免"拉了滑块却没声音"的困惑
    if (this.userVolume > 0) this.muted = false;
    this.applyGain();
  }

  /**
   * 静音 / 取消静音。
   * 关键点：静音**不改** userVolume，只把实际增益压到 0，
   * 所以取消静音时能回到原来的音量，而不是变回默认值。
   * （这个思路参考自 portfolio-itom 的 audioManager：它给每个音效存了 _baseVolume。）
   */
  setMuted(next: boolean): void {
    this.muted = next;
    this.applyGain();
  }

  /** 把当前音量与静音状态一起送到 master 增益 */
  private applyGain(): void {
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(this.effectiveGain(), now, 0.02);
  }

  /** 从 AnalyserNode 取频谱，长度 = frequencyBinCount */
  spectrum(): Uint8Array {
    if (!this.analyserData || this.analyserData.length !== this.analyser.frequencyBinCount) {
      this.analyserData = new Uint8Array(this.analyser.frequencyBinCount);
    }
    // TS 5.6 起 Uint8Array 是泛型化的，这里的类型断言只为对齐 DOM 签名
    this.analyser.getByteFrequencyData(this.analyserData as Uint8Array<ArrayBuffer>);
    return this.analyserData;
  }

  /** 时域波形，用于示波器视图 */
  waveform(): Uint8Array {
    const data = new Uint8Array(this.analyser.fftSize);
    this.analyser.getByteTimeDomainData(data as Uint8Array<ArrayBuffer>);
    return data;
  }

  /* ---------------- 环境音 ---------------- */

  private ambienceNodes: Array<{ stop: () => void }> = [];

  /**
   * 环境铺底：水声 / 风声 / 夏夜。
   * 全部是滤波后的噪声 + 极慢的 LFO 调制，所以不会"循环听到重复"。
   */
  startAmbience(kind: 'water' | 'wind' | 'night', level = 0.22): void {
    this.stopAmbience();
    const { ctx } = this;
    const out = this.ambienceBus;

    const buildNoiseLayer = (
      filterType: BiquadFilterType,
      freq: number,
      q: number,
      lfoRate: number,
      lfoDepth: number,
      gain: number,
      destination: AudioNode,
    ): void => {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(ctx, 4);
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.value = freq;
      filter.Q.value = q;

      const g = ctx.createGain();
      g.gain.value = gain;

      // 慢速 LFO 让噪声"活"起来，避免听出循环点
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = lfoRate;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = lfoDepth;
      lfo.connect(lfoGain).connect(filter.frequency);

      src.connect(filter).connect(g).connect(destination);
      src.start();
      lfo.start();

      this.ambienceNodes.push({
        stop: () => {
          try {
            src.stop();
            lfo.stop();
          } catch {
            /* 已经停了 */
          }
          src.disconnect();
          lfo.disconnect();
          filter.disconnect();
          g.disconnect();
          lfoGain.disconnect();
        },
      });
    };

    const master = ctx.createGain();
    master.gain.value = level;
    master.connect(out);
    this.ambienceNodes.push({
      stop: () => {
        master.disconnect();
      },
    });

    if (kind === 'water') {
      // 一层低沉的水流 + 一层高频的水花
      buildNoiseLayer('lowpass', 700, 0.7, 0.07, 180, 0.9, master);
      buildNoiseLayer('bandpass', 2400, 0.8, 0.13, 900, 0.22, master);
    } else if (kind === 'wind') {
      buildNoiseLayer('lowpass', 480, 0.5, 0.05, 260, 0.85, master);
      buildNoiseLayer('bandpass', 1100, 0.6, 0.09, 420, 0.14, master);
    } else {
      // 夏夜：极低频的嗡鸣 + 偶尔的高频"虫声"层
      buildNoiseLayer('lowpass', 260, 0.6, 0.03, 90, 0.8, master);
      buildNoiseLayer('bandpass', 5200, 6, 0.21, 1800, 0.07, master);
    }
  }

  stopAmbience(): void {
    for (const n of this.ambienceNodes) n.stop();
    this.ambienceNodes = [];
  }

  /* ---------------- 混响 IR ---------------- */

  /**
   * 程序化生成脉冲响应：
   * 噪声 × 指数衰减，前 30ms 加一点早期反射的稀疏感。
   * 2.6 秒的室内混响，听起来像一间有木地板的屋子。
   */
  private buildImpulseResponse(seconds: number, decay: number): AudioBuffer {
    const rate = this.ctx.sampleRate;
    const len = Math.max(1, Math.floor(rate * seconds));
    const buf = this.ctx.createBuffer(2, len, rate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        // 指数衰减 + 一点非线性，尾部收得更自然
        const env = Math.pow(1 - t, decay);
        data[i] = (Math.random() * 2 - 1) * env;
      }
      // 早期反射：在开头撒几个脉冲，让空间有"墙"
      const taps = [0.011, 0.019, 0.028, 0.041, 0.058];
      for (const tap of taps) {
        const idx = Math.floor(tap * rate) + ch * 37;
        if (idx < len) {
          data[idx] = (data[idx] as number) + (ch === 0 ? 0.5 : -0.45);
        }
      }
    }
    return buf;
  }
}

/** 单例：整个应用只有一个 AudioContext */
let instance: AudioEngine | null = null;

export function getAudioEngine(): AudioEngine {
  if (!instance) instance = new AudioEngine();
  return instance;
}

/**
 * 惰性唤醒：不在模块加载时就 resume（浏览器会警告），
 * 而是等第一次真实手势。注意这个函数只是"发起"唤醒，不等待落地。
 */
export async function ensureAudio(): Promise<AudioEngine> {
  const engine = getAudioEngine();
  engine.unlock();
  return engine;
}
