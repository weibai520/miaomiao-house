/* ===========================================================
   audio-store.ts —— 音频引擎的接入点
   ---------------------------------------------------------------
   为什么要有这一层：音频对象要在多个房间之间共享，
   但每个房间都不应该自己 new 一个 AudioContext（浏览器会限制数量）。

   注意变量名：模块级的实例叫 engineInstance / playerInstance，
   导出的是同名动词式函数 audio() / player()，避免重名。
   =========================================================== */

import { ensureAudio, type AudioEngine } from '@/core/audio/engine';
import { GenerativePlayer, playUiTick } from '@/core/audio/generative';
import { loadBool, loadNumber, save } from '@/core/store';

let engineInstance: AudioEngine | null = null;
let playerInstance: GenerativePlayer | null = null;

/** 同步拿引擎：只有确认用户已经交互过（已 unlock）时才用 */
export function audioIfReady(): AudioEngine | null {
  return engineInstance;
}

export function playerIfReady(): GenerativePlayer | null {
  return playerInstance;
}

/**
 * 异步确保引擎可用。
 *
 * 这里**不等待** AudioContext.resume() 落地：在部分环境里
 * 它会永远 pending，await 会把整个启动流程挂死（整页空白）。
 * 唤醒由第一次真实手势兑现，见 main.ts 的 unlock。
 */
export async function audio(): Promise<AudioEngine> {
  if (!engineInstance) {
    engineInstance = await ensureAudio();
    engineInstance.setVolume(loadNumber('volume', 0.7));
    // 恢复上次的静音状态：用户按过静音，下次进来就不该自己响
    if (loadBool('muted', false)) engineInstance.setMuted(true);
    playerInstance = new GenerativePlayer(engineInstance);
  }
  engineInstance.unlock();
  return engineInstance;
}

export async function player(): Promise<GenerativePlayer> {
  await audio();
  if (!playerInstance) throw new Error('播放器初始化失败');
  return playerInstance;
}

/** 调整并持久化总音量 */
export function setVolume(v: number): void {
  save('volume', v);
  engineInstance?.setVolume(v);
  // 引擎在音量 > 0 时会自动取消静音，所以这里把状态同步出去
  if (v > 0 && loadBool('muted', false)) applyMute(false);
}

export function currentVolume(): number {
  return engineInstance?.volume ?? loadNumber('volume', 0.7);
}

/* ---------------- 静音 ---------------- */

export function isMuted(): boolean {
  return engineInstance?.isMuted ?? loadBool('muted', false);
}

/** 订阅静音状态变化（顶栏按钮与音乐厅都要跟着更新） */
const muteListeners = new Set<(muted: boolean) => void>();

export function onMuteChange(fn: (muted: boolean) => void): () => void {
  muteListeners.add(fn);
  return () => muteListeners.delete(fn);
}

/** 唯一的状态写入口：改引擎、写本地、通知订阅者，只在这一处发生 */
function applyMute(next: boolean): void {
  engineInstance?.setMuted(next);
  save('muted', next);
  for (const fn of muteListeners) fn(next);
}

/**
 * 切换静音。
 * 静音只把实际增益压到 0，不动用户设定的音量——
 * 所以取消静音后能回到原来的音量，而不是变回默认值。
 */
export function toggleMute(): boolean {
  const next = !isMuted();
  applyMute(next);
  return next;
}

/** 供界面直接指定静音状态（例如设置面板里的开关） */
export function setMuted(next: boolean): void {
  applyMute(next);
}

/* ---------------- 界面音效 ---------------- */

let lastHoverAt = 0;

/**
 * 悬停的轻响。
 * 有节流：鼠标扫过一排按钮时不应该变成一段噪音，
 * 而且音量压得很低，只提供"这里有东西"的触感。
 */
export function hoverTick(): void {
  const now = performance.now();
  if (now - lastHoverAt < 90) return;
  lastHoverAt = now;
  if (!engineInstance || !engineInstance.isUnlocked) return;
  playUiTick(engineInstance, 'hover');
}

export function clickTick(): void {
  if (!engineInstance || !engineInstance.isUnlocked) return;
  playUiTick(engineInstance, 'click');
}

export function openTick(open: boolean): void {
  if (!engineInstance || !engineInstance.isUnlocked) return;
  playUiTick(engineInstance, open ? 'open' : 'close');
}
