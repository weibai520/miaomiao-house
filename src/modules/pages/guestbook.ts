/* ===========================================================
   guestbook.ts —— 留言板
   ---------------------------------------------------------------
   界面按"将来有后端"来写：提交中状态、错误路径、长度校验、
   身份位置、删除权限占位，全都留好了。
   现在数据只存在本地，所以界面必须说清楚这一点——不装。
   =========================================================== */

import { isTouch } from '@/core/input';
import { el, clear } from '@/core/dom';
import { clearAuth, getAuth } from '@/core/auth';
import { mountLoginBox } from '@/ui/login-box';
import { LIMITS, backendIsLocal, store, type Message } from '@/core/message-store';

/** 远程模式下刚发出去的"待审核"留言，当前会话内先乐观展示 */
const sessionEcho: Message[] = [];
import { navById } from '@/app/nav';
import { clickTick } from '@/ui/audio-store';
import { toast } from '@/ui/toast';
import type { RouteContext } from '@/core/router';

function formatTime(at: number): string {
  const d = new Date(at);
  const now = Date.now();
  const diff = now - at;
  if (diff < 60_000) return '刚刚';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day} ${hh}:${mm}`;
}

export function createGuestbookModule() {
  return {
    render(ctx: RouteContext): void {
      const { root, onCleanup } = ctx;
      const nav = navById('guestbook');

      /* ---------------- 表单 ---------------- */
      const nameInput = el('input', {
        type: 'text',
        id: 'gb-name',
        maxlength: String(LIMITS.nameMax),
        placeholder: '怎么称呼你',
        autocomplete: 'nickname',
      });
      const textArea = el('textarea', {
        id: 'gb-text',
        maxlength: String(LIMITS.textMax),
        placeholder: '想说什么都行。',
      });
      const hint = el('span', { class: 'field__hint' });
      const counter = el('span', { class: 'field__hint' }, `0 / ${LIMITS.textMax}`);

      textArea.addEventListener('input', () => {
        counter.textContent = `${textArea.value.length} / ${LIMITS.textMax}`;
      });

      const submitButton = el('button', { type: 'button', class: 'btn btn--primary' }, '发出去');
      const listBox = el('div', { class: 'message-list' });
      const loginArea = el('div', { class: 'guestbook__login' });

      function validate(): string | null {
        const name = nameInput.value.trim();
        const text = textArea.value.trim();
        if (name.length === 0) return '留个名字吧，哪怕是随便一个。';
        if (text.length === 0) return '还没写内容。';
        if (text.length > LIMITS.textMax) return `太长了，最多 ${LIMITS.textMax} 个字。`;
        return null;
      }

      function paintList(messages: Message[]): void {
        clear(listBox);
        if (messages.length === 0) {
          listBox.append(
            el(
              'div',
              { class: 'empty' },
              '还没有留言。第一句总是最难写的，随便说点什么就行。',
            ),
          );
          return;
        }
        for (const m of messages) {
          const row = el('article', { class: 'message' });
          const head = el(
            'div',
            { class: 'message__head' },
            el('span', { class: 'message__name' }, m.name),
            m.fromHost ? el('span', { class: 'tag' }, '站长') : null,
            el('time', { class: 'message__time', datetime: new Date(m.at).toISOString() }, formatTime(m.at)),
          );
          const actions = el('div', { class: 'message__actions' });
          if (backendIsLocal()) {
            const removeButton = el(
              'button',
              { type: 'button', class: 'btn btn--ghost', title: '从这台机器上删掉' },
              '删掉',
            );
            removeButton.addEventListener('click', () => {
              clickTick();
              void store.remove(m.id).then(() => {
                toast('删掉了。');
                void refresh();
              });
            });
            actions.append(removeButton);
          }
          row.append(head, el('p', { class: 'message__text' }, m.text), actions);
          listBox.append(row);
        }
      }

      async function refresh(): Promise<void> {
        const serverMessages = await store.list();
        const echoIds = new Set(sessionEcho.map((m) => m.id));
        const serverOnly = serverMessages.filter((m) => !echoIds.has(m.id));
        const messages = [...sessionEcho, ...serverOnly].sort((a, b) => b.at - a.at);
        // 本地模式放一条站长欢迎语；远程模式交给服务端的空状态文案
        if (messages.length === 0 && backendIsLocal()) {
          paintList([
            {
              id: 'welcome',
              name: '站长',
              text: '留言板刚搭好，后端还没接。现在你写的东西只存在你自己的浏览器里，换台设备就看不到了。\n欢迎随便说点什么。',
              at: Date.now(),
              fromHost: true,
            },
          ]);
          return;
        }
        paintList(messages);
      }

      submitButton.addEventListener('click', () => {
        clickTick();
        const error = validate();
        if (error) {
          hint.textContent = error;
          hint.dataset.error = 'true';
          (nameInput.value.trim().length === 0 ? nameInput : textArea).focus();
          return;
        }
        hint.textContent = '';
        hint.dataset.error = 'false';
        submitButton.disabled = true;
        submitButton.textContent = '发送中…';

        void store
          .add({ name: nameInput.value, text: textArea.value })
          .then((added) => {
            textArea.value = '';
            counter.textContent = `0 / ${LIMITS.textMax}`;
            if (backendIsLocal()) {
              toast('记下了。不过只在你自己这台机器上。');
            } else {
              sessionEcho.unshift(added);
              toast('发出去了。审核通过后对所有人可见。');
            }
            return refresh();
          })
          .catch((err: unknown) => {
            console.error(err);
            hint.textContent = backendIsLocal()
              ? '没存下。可能是浏览器不允许本地存储（隐私模式常见）。'
              : '没发出去。可能是后端服务没启动，稍后再试。';
            hint.dataset.error = 'true';
          })
          .finally(() => {
            submitButton.disabled = false;
            submitButton.textContent = '发出去';
          });
      });

      // Ctrl/Cmd + Enter 直接提交，长文本时省事
      const onKey = (e: KeyboardEvent): void => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          submitButton.click();
        }
      };
      textArea.addEventListener('keydown', onKey);
      onCleanup(() => textArea.removeEventListener('keydown', onKey));

      function paintLogin(): void {
        clear(loginArea);
        if (backendIsLocal()) return;
        const user = getAuth();
        if (user) {
          loginArea.append(
            el('span', { class: 'field__hint' }, `已登录：${user.name}`),
            el('button', { type: 'button', class: 'btn btn--ghost' }, '退出'),
          );
          const logout = loginArea.querySelector('button') as HTMLButtonElement | null;
          logout?.addEventListener('click', () => {
            clickTick();
            clearAuth();
            paintLogin();
            toast('已退出。');
          });
        } else {
          const open = el('button', { type: 'button', class: 'btn' }, '登录 / 注册');
          open.addEventListener('click', () => {
            clickTick();
            mountLoginBox(() => paintLogin());
          });
          loginArea.append(
            el('span', { class: 'field__hint' }, '登录后可以评论文章，也可以收到我的回信。'),
            open,
          );
        }
      }

      /* ---------------- 组装 ---------------- */
      const notice = el(
        'div',
        { class: 'guestbook__notice' },
        backendIsLocal()
          ? '后端还没接。现在你写的内容只保存在你自己的浏览器里——换设备、换浏览器、清缓存都会看不到。' +
            '所以别在这里写重要的话。界面已经按"有后端"做好了，接上之后这些提示会去掉。'
          : '留言会保存到服务器。',
      );

      const form = el(
        'form',
        { class: 'guestbook__form' },
        notice,
        el(
          'div',
          { class: 'field' },
          el('label', { class: 'field__label', for: 'gb-name' }, '称呼'),
          nameInput,
        ),
        el(
          'div',
          { class: 'field' },
          el('label', { class: 'field__label', for: 'gb-text' }, '内容'),
          textArea,
          el('div', { class: 'page__count', style: 'display:flex;justify-content:space-between' }, counter, hint),
        ),
        el(
          'div',
          { class: 'quotes__actions' },
          submitButton,
          // 手机上没有 Ctrl+Enter，这条提示只在有键盘时显示
            isTouch() ? null : el('span', { class: 'field__hint' }, '提示：Ctrl / ⌘ + Enter 也能发。'),
        ),
      );
      form.addEventListener('submit', (e) => e.preventDefault());
      // 表单里的按钮显式设成 button 类型，避免触发原生提交导致页面刷新
      submitButton.type = 'button';

      const inner = el(
        'div',
        { class: 'room__inner page' },
        el(
          'header',
          { class: 'page__head' },
          el('h1', { class: 'page__title' }, nav?.label ?? '留言板'),
          el('p', { class: 'page__lede' }, nav?.lede ?? ''),
          el('span', { class: 'page__whisper' }, nav?.whisper ?? ''),
        ),
        el('div', { class: 'guestbook' }, form, loginArea, listBox),
      );

      root.append(inner);
      paintLogin();
      void refresh();
    },
  };
}
