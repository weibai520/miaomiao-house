/* ===========================================================
   command.ts —— 命令面板（Ctrl/Cmd+K）
   ---------------------------------------------------------------
   键盘流是这个网站"有用"的关键：能搜到房间、曲目、句子、工具、导航，
   不用记住它们各自藏在哪个角落。

   打开方式：Ctrl/Cmd+K，或者单独按 /
   =========================================================== */

import { el, fuzzyScore } from '@/core/dom';

export type CommandKind = '房间' | '曲目' | '句子' | '工具' | '导航' | '操作';

export interface Command {
  id: string;
  kind: CommandKind;
  title: string;
  subtitle?: string;
  /** 单字图标 */
  icon?: string;
  /** 参与搜索但不出现在标题里的关键词 */
  keywords?: string;
  run: () => void;
}

export interface CommandPaletteOptions {
  /** 每次打开时现取，这样刚加的内容马上能搜到 */
  getCommands: () => Command[];
  /** 打开/关闭时的声音反馈 */
  onToggleSound?: (open: boolean) => void;
}

export interface CommandPalette {
  /** 面板根节点。调用方负责把它插进文档——不插进去它永远不会显示。 */
  root: HTMLElement;
  open: () => void;
  close: () => void;
  toggle: () => void;
  isOpen: () => boolean;
  refresh: () => void;
  /** 仅用于开发期排查搜索排序：返回命中字段与得分明细 */
  debugScores: (query: string) => string[];
  destroy: () => void;
}

interface Scored {
  command: Command;
  score: number;
}

