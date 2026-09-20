/* ===========================================================
   store.ts —— 本地持久化
   只存"用户的痕迹"：音量、主题、收藏、点击次数、记录。
   不存内容本身（内容在 src/data 里）。
   =========================================================== */

const NS = 'mmw'; // miaomiao house

function key(name: string): string {
  return `${NS}:${name}`;
}

/** 读一个 JSON 值，坏数据不炸，退回默认值 */
export function load<T>(name: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key(name));
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** 写一个 JSON 值；配额满或隐私模式失败时静默忽略，不影响体验 */
export function save(name: string, value: unknown): void {
  try {
    localStorage.setItem(key(name), JSON.stringify(value));
  } catch {
    /* 存不下就算了，不要因此打断用户 */
  }
}

export function remove(name: string): void {
  try {
    localStorage.removeItem(key(name));
  } catch {
    /* 同上 */
  }
}

/* ---------------- 主题 ---------------- */

export type ThemeChoice = 'auto' | 'light' | 'dark';

const THEME_KEY = 'theme';

/** 默认跟随系统。屋主试过默认暗色，觉得不对，改回 auto。 */
const DEFAULT_THEME: ThemeChoice = 'auto';

export function getThemeChoice(): ThemeChoice {
  return load<ThemeChoice>(THEME_KEY, DEFAULT_THEME);
}

export function applyTheme(choice: ThemeChoice): void {
  const root = document.documentElement;
  if (choice === 'auto') {
    root.removeAttribute('data-theme');
  } else {
    root.setAttribute('data-theme', choice);
  }
  save(THEME_KEY, choice);
}

/** auto → light → dark → auto */
export function cycleTheme(): ThemeChoice {
  const order: ThemeChoice[] = ['auto', 'light', 'dark'];
  const cur = getThemeChoice();
  const next = order[(order.indexOf(cur) + 1) % order.length] as ThemeChoice;
  applyTheme(next);
  return next;
}

/* ---------------- 收藏 ---------------- */

const FAV_KEY = 'favorites';

export function getFavorites(): string[] {
  return load<string[]>(FAV_KEY, []);
}

export function isFavorite(id: string): boolean {
  return getFavorites().includes(id);
}

/** 切换收藏，返回切换后的状态 */
export function toggleFavorite(id: string): boolean {
  const list = getFavorites();
  const i = list.indexOf(id);
  if (i >= 0) {
    list.splice(i, 1);
    save(FAV_KEY, list);
    return false;
  }
  list.push(id);
  save(FAV_KEY, list);
  return true;
}

/* ---------------- 点击热度（导航站排序用） ---------------- */

const HITS_KEY = 'hits';

export function getHits(): Record<string, number> {
  return load<Record<string, number>>(HITS_KEY, {});
}

export function bumpHit(id: string): number {
  const hits = getHits();
  const next = (hits[id] ?? 0) + 1;
  hits[id] = next;
  save(HITS_KEY, hits);
  return next;
}

/* ---------------- 通用数值 ---------------- */

export function loadNumber(name: string, fallback: number): number {
  const v = load<number | null>(name, null);
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

export function loadBool(name: string, fallback: boolean): boolean {
  const v = load<boolean | null>(name, null);
  return typeof v === 'boolean' ? v : fallback;
}
