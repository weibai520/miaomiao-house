/* 二次元风格的登录 / 注册浮层：暖纸 + 墨 + 朱红 + 一点太阳黄 */
import { el } from '@/core/dom';
import { clickTick } from '@/ui/audio-store';
import { toast } from '@/ui/toast';
import { apiLogin, apiRegister, clearAuth, getAuth, saveAuth, type AuthUser } from '@/core/auth';

type Mode = 'login' | 'register';

export function mountLoginBox(onChange?: (user: AuthUser | null) => void): HTMLElement {
  const overlay = el('div', { class: 'login-overlay', role: 'dialog', 'aria-modal': 'true' });

  const card = el('div', { class: 'login-card' });
  const title = el('h2', { class: 'login-card__title' }, '推门进来');
  const whisper = el('p', { class: 'login-card__whisper' }, '登录或注册，都是同一扇门。');

  const tabs = el('div', { class: 'login-tabs', role: 'tablist' });
  const loginTab = el('button', { type: 'button', class: 'login-tab', 'aria-selected': 'true' }, '登录');
  const regTab = el('button', { type: 'button', class: 'login-tab', 'aria-selected': 'false' }, '注册');
  tabs.append(loginTab, regTab);

  const nameField = el('input', { type: 'text', class: 'login-field', placeholder: '用户名', maxlength: '50' });
  const emailField = el('input', { type: 'email', class: 'login-field', placeholder: '邮箱（注册需要）', maxlength: '100' });
  const passField = el('input', { type: 'password', class: 'login-field', placeholder: '密码（至少 8 位）', maxlength: '64' });
  const hint = el('p', { class: 'login-hint' });
  const submit = el('button', { type: 'button', class: 'login-submit' }, '进门');

  const fields = el('div', { class: 'login-fields' }, nameField, emailField, passField, hint, submit);
  card.append(title, whisper, tabs, fields);

  const close = el('button', { type: 'button', class: 'login-close', 'aria-label': '关门' }, '');
  card.append(close);
  overlay.append(card);

  let mode: Mode = 'login';

  function setMode(next: Mode): void {
    mode = next;
    const isLogin = mode === 'login';
    loginTab.setAttribute('aria-selected', String(isLogin));
    regTab.setAttribute('aria-selected', String(!isLogin));
    emailField.hidden = isLogin;
    title.textContent = isLogin ? '推门进来' : '留个名字';
    whisper.textContent = isLogin ? '欢迎回来。' : '注册后可以评论，也可以收到我的回信。';
    submit.textContent = isLogin ? '进门' : '按下手印';
    hint.textContent = '';
  }

  loginTab.addEventListener('click', () => { clickTick(); setMode('login'); });
  regTab.addEventListener('click', () => { clickTick(); setMode('register'); });

  function closeBox(): void {
    clickTick();
    overlay.remove();
  }

  close.addEventListener('click', closeBox);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeBox();
  });

  submit.addEventListener('click', () => {
    clickTick();
    const name = nameField.value.trim();
    const email = emailField.value.trim();
    const password = passField.value;
    hint.textContent = '';
    if (name.length === 0 || password.length === 0) {
      hint.textContent = '用户名和密码不能空。';
      return;
    }
    if (mode === 'register' && email.length === 0) {
      hint.textContent = '注册要填邮箱，验证邮件会寄过去。';
      return;
    }
    submit.disabled = true;
    submit.textContent = mode === 'login' ? '推门中' : '落印中';

    const done = (user: AuthUser | null): void => {
      submit.disabled = false;
      submit.textContent = mode === 'login' ? '进门' : '按下手印';
      if (user) {
        closeBox();
        onChange?.(user);
      }
    };

    if (mode === 'login') {
      void apiLogin(name, password)
        .then((user) => {
          saveAuth(user);
          toast(`欢迎回来，${user.name}。`);
          done(user);
        })
        .catch((err: unknown) => {
          submit.disabled = false;
          submit.textContent = '进门';
          hint.textContent = err instanceof Error ? err.message : '登录失败';
        });
    } else {
      void apiRegister(name, email, password)
        .then(() => {
          toast('注册成功。验证邮件已发出（开发模式看后端控制台），验证后即可登录。');
          setMode('login');
        })
        .catch((err: unknown) => {
          submit.disabled = false;
          submit.textContent = '按下手印';
          hint.textContent = err instanceof Error ? err.message : '注册失败';
        });
    }
  });

  // 打开时若有登录态，直接显示状态
  if (getAuth()) {
    title.textContent = '已经在屋里了';
    whisper.textContent = `已登录：${getAuth()?.name ?? ''}`;
    fields.hidden = true;
    const logout = el('button', { type: 'button', class: 'login-submit' }, '退出登录');
    logout.addEventListener('click', () => {
      clickTick();
      clearAuth();
      closeBox();
      onChange?.(null);
    });
    fields.replaceWith(logout);
  }

  document.body.append(overlay);
  return overlay;
}