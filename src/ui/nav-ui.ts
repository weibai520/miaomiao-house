/* ===========================================================
   nav-ui.ts —— 顶部导航与页脚
   ---------------------------------------------------------------
   印章环形菜单改成顶部导航，是被需求修正的结果：
   环形菜单适合"8 个并列的房间"，但一个正常网站有层级的导航
   ——主体板块要一眼看到，小屋要能进但不抢位置。

   顶部导航：主体板块平铺；小屋收成一个入口，里面再展开。
   =========================================================== */

import { asset } from '@/core/asset';
import { el } from '@/core/dom';
import { mainNav, houseNav, NAV, type NavEntry } from '@/app/nav';
import type { RouteId } from '@/core/router';
import { getThemeChoice, cycleTheme } from '@/core/store';
import { clickTick, hoverTick, isMuted, onMuteChange, toggleMute } from '@/ui/audio-store';
import { createMiniPlayer } from '@/ui/mini-player';
import { toast } from '@/ui/toast';
import { getAuth } from '@/core/auth';
import { mountLoginBox } from '@/ui/login-box';
import { mountModerationBox } from '@/ui/moderation-box';

export interface NavBarOptions {
  onSelect: (id: RouteId) => void;
  /** 打开命令面板 */
  onSearch: () => void;
}

export interface NavBar {
  root: HTMLElement;
  setActive: (id: RouteId) => void;
  /** 门牌/页脚上那一行状态 */
  footer: HTMLElement;
  setFooterRoom: (entry: NavEntry | undefined) => void;
  destroy: () => void;
}

const THEME_LABEL: Record<string, string> = {
  auto: '跟随系统',
  light: '亮',
  dark: '暗',
};

