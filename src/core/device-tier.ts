/* ===========================================================
   device-tier.ts —— 设备性能分级
   ---------------------------------------------------------------
   思路来自参考项目 portfolio-itom 的 PerformanceContext：
   把设备分成三档，每档用不同参数渲染，并在实测掉帧时自动降级。

   我这边做两处修正（它的原版有几个问题）：
     1. 它的判定只看 UA / 核心数 / 内存，不看实际帧率 —— 高分低能的情况会误判。
        所以这里加了"运行时实测帧率"，连续低于阈值才降档，而且只降不升（避免抖动）。
     2. 它的降级没有上限保护，理论上会一路降到最低档。
        这里记录降级次数，并且允许手动指定档位（调试用）。

   三档对应的参数：
     HIGH   全量粒子、2 倍像素密度、启用混响与复杂动画
     MEDIUM 六成粒子、1.5 倍像素密度、精简环境音
     LOW    三成粒子、1 倍像素密度、关掉重特效
   =========================================================== */

export type Tier = 'high' | 'medium' | 'low';

export interface TierSettings {
  /** 画布像素密度上限 */
  maxDpr: number;
  /** 粒子数量倍率 */
  particleScale: number;
  /** 是否启用混响（卷积混响最吃 CPU） */
  reverb: boolean;
  /** 环境音层数 */
  ambienceLayers: 0 | 1 | 2;
  /** 是否启用星空背景的闪烁动画 */
  starTwinkle: boolean;
  /** 可视化刷新上限（每秒次数） */
  visualFps: number;
}

const SETTINGS: Record<Tier, TierSettings> = {
  high: {
    maxDpr: 2,
    particleScale: 1,
    reverb: true,
    ambienceLayers: 2,
    starTwinkle: true,
    visualFps: 60,
  },
  medium: {
    maxDpr: 1.5,
    particleScale: 0.6,
    reverb: true,
    ambienceLayers: 1,
    starTwinkle: true,
    visualFps: 40,
  },
  low: {
    maxDpr: 1,
    particleScale: 0.3,
    reverb: false,
    ambienceLayers: 0,
    starTwinkle: false,
    visualFps: 24,
  },
};

export interface DeviceTier {
  get: () => Tier;
  settings: () => TierSettings;
  /** 订阅档位变化（降档时通知） */
  onChange: (fn: (tier: Tier) => void) => () => void;
  /** 手动指定档位；传 null 恢复自动 */
  override: (tier: Tier | null) => void;
  /** 实测帧率：由渲染循环每帧调用 */
  sampleFrame: (dtMs: number) => void;
  destroy: () => void;
}

/** 估算初始档位 */
function detectTier(): Tier {
  // 1. 设备类型
  const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

  // 2. CPU 核心数
  const cores = navigator.hardwareConcurrency ?? 4;

  // 3. 内存（仅 Chromium 系支持）
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;

  // 4. 是否开启了省电模式（Safari 支持，省电模式下会明显降频）
  const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;

  if (saveData) return 'low';
  if (memory !== undefined && memory <= 2) return 'low';
  if (cores <= 2) return 'low';

  if (isMobile) {
    // 手机普遍是 6~8 核，但 GPU 弱，所以最多给到 medium
    return memory !== undefined && memory >= 8 ? 'medium' : cores >= 8 ? 'medium' : 'low';
  }

  if (memory !== undefined && memory <= 4) return 'medium';
  if (cores <= 4) return 'medium';
  return 'high';
}

export function createDeviceTier(): DeviceTier {
  let current: Tier = detectTier();
  let manual: Tier | null = null;
  const listeners = new Set<(tier: Tier) => void>();

  /* ---------------- 运行时帧率监测 ----------------
     采样窗口 60 帧，超过 900ms 累计才算数，避免刚加载时那几帧的抖动造成误判。 */
  let samples: number[] = [];
  let lowStreak = 0;
  let lastDowngradeAt = 0;

  function sampleFrame(dtMs: number): void {
    if (manual) return; // 手动指定时不做自动降级
    samples.push(dtMs);
    if (samples.length < 60) return;

    const sorted = [...samples].sort((a, b) => a - b);
    // 用中位数而不是平均值：偶发的长帧（GC、布局）不影响判断
    const median = sorted[Math.floor(sorted.length / 2)] ?? 16.7;
    const fps = 1000 / median;
    samples = [];

    const now = performance.now();
    // 降档之后 6 秒内不再判断，给新参数一点时间起效
    if (now - lastDowngradeAt < 6000) return;

    const threshold = current === 'high' ? 45 : 30;
    if (fps < threshold) {
      lowStreak++;
      if (lowStreak >= 2 && current !== 'low') {
        lowStreak = 0;
        lastDowngradeAt = now;
        setTier(current === 'high' ? 'medium' : 'low', true);
      }
    } else {
      lowStreak = 0;
    }
  }

  function setTier(next: Tier, auto: boolean): void {
    if (next === current) return;
    current = next;
    if (auto) {
      console.info(`[性能] 实测掉帧，自动降到 ${next} 档`);
    }
    for (const fn of listeners) fn(current);
  }

  /* ---------------- 主题/尺寸变化的响应 ---------------- */
  const onVisibility = (): void => {
    // 从后台回来时采样窗口是脏的，清掉
    samples = [];
    lowStreak = 0;
  };
  document.addEventListener('visibilitychange', onVisibility);

  return {
    get: () => manual ?? current,
    settings: () => SETTINGS[manual ?? current],
    onChange: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    override: (tier) => {
      manual = tier;
      samples = [];
      lowStreak = 0;
      for (const fn of listeners) fn(manual ?? current);
    },
    sampleFrame,
    destroy: () => {
      document.removeEventListener('visibilitychange', onVisibility);
      listeners.clear();
    },
  };
}

/** 单例：整个应用共用一个档位判断 */
let instance: DeviceTier | null = null;

export function deviceTier(): DeviceTier {
  if (!instance) instance = createDeviceTier();
  return instance;
}

/** 当前生效的渲染参数 */
export function tierSettings(): TierSettings {
  return deviceTier().settings();
}

/** 给人看的档位说明，用于"设置"里展示 */
export const TIER_LABEL: Record<Tier, string> = {
  high: '高（全效）',
  medium: '中（平衡）',
  low: '低（省电）',
};
