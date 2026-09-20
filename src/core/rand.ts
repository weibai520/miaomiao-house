/* ===========================================================
   rand.ts —— 随机与哈希
   原则：凡是"同一天/同一次"应该稳定的随机，都用种子随机，
   而不是 Math.random()。否则用户刷新一次页面，昨天的回忆就变了。
   =========================================================== */

/** 均匀随机浮点 [min, max) */
export function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/** 均匀随机整数 [min, max] 闭区间 */
export function randInt(min: number, max: number): number {
  return Math.floor(min + Math.random() * (max - min + 1));
}

/** 概率为 p 时返回 true */
export function chance(p: number): boolean {
  return Math.random() < p;
}

/** 数组随机取一个；空数组返回 undefined */
export function pick<T>(arr: readonly T[]): T | undefined {
  if (arr.length === 0) return undefined;
  return arr[Math.floor(Math.random() * arr.length)];
}

/** 数组随机取 n 个（不重复） */
export function pickN<T>(arr: readonly T[], n: number): T[] {
  const copy = [...arr];
  const out: T[] = [];
  while (out.length < n && copy.length > 0) {
    const i = Math.floor(Math.random() * copy.length);
    out.push(copy.splice(i, 1)[0] as T);
  }
  return out;
}

/** 原地洗牌（Fisher–Yates） */
export function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j] as T, arr[i] as T];
  }
  return arr;
}

/** 把任意字符串折成 32 位整数（FNV-1a） */
export function hashString(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32：小而够用的种子伪随机数生成器 */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 今天的日期键，形如 2026-08-26（本地时区） */
export function dayKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * 按种子从数组里稳定地取一个。
 * 用于"每日一句"：同一天无论刷新多少次都是同一句。
 */
export function seededPick<T>(arr: readonly T[], seed: string): T | undefined {
  if (arr.length === 0) return undefined;
  const rnd = seededRandom(hashString(seed));
  return arr[Math.floor(rnd() * arr.length)];
}

/** 把活跃度折成 0~1 的权重，用于排序（对数压缩，避免一两个站压倒全部） */
export function popularityWeight(count: number): number {
  return Math.log1p(count) / Math.log1p(50);
}