export function createCommandPalette(opts: CommandPaletteOptions): CommandPalette {
  const input = el('input', {
    type: 'text',
    placeholder: '找房间、曲目、句子、工具、导航…',
    'aria-label': '命令面板搜索框',
    role: 'combobox',
    'aria-expanded': 'true',
    'aria-controls': 'command-list',
    autocomplete: 'off',
    spellcheck: 'false',
  });

  const list = el('div', {
    class: 'command__list',
    id: 'command-list',
    role: 'listbox',
    'aria-label': '搜索结果',
  });

  const panel = el(
    'div',
    { class: 'command__panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': '命令面板' },
    el('div', { class: 'command__field' }, el('span', { class: 'command__glyph' }, '妙'), input),
    list,
    el(
      'div',
      { class: 'command__foot' },
      el('span', null, el('kbd', null, '↑'), el('kbd', null, '↓'), ' 选择'),
      el('span', null, el('kbd', null, 'Enter'), ' 打开'),
      el('span', null, el('kbd', null, 'Esc'), ' 关闭'),
      el('span', null, el('kbd', null, '/'), ' 快速搜索'),
    ),
  );

  const root = el('div', { class: 'command', 'data-open': 'false', 'aria-hidden': 'true' }, panel);

  let open = false;
  let commands: Command[] = [];
  let filtered: Command[] = [];
  let activeIndex = 0;
  let lastAnchor: HTMLElement | null = null;

  /* ---------------- 过滤 ---------------- */

  /** 调试用：最近一次过滤的得分明细 */
  const lastDebug: string[] = [];

  /**
   * 打分。
   * 关键设计：字段之间用"优先级档位"而不是"权重系数"。
   * 一个长描述里恰好出现关键词，绝不能压过标题里的直接命中——
   * 否则搜「音」第一条会是一个描述里带"音效"的外链站，而不是音乐厅。
   */
  function scoreCommand(q: string, c: Command): { score: number; field: string } | null {
    // 档位：标题命中永远高于其他字段，哪怕其他字段得分再高
    const TIER_TITLE = 1000;
    const TIER_KEYWORDS = 300;
    const TIER_KIND = 100;
    let best = -1;
    let field = '';

    const consider = (text: string, name: string, tier: number): void => {
      if (text.length === 0) return;
      const s = fuzzyScore(q, text);
      if (s < 0) return;
      const total = tier + s;
      if (total > best) {
        best = total;
        field = name;
      }
    };

    consider(c.title, 'title', TIER_TITLE);
    consider(c.keywords ?? '', 'keywords', TIER_KEYWORDS);
    consider(c.kind, 'kind', TIER_KIND);
    // 副标题只作兜底显示用，能搜到但排最后
    consider(c.subtitle ?? '', 'subtitle', 0);

    if (best < 0) return null;

    // 整串连续命中的奖励：搜「音乐」应该比搜「音」更精准地命中「音乐厅」
    if (c.title.toLowerCase().includes(q.toLowerCase())) best += 400;
    return { score: best, field };
  }

  /** 过滤后按得分排序；debug 打开时顺手记录命中的字段和分数，便于排查排序问题 */
  function computeFiltered(query: string, debug = false): Command[] {
    lastDebug.length = 0;
    const q = query.trim();
    if (q.length === 0) {
      // 没输入时：按类别给出一个有代表性的短列表，而不是全部倒出来
      const order: CommandKind[] = ['房间', '操作', '曲目', '句子', '工具'];
      const out: Command[] = [];
      for (const kind of order) {
        const take = kind === '房间' ? 8 : kind === '操作' ? 4 : 3;
        out.push(...commands.filter((c) => c.kind === kind).slice(0, take));
      }
      return out.slice(0, 16);
    }

    const scored: Scored[] = [];
    for (const c of commands) {
      const hit = scoreCommand(q, c);
      if (!hit) continue;
      scored.push({ command: c, score: hit.score });
      if (debug) lastDebug.push(`${c.title} | ${hit.field} | ${hit.score}`);
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 30).map((s) => s.command);
  }

  /* ---------------- 渲染 ---------------- */

  function render(): void {
    list.replaceChildren();

    if (filtered.length === 0) {
      list.append(
        el(
          'div',
          { class: 'command__empty' },
          '没找到。试试更短的关键词，比如「音」「导航」「红」。',
        ),
      );
      input.removeAttribute('aria-activedescendant');
      return;
    }

    let lastKind: CommandKind | null = null;

    filtered.forEach((c, i) => {
      if (c.kind !== lastKind) {
        list.append(el('div', { class: 'command__group' }, c.kind));
        lastKind = c.kind;
      }

      const item = el('button', {
        type: 'button',
        class: 'command__item',
        id: `command-item-${i}`,
        role: 'option',
        'aria-selected': String(i === activeIndex),
        'data-active': String(i === activeIndex),
      });
      item.append(
        el('span', { class: 'command__item-icon', 'aria-hidden': 'true' }, c.icon ?? '·'),
        el('span', { class: 'command__item-title' }, c.title),
      );
      if (c.subtitle) item.append(el('span', { class: 'command__item-sub' }, c.subtitle));

      item.addEventListener('mouseenter', () => {
        if (activeIndex === i) return;
        activeIndex = i;
        updateActive();
      });
      item.addEventListener('click', () => {
        execute(i);
      });

      list.append(item);
    });

    updateActive();
  }

  function updateActive(): void {
    const items = list.querySelectorAll<HTMLElement>('.command__item');
    items.forEach((item, i) => {
      const isActive = i === activeIndex;
      item.dataset.active = String(isActive);
      item.setAttribute('aria-selected', String(isActive));
      if (isActive) {
        item.scrollIntoView({ block: 'nearest' });
        input.setAttribute('aria-activedescendant', item.id);
      }
    });
  }

  function refresh(): void {
    commands = opts.getCommands();
    filtered = computeFiltered(input.value);
    activeIndex = Math.min(activeIndex, Math.max(0, filtered.length - 1));
    render();
  }

  /* ---------------- 执行 ---------------- */

  function execute(index: number): void {
    const c = filtered[index];
    if (!c) return;
    close();
    // 关掉面板再执行，避免命令自己又打开一个面板时状态打架
    window.setTimeout(() => c.run(), 0);
  }

  /* ---------------- 开关 ---------------- */

  function openPalette(): void {
    if (open) return;
    lastAnchor = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    open = true;
    root.dataset.open = 'true';
    root.setAttribute('aria-hidden', 'false');
    input.value = '';
    activeIndex = 0;
    refresh();
    opts.onToggleSound?.(true);
    // 等过渡起步后再聚焦，否则浏览器会滚一下页面
    window.setTimeout(() => input.focus(), 30);
  }

  function close(): void {
    if (!open) return;
    open = false;
    root.dataset.open = 'false';
    root.setAttribute('aria-hidden', 'true');
    opts.onToggleSound?.(false);
    lastAnchor?.focus();
    lastAnchor = null;
  }

  /* ---------------- 事件 ---------------- */

  input.addEventListener('input', () => {
    activeIndex = 0;
    filtered = computeFiltered(input.value);
    render();
  });

  input.addEventListener('keydown', (e) => {
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        if (filtered.length > 0) {
          activeIndex = (activeIndex + 1) % filtered.length;
          updateActive();
        }
        break;
      case 'ArrowUp':
        e.preventDefault();
        if (filtered.length > 0) {
          activeIndex = (activeIndex - 1 + filtered.length) % filtered.length;
          updateActive();
        }
        break;
      case 'Home':
        e.preventDefault();
        activeIndex = 0;
        updateActive();
        break;
      case 'End':
        e.preventDefault();
        activeIndex = Math.max(0, filtered.length - 1);
        updateActive();
        break;
      case 'Enter':
        e.preventDefault();
        execute(activeIndex);
        break;
      case 'Escape':
        e.preventDefault();
        close();
        break;
      default:
        break;
    }
  });

  root.addEventListener('mousedown', (e) => {
    // 点面板外面的暗色区域关闭；点面板内部不关
    if (e.target === root) close();
  });

  const onGlobalKeyDown = (e: KeyboardEvent): void => {
    const isCommandKey = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k';
    const isSlash = e.key === '/' && !open && !isTypingTarget(e.target);
    if (isCommandKey) {
      e.preventDefault();
      if (open) close();
      else openPalette();
      return;
    }
    if (isSlash) {
      e.preventDefault();
      openPalette();
    }
  };

  document.addEventListener('keydown', onGlobalKeyDown);

  return {
    root,
    open: openPalette,
    close,
    toggle: () => (open ? close() : openPalette()),
    isOpen: () => open,
    refresh,
    /** 仅用于开发期排查搜索排序 */
    debugScores: (query: string): string[] => {
      computeFiltered(query, true);
      return [...lastDebug];
    },
    destroy: () => {
      document.removeEventListener('keydown', onGlobalKeyDown);
      root.remove();
    },
  };
}

/** 焦点在输入框里时，/ 应该正常输入字符，而不是打开面板 */
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
}
