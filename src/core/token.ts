/* ===========================================================
   token.ts —— 从 CSS 令牌里取色（给 canvas / 分享卡片用）
   ---------------------------------------------------------------
   为什么不能直接 getPropertyValue('--ink')：

   tokens.css 现在用 light-dark(亮值, 暗值) 表达两套主题。
   自定义属性存的是**没有解析过的 token 流**，
   所以 getPropertyValue('--ink') 返回的是字符串
   "light-dark(#46506b, #e6e9f2)" —— 一个函数表达式，不是一个颜色。

   这个字符串交给 canvas 是非法的。而 canvas 遇到非法 fillStyle
   **不抛错、不上报**，只是默默保留上一个值。
   于是画面变成黑色或上一笔的颜色，控制台干干净净。
   换皮那天全站有三处踩了这个坑（音乐厅可视化、分享卡片、首页手绘），
   所以把正确读法收进这一个文件，以后不要再各写各的。

   正确做法：把 var(--令牌) 塞进一个真实元素的 background-color，
   让浏览器替我们解析，再读计算后的 rgb()。

   ---------------------------------------------------------------
   第二个坑：探针元素**不能复用**（2026-09 实测）
   ---------------------------------------------------------------
   复用同一个元素、只换 var() 引用，Chrome 会把第一次的解析结果
   一直返回给你 —— 读 --bg-sky-top / --bg-sky-mid / --bg-sky-low
   三个不同的令牌，得到的全是第一个的颜色。

   实测对照（同一页、同一时刻）：

     每次新建元素    → rgb(233,241,251) / rgb(242,236,248) / rgb(253,239,245)  ✓
     复用元素        → 三个都是 rgb(233,241,251)                                ✗
     复用 + 强制重排 → 同上                                                     ✗
     复用 + 先写哨兵 → 同上                                                     ✗

   表现是背景渐变整个塌成一个纯色。所以下面每次解析都新建元素。

   新建有成本，所以外面套一层按"主题代号"失效的缓存：
   一帧里画几十次也只解析一次，切主题时自动作废。
   =========================================================== */

/** 主题代号。data-theme 或系统偏好一变就 +1，缓存随之作废 */
let themeGeneration = 0;
const resolvedCache = new Map<string, string>();

function bumpGeneration(): void {
  themeGeneration += 1;
  resolvedCache.clear();
}

/* 主题是加在 <html> 上的 data-theme 属性。
   另外还要听系统偏好 —— 用户没手动选主题时，跟随的就是它。 */
try {
  new MutationObserver(bumpGeneration).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', bumpGeneration);
} catch {
  /* 极老的环境没有 MutationObserver 也不影响取色，只是缓存不失效 */
}

/** 新建一个临时元素把令牌解析成真颜色，解析完立刻删掉 */
function resolve(name: string): string | null {
  try {
    const p = document.createElement('span');
    p.setAttribute('aria-hidden', 'true');
    p.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;visibility:hidden';
    p.style.backgroundColor = `var(${name})`;
    document.body.append(p);
    const v = getComputedStyle(p).backgroundColor;
    p.remove();
    return v && v.length > 0 ? v : null;
  } catch {
    return null;
  }
}

/**
 * 取一个颜色令牌**解析后**的值，返回 `rgb()` / `rgba()` 字符串。
 *
 * 令牌不存在时返回 fallback —— 靠 background-color 不继承这一点判断：
 * 令牌缺失会让声明"计算时失效"，该属性于是退回初始值（透明），
 * 而继承属性（比如 color）会从父级继承，那样就分不清缺失和恰好同色了。
 */
export function readColor(name: string, fallback: string): string {
  const hit = resolvedCache.get(name);
  if (hit !== undefined) return hit;

  const v = resolve(name);
  // 透明 = 令牌没解析出来（缺失，或者根本不是颜色）
  const ok = v !== null && v !== 'rgba(0, 0, 0, 0)' && v !== 'transparent';
  const result = ok ? v : fallback;
  resolvedCache.set(name, result);
  return result;
}

/**
 * 取令牌的**原始**字符串值。
 * 只用于长度、时长、数字这类不需要浏览器解析的值。
 * 颜色一律走 readColor —— 用这个读颜色会得到 light-dark(...) 原文。
 */
export function readToken(name: string, fallback: string): string {
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v.length > 0 ? v : fallback;
  } catch {
    return fallback;
  }
}

/** 当前主题代号。外面要自己缓存一整份色板时，可以用它当缓存的键 */
export function themeKey(): number {
  return themeGeneration;
}

/**
 * 解析出来的颜色转成 `r, g, b` 三段，方便拼 rgba()。
 * 画噪点、做渐变透明度时要用。
 */
export function rgbTriplet(color: string, fallback = '70, 80, 107'): string {
  const m = color.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/);
  if (!m) return fallback;
  return `${Math.round(Number(m[1]))}, ${Math.round(Number(m[2]))}, ${Math.round(Number(m[3]))}`;
}
