/* ===========================================================
   dom.ts —— 极简 DOM 助手
   不引入框架的代价：这些函数要写得好用，否则代码会很吵。
   =========================================================== */

type Attrs = Record<string, string | number | boolean | null | undefined>;

/**
 * 创建元素。
 * el('button', { class: 'btn', 'aria-pressed': true }, '文字')
 * 子元素可以是字符串、节点、null（自动跳过，方便写条件）。
 * attrs 允许传 null，这样 el('ul', null, ...) 读起来更整齐。
 */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs?: Attrs | null,
  ...children: (Node | string | null | undefined | false)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [name, value] of Object.entries(attrs)) {
      if (value === null || value === undefined || value === false) continue;
      if (value === true) node.setAttribute(name, '');
      else node.setAttribute(name, String(value));
    }
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    node.append(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

/** SVG 元素创建（HTML 的 createElement 不能用于 svg 命名空间） */
export function svg(tag: string, attrs?: Attrs, ...children: (Node | string)[]): SVGElement {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  if (attrs) {
    for (const [name, value] of Object.entries(attrs)) {
      if (value === null || value === undefined || value === false) continue;
      node.setAttribute(name, String(value));
    }
  }
  for (const child of children) node.append(child);
  return node;
}

/** 查询，找不到就抛错——宁可早失败，也不要后面莫名 undefined */
export function must<T extends Element = HTMLElement>(selector: string, root: ParentNode = document): T {
  const found = root.querySelector<T>(selector);
  if (!found) throw new Error(`找不到元素：${selector}`);
  return found;
}

export function maybe<T extends Element = HTMLElement>(
  selector: string,
  root: ParentNode = document,
): T | null {
  return root.querySelector<T>(selector);
}

/** 事件委托：在容器上监听，按 selector 匹配最近的祖先 */
export function delegate<K extends keyof HTMLElementEventMap>(
  root: ParentNode,
  type: K,
  selector: string,
  handler: (event: HTMLElementEventMap[K], target: HTMLElement) => void,
): () => void {
  const listener = (event: Event): void => {
    const e = event as HTMLElementEventMap[K];
    const start = e.target;
    if (!(start instanceof Element)) return;
    const matched = start.closest<HTMLElement>(selector);
    if (matched && root.contains(matched)) handler(e, matched);
  };
  root.addEventListener(type, listener);
  return () => root.removeEventListener(type, listener);
}

/** 清空子节点 */
export function clear(node: Element): void {
  while (node.firstChild) node.removeChild(node.firstChild);
}

/** 按帧节流：用于 pointermove 这类高频事件 */
export function onFrame<T extends unknown[]>(fn: (...args: T) => void): (...args: T) => void {
  let queued: T | null = null;
  let scheduled = false;
  return (...args: T) => {
    queued = args;
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      if (queued) {
        const a = queued;
        queued = null;
        fn(...a);
      }
    });
  };
}

/** 让一段文字逐字出现；返回取消函数 */
export function typewrite(
  target: HTMLElement,
  text: string,
  perChar = 42,
  onDone?: () => void,
): () => void {
  clear(target);
  const span = el('span');
  const caret = el('span', { class: 'typewriter-caret' });
  target.append(span, caret);
  let i = 0;
  let timer = 0;
  const step = (): void => {
    if (i >= text.length) {
      onDone?.();
      return;
    }
    span.textContent += text[i];
    i++;
    // 标点后多停一拍，读起来更像人在说话
    const ch = text[i - 1] ?? '';
    const extra = '，。；：、！？…—'.includes(ch) ? perChar * 4 : 0;
    timer = window.setTimeout(step, perChar + extra);
  };
  step();
  return () => window.clearTimeout(timer);
}

/** 简易模糊匹配：返回得分或 -1。连续命中得分更高，开头命中额外加分 */
export function fuzzyScore(query: string, text: string): number {
  if (query.length === 0) return 0;
  const q = query.toLowerCase();
  const t = text.toLowerCase();
  let score = 0;
  let ti = 0;
  let lastHit = -2;
  for (let qi = 0; qi < q.length; qi++) {
    const ch = q[qi] as string;
    if (ch === ' ') continue;
    const found = t.indexOf(ch, ti);
    if (found === -1) return -1;
    score += 10;
    if (found === lastHit + 1) score += 8; // 连续
    if (found === 0) score += 6; // 开头
    score -= Math.min(found - ti, 10); // 跨度惩罚
    lastHit = found;
    ti = found + 1;
  }
  // 越短的标题，命中越"精确"
  score -= Math.floor(text.length / 6);
  return score;
}
