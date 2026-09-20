/* ===========================================================
   typing-line.ts —— 终端式打字副标题
   ---------------------------------------------------------------
   一行字自己打出来、停一下、擦掉，换下一句。

   参考站（Fuyukawa Kagari）的首页副标题就是这个做法：
   它让静态的自我介绍有了"这里有人在打字"的活气，
   比一行读不完的感想便宜得多，也安静得多。

   四个必须处理好的地方，缺一个都会变成 bug：
     1. **可清理**：递归 setTimeout 而不是 setInterval。
        setInterval 在页面切走后还会一直排队，越积越多。
     2. **尊重 prefers-reduced-motion**：直接显示第一句，不做打字。
        闪烁的光标对视前庭敏感的人是实打实的困扰。
     3. **不可见时停**：切到别的标签页就暂停，回来接着打。
        排在后台的打字动画会白白烧电，而且回来时是"补帧"式的乱跳。
     4. **滚出视口时停**：首页很长，用户滚到下面时上面那行字没必要继续跑。
        用 IntersectionObserver，比每帧查位置便宜。
   =========================================================== */

export interface TypingLineOptions {
  /** 每打一个字的间隔（毫秒） */
  typeMs?: number;
  /** 一整句打完后的停顿 */
  holdMs?: number;
  /** 擦除速度 */
  eraseMs?: number;
  /** 换句之间的停顿 */
  gapMs?: number;
}

export interface TypingLine {
  el: HTMLElement;
  destroy: () => void;
}

/** 光标用 CSS 画，不占文本内容 —— 否则"擦掉"时会连光标一起擦没 */
function buildDom(): {
  root: HTMLElement;
  prefix: HTMLElement;
  text: HTMLElement;
  cursor: HTMLElement;
} {
  const text = document.createElement('span');
  text.className = 'typing__text';

  const cursor = document.createElement('span');
  cursor.className = 'typing__cursor';
  cursor.setAttribute('aria-hidden', 'true');

  const line = document.createElement('span');
  line.className = 'typing__line';
  line.append(text, cursor);

  const prefix = document.createElement('span');
  prefix.className = 'typing__prefix';
  prefix.setAttribute('aria-hidden', 'true');
  // 终端提示符。写成假路径而不是 $ ，是为了和站点"一间屋子"的说法对上
  prefix.textContent = 'weibai@miaomiao:~$';

  const root = document.createElement('div');
  root.className = 'typing';
  root.append(prefix, line);

  return { root, prefix, text, cursor };
}

export function createTypingLine(lines: string[], options: TypingLineOptions = {}): TypingLine {
  const typeMs = options.typeMs ?? 62;
  const holdMs = options.holdMs ?? 2200;
  const eraseMs = options.eraseMs ?? 26;
  const gapMs = options.gapMs ?? 420;

  const { root, text, cursor } = buildDom();

  /* 无障碍：打字机效果对屏幕阅读器是噪音（每打一个字都可能被念一次），
     所以整行标成 aria-hidden，另外放一份完整文本给读屏软件。 */
  root.setAttribute('aria-hidden', 'true');
  const srOnly = document.createElement('p');
  // 复用 base.css 里已有的工具类，不另造一套
  srOnly.className = 'visually-hidden';
  srOnly.textContent = lines.join('。');
  root.after(srOnly);

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 静态模式：显示第一句，光标不闪
  if (reduceMotion || lines.length === 0) {
    text.textContent = lines[0] ?? '';
    cursor.classList.add('typing__cursor--still');
    return {
      el: wrap(root, srOnly),
      destroy: () => {
        root.remove();
        srOnly.remove();
      },
    };
  }

  let timer = 0;
  let destroyed = false;
  let visible = true;
  let pageVisible = !document.hidden;
  let lineIndex = 0;
  let charIndex = 0;
  let mode: 'typing' | 'holding' | 'erasing' | 'gapping' = 'typing';

  const currentLine = (): string => lines[lineIndex] ?? '';

  function schedule(delay: number): void {
    window.clearTimeout(timer);
    if (destroyed || !visible || !pageVisible) return;
    timer = window.setTimeout(step, delay);
  }

  function step(): void {
    if (destroyed || !visible || !pageVisible) return;
    const full = currentLine();

    if (mode === 'typing') {
      charIndex += 1;
      text.textContent = full.slice(0, charIndex);
      if (charIndex >= full.length) {
        mode = 'holding';
        schedule(holdMs);
      } else {
        schedule(typeMs);
      }
      return;
    }

    if (mode === 'holding') {
      mode = 'erasing';
      schedule(eraseMs);
      return;
    }

    if (mode === 'erasing') {
      charIndex -= 1;
      text.textContent = full.slice(0, Math.max(0, charIndex));
      if (charIndex <= 0) {
        charIndex = 0;
        mode = 'gapping';
        schedule(gapMs);
      } else {
        schedule(eraseMs);
      }
      return;
    }

    // gapping：换下一句，从头开始打
    lineIndex = (lineIndex + 1) % lines.length;
    charIndex = 0;
    mode = 'typing';
    schedule(typeMs);
  }

  const onVisibility = (): void => {
    pageVisible = !document.hidden;
    if (pageVisible) schedule(240);
    else window.clearTimeout(timer);
  };
  document.addEventListener('visibilitychange', onVisibility);

  /* 滚出视口就停。首页很长，没必要让上面那行字一直空转。
     老浏览器没有 IntersectionObserver 就当作一直可见。 */
  let observer: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== 'undefined') {
    observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        visible = entry.isIntersecting;
        if (visible) schedule(240);
        else window.clearTimeout(timer);
      },
      { threshold: 0 },
    );
    observer.observe(root);
  }

  schedule(typeMs);

  return {
    el: wrap(root, srOnly),
    destroy: () => {
      destroyed = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      observer?.disconnect();
      root.remove();
      srOnly.remove();
    },
  };
}

/** 两半包成一个容器，方便外面直接 append 一个节点 */
function wrap(root: HTMLElement, srOnly: HTMLElement): HTMLElement {
  const box = document.createElement('div');
  box.className = 'typing-host';
  box.append(root, srOnly);
  return box;
}
