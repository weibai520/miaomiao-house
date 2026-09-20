/* ===========================================================
   toast.ts —— 轻提示
   用来回答"我刚才那一下生效了吗"，不打断操作。
   =========================================================== */

import { el } from '@/core/dom';

let container: HTMLElement | null = null;

function ensureContainer(): HTMLElement {
  if (!container) {
    container = el('div', {
      class: 'toasts',
      role: 'status',
      'aria-live': 'polite',
      'aria-atomic': 'false',
    });
    document.body.append(container);
  }
  return container;
}

export interface ToastOptions {
  /** 毫秒；0 表示不自动消失 */
  duration?: number;
}

export function toast(message: string, opts: ToastOptions = {}): void {
  const duration = opts.duration ?? 2200;
  const host = ensureContainer();
  const node = el('div', { class: 'toast' }, message);
  host.append(node);

  const dismiss = (): void => {
    if (!node.isConnected) return;
    node.classList.add('toast--leaving');
    window.setTimeout(() => node.remove(), 240);
  };

  if (duration > 0) window.setTimeout(dismiss, duration);
}