export function createNavBar(opts: NavBarOptions): NavBar {
  /* ---------------- 品牌 ---------------- */
  const brandAvatar = el('img', {
    class: 'topbar__avatar',
    src: asset('/avatar/weibai-192.png'),
    alt: '未白的头像',
    draggable: 'false',
  });
  const brand = el(
    'button',
    { type: 'button', class: 'topbar__brand', 'aria-label': '回到首页' },
    brandAvatar,
    el(
      'span',
      { class: 'topbar__brand-text' },
      el('span', { class: 'topbar__name' }, '未白の妙妙屋'),
      el('span', { class: 'topbar__mark' }, '未'),
    ),
  );
  brand.addEventListener('click', () => {
    clickTick();
    opts.onSelect('home');
  });

  /* ---------------- 主体导航 ---------------- */
  const mainList = el('ul', { class: 'topbar__list' });  const mainLinks = new Map<RouteId, HTMLAnchorElement>();

  for (const entry of mainNav) {
    const a = el('a', {
      href: `#/${entry.id}`,
      class: 'topbar__link',
      'data-route': entry.id,
    }, entry.label);
    a.addEventListener('mouseenter', () => hoverTick());
    a.addEventListener('click', () => clickTick());
    mainLinks.set(entry.id, a);
    mainList.append(el('li', null, a));
  }

  /* ---------------- 主题切换挂载点 ----------------
     这里只放一个空容器，菜单 DOM 由 public/theme-switch.js 生成。

     为什么不在 TS 里直接建菜单：
     主题列表、偏好读写、重定向规则都在 public/theme-pref.js 里，
     而那份脚本必须**在首帧之前**同步执行（否则会先闪一帧错误主题）。
     它不能依赖这个模块（模块是异步的），所以挂载方向反过来 ——
     它去 DOM 里找挂载点，而不是这里去调它。

     两个主题共用同一套切换实现，外观靠 CSS 变量分叉，不维护两份。 */
  mainList.append(el('li', { class: 'topbar__theme-slot' }, el('div', { 'data-theme-switch': '' })));

  /* ---------------- 小屋：收成一个入口，展开再选 ---------------- */
  const houseButton = el('button', {
    type: 'button',
    class: 'topbar__link topbar__house',
    'aria-expanded': 'false',
    'aria-haspopup': 'true',
  }, '小屋');
  const houseMenu = el('div', { class: 'topbar__dropdown', 'data-open': 'false' });
  const houseLinks = new Map<RouteId, HTMLAnchorElement>();
  for (const entry of houseNav) {
    const a = el('a', { href: `#/${entry.id}`, class: 'topbar__dropdown-item' });
    a.append(
      el('span', { class: 'topbar__dropdown-glyph', 'aria-hidden': 'true' }, entry.glyph),
      el(
        'span',
        { class: 'topbar__dropdown-text' },
        el('span', { class: 'topbar__dropdown-name' }, entry.label),
        el('span', { class: 'topbar__dropdown-desc' }, entry.desc),
      ),
    );
    a.addEventListener('click', () => {
      clickTick();
      setHouseOpen(false);
    });
    houseLinks.set(entry.id, a);
    houseMenu.append(a);
  }
  const houseWrap = el('div', { class: 'topbar__house-wrap' }, houseButton, houseMenu);

  let houseOpen = false;
  function setHouseOpen(next: boolean): void {
    if (houseOpen === next) return;
    houseOpen = next;
    houseMenu.dataset.open = String(next);
    houseButton.setAttribute('aria-expanded', String(next));
    if (next) houseMenu.querySelector<HTMLAnchorElement>('a')?.focus();
  }

  houseButton.addEventListener('click', () => {
    clickTick();
    setHouseOpen(!houseOpen);
  });

  /* ---------------- 右侧动作 ---------------- */
  /* 全站登录入口：不用先点进留言板，在任意页面都能登录 / 注册 / 退出 */
  const moderationButton = el(
    'button',
    { type: 'button', class: 'topbar__action', 'aria-label': '内容审核' },
    el('span', { 'aria-hidden': 'true' }, '审'),
    el('span', { class: 'topbar__action-label' }, '审核'),
  );
  moderationButton.hidden = true;
  moderationButton.addEventListener('click', () => {
    clickTick();
    mountModerationBox();
  });

  const loginLabel = el('span', { class: 'topbar__action-label' });
  const loginButton = el(
    'button',
    { type: 'button', class: 'topbar__action', 'aria-label': '登录或注册' },
    el('span', { 'aria-hidden': 'true' }, '登'),
    loginLabel,
  );
  const paintLogin = (): void => {
    const user = getAuth();
    loginLabel.textContent = user ? user.name : '登录';
    loginButton.title = user ? `已登录：${user.name}（点击可退出）` : '登录 / 注册';
    moderationButton.hidden = !(user && user.role === 1);
  };
  paintLogin();
  loginButton.addEventListener('click', () => {
    clickTick();
    mountLoginBox(() => paintLogin());
  });
  const onAuthChange = (): void => paintLogin();
  window.addEventListener('mmw-auth-change', onAuthChange);

  const searchButton = el(
    'button',
    { type: 'button', class: 'topbar__action', 'aria-label': '搜索（Ctrl 或 ⌘ + K）' },
    el('span', { 'aria-hidden': 'true' }, '找'),
    el('kbd', null, '⌘K'),
  );
  searchButton.addEventListener('click', () => {
    clickTick();
    opts.onSearch();
  });

  const themeButton = el(
    'button',
    { type: 'button', class: 'topbar__action', 'aria-label': '切换主题' },
    el('span', { 'aria-hidden': 'true' }, '光'),
    el('span', { class: 'topbar__action-label' }, THEME_LABEL[getThemeChoice()] ?? '跟随系统'),
  );
  themeButton.addEventListener('click', () => {
    clickTick();
    const next = cycleTheme();
    const label = themeButton.querySelector('.topbar__action-label');
    if (label) label.textContent = THEME_LABEL[next] ?? next;
    toast(`配色：${THEME_LABEL[next] ?? next}`);
  });

  /* ---------------- 静音开关 ----------------
     站里有声音（界面音效 + 音乐厅），就必须有一个一眼能找到的静音按钮。
     静音状态写进本地存储，下次进来不会自己响。 */
  const muteIcon = el('span', { 'aria-hidden': 'true' });
  const muteLabel = el('span', { class: 'topbar__action-label' });
  const muteButton = el(
    'button',
    { type: 'button', class: 'topbar__action', 'aria-label': '静音或取消静音' },
    muteIcon,
    muteLabel,
  );

  const paintMute = (muted: boolean): void => {
    muteIcon.textContent = muted ? '静' : '音';
    muteLabel.textContent = muted ? '已静音' : '有声';
    muteButton.setAttribute('aria-pressed', String(muted));
    muteButton.title = muted ? '当前静音，点一下恢复声音' : '点一下静音';
  };
  paintMute(isMuted());

  muteButton.addEventListener('click', () => {
    const next = toggleMute();
    paintMute(next);
    // 取消静音时给一声轻响，让用户确认声音真的回来了
    if (!next) clickTick();
    toast(next ? '静音了。' : '声音回来了。');
  });
  // 音乐厅等别处改了静音状态，顶栏按钮也要跟着变
  onMuteChange(paintMute);

  /* ---------------- 窄屏菜单 ---------------- */
  const menuButton = el(
    'button',
    { type: 'button', class: 'topbar__burger', 'aria-label': '展开导航', 'aria-expanded': 'false' },
    el('span', null, '菜单'),
  );
  let mobileOpen = false;
  function setMobileOpen(next: boolean): void {
    if (mobileOpen === next) return;
    mobileOpen = next;
    root.dataset.mobile = String(next);
    menuButton.setAttribute('aria-expanded', String(next));
  }
  menuButton.addEventListener('click', () => {
    clickTick();
    setMobileOpen(!mobileOpen);
  });

  /* ---------------- 常驻播放条 ----------------
     声音本来就是常驻的（切房间不会停），但以前只有进音乐厅才停得掉。
     这个控件让它走到哪一页都看得见、都能按停。
     没在放东西时它自己收起来，不占顶栏地方。 */
  const miniPlayer = createMiniPlayer();

  const root = el(
    'header',
    { class: 'topbar', 'data-mobile': 'false' },
    el(
      'div',
      { class: 'topbar__inner' },
      brand,
      el('nav', { class: 'topbar__nav', 'aria-label': '主导航' }, mainList, houseWrap),
      el(
        'div',
        { class: 'topbar__actions' },
        miniPlayer.el,
        moderationButton,
        loginButton,
        searchButton,
        muteButton,
        themeButton,
        menuButton,
      ),
    ),
  );

  /* 窄屏菜单里放一份完整链接（横向那排在小屏要隐藏） */
  const mobileList = el('nav', { class: 'topbar__mobile-nav', 'aria-label': '全部板块' });
  for (const entry of NAV) {
    const a = el('a', { href: `#/${entry.id}`, class: 'topbar__mobile-link' });
    a.append(
      el('span', { class: 'topbar__dropdown-glyph', 'aria-hidden': 'true' }, entry.glyph),
      el(
        'span',
        { class: 'topbar__dropdown-text' },
        el('span', { class: 'topbar__dropdown-name' }, entry.label),
        el('span', { class: 'topbar__dropdown-desc' }, entry.desc),
      ),
    );
    a.addEventListener('click', () => {
      clickTick();
      setMobileOpen(false);
    });
    mobileList.append(a);
  }
  root.append(mobileList);

  /* ---------------- 点击外部关闭 ---------------- */
  const onDocClick = (e: MouseEvent): void => {
    const target = e.target;
    if (!(target instanceof Node)) return;
    if (houseOpen && !houseWrap.contains(target)) setHouseOpen(false);
    if (mobileOpen && !root.contains(target)) setMobileOpen(false);
  };
  const onKey = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape') return;
    if (houseOpen) {
      setHouseOpen(false);
      houseButton.focus();
    } else if (mobileOpen) {
      setMobileOpen(false);
      menuButton.focus();
    }
  };
  document.addEventListener('click', onDocClick);
  document.addEventListener('keydown', onKey);

  /* ---------------- 页脚 ---------------- */
  const footerRoom = el('span', { class: 'sitefooter__room' });
  const footerWhisper = el('span', { class: 'sitefooter__whisper' });
  const footer = el(
    'footer',
    { class: 'sitefooter' },
    el(
      'div',
      { class: 'sitefooter__inner' },
      el(
        'div',
        { class: 'sitefooter__map' },
        ...NAV.map((entry) =>
          el(
            'a',
            { href: `#/${entry.id}`, class: 'sitefooter__link' },
            entry.label,
          ),
        ),
      ),
      el(
        'div',
        { class: 'sitefooter__row' },
        footerRoom,
        footerWhisper,
        el('span', { class: 'sitefooter__note' }, '纯静态站点 · 没有后端 · 没有音频文件'),
      ),
      /* 背景鲸鱼娘的署名。不是客套，是许可证的硬性要求：
         角色原型「溟月」by 上善无形，以 CC BY-NC-SA 4.0 开放二创；
         女仆装版 by ZipZipPipe，遵守同一协议。
         删掉这一行就等于违反授权，所以别删。 */
      el(
        'p',
        { class: 'sitefooter__credit' },
        '背景：女仆装鲸鱼娘 by ZipZipPipe ｜ 原型「溟月」by 上善无形 ｜ ',
        el(
          'a',
          {
            href: 'https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh',
            target: '_blank',
            rel: 'noopener noreferrer license',
            class: 'sitefooter__credit-link',
          },
          'CC BY-NC-SA 4.0',
        ),
      ),
    ),
  );

  const destroy = (): void => {
    window.removeEventListener('mmw-auth-change', onAuthChange);
    document.removeEventListener('click', onDocClick);
    document.removeEventListener('keydown', onKey);
    miniPlayer.destroy();
  };

  return {
    root,
    footer,
    setActive: (id) => {
      for (const [route, a] of mainLinks) {
        if (route === id) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      }
      for (const [route, a] of houseLinks) {
        if (route === id) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      }
      const isHouse = houseNav.some((h) => h.id === id);
      houseButton.setAttribute('aria-current', isHouse ? 'true' : 'false');
    },
    setFooterRoom: (entry) => {
      footerRoom.textContent = entry ? entry.label : '';
      footerWhisper.textContent = entry?.whisper ?? '';
    },
    destroy,
  };
}
