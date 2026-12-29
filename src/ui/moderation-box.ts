/* 屋主审核浮层：查看待审核留言/评论，并一键通过或拒绝 */
import { el, clear } from '@/core/dom';
import { clickTick } from '@/ui/audio-store';
import { toast } from '@/ui/toast';
import { fetchPendingMessages, fetchPendingComments, auditMessage, auditComment } from '@/core/moderation-api';

interface ModItem { id: number; name: string; description: string; createTime: number; }

export function mountModerationBox(): HTMLElement {
  const overlay = el('div', { class: 'login-overlay', role: 'dialog', 'aria-modal': 'true' });
  const card = el('div', { class: 'login-card moderation-card' });
  const close = el('button', { type: 'button', class: 'login-close', 'aria-label': '关门' }, '×');
  const msgBox = el('div', { class: 'moderation-section' });
  const cmtBox = el('div', { class: 'moderation-section' });

  card.append(
    el('h2', { class: 'login-card__title' }, '内容审核'),
    el('p', { class: 'login-card__whisper' }, '待审核的留言与评论，通过后所有访客可见。'),
    el('h3', { class: 'moderation-heading' }, '待审核留言'),
    msgBox,
    el('h3', { class: 'moderation-heading' }, '待审核评论'),
    cmtBox,
    close,
  );
  overlay.append(card);
  document.body.append(overlay);

  close.addEventListener('click', () => { clickTick(); overlay.remove(); });
  overlay.addEventListener('click', (e) => { if (e.target === overlay) { clickTick(); overlay.remove(); } });

  function renderItems(box: HTMLElement, items: ModItem[], kind: 'message' | 'comment'): void {
    clear(box);
    if (items.length === 0) {
      box.append(el('p', { class: 'moderation-empty' }, kind === 'message' ? '没有待审核留言。' : '没有待审核评论。'));
      return;
    }
    for (const it of items) {
      const row = el('div', { class: 'moderation-item' });
      const info = el(
        'div',
        { class: 'moderation-info' },
        el('span', { class: 'moderation-name' }, it.name),
        el('span', { class: 'moderation-desc' }, it.description),
      );
      const actions = el('div', { class: 'moderation-actions' });
      const ok = el('button', { type: 'button', class: 'btn btn--primary' }, '通过');
      const no = el('button', { type: 'button', class: 'btn btn--ghost' }, '拒绝');
      const act = (status: number): void => {
        clickTick();
        const p = kind === 'message' ? auditMessage(it.id, status) : auditComment(it.id, status);
        void p.then(() => {
          toast(status === 1 ? '已通过。' : '已拒绝。');
          row.remove();
        }).catch((err: unknown) => {
          toast(err instanceof Error ? err.message : '操作失败');
        });
      };
      ok.addEventListener('click', () => act(1));
      no.addEventListener('click', () => act(2));
      actions.append(ok, no);
      row.append(info, actions);
      box.append(row);
    }
  }

  async function load(): Promise<void> {
    try {
      const [messages, comments] = await Promise.all([fetchPendingMessages(), fetchPendingComments()]);
      renderItems(msgBox, messages, 'message');
      renderItems(cmtBox, comments, 'comment');
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : '加载待审核内容失败');
    }
  }

  void load();
  return overlay;
}