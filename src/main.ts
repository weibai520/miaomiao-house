/* ===========================================================
   main.ts —— 启动
   ---------------------------------------------------------------
   装配顺序有讲究：
   1. 先应用主题（避免闪一下浅色再变深）
   2. 出门帘（第一次来的话）
   3. 建导航与页脚
   4. 建路由表（这一步会初始化音频引擎，但不会发声）
   5. 挂路由、装命令面板
   6. 等第一次真实手势，才解锁声音并推开那道门
   =========================================================== */

import './style/tokens.css';
import './style/base.css';
import './style/components.css';
import './style/components-b.css';
import './style/page.css';
import './style/home.css';
import './style/topbar.css';
import './style/loading.css';
import './style/door.css';
// 手帳装饰层：全部是伪元素，不改盒模型。
// 不想要这套风格时，删掉这一行即可，其余文件不受影响。
import './style/journal.css';
// 漫画视觉语言：网点 / 集中线 / 分格 / 气泡 / 编号磁贴。
// 全部由几何生成，不含任何图片。
import './style/manga.css';
// 滚动呈现层：浏览器原生的滚动驱动动画，不引任何库。
// 整层包在 @supports 和 prefers-reduced-motion 里，
// 不支持或要求减少动效的浏览器看到的是没有任何动画的普通页面。
import './style/scroll-reveal.css';
// 指路牌房间的样式，只服务那一个页面，可单独拿掉。
import './style/navlinks.css';
// 排版细化层：行高/字距/断行/中西文混排。
// 纯 CSS 度量，和配色、装饰都无关，可以单独留着也可以单独去掉。
// 必须放在最后：它要靠后置覆盖 base.css 里那套"所有标题都用同一个行高"的规则。
import './style/typography.css';

import { el } from '@/core/dom';
import { Router, type RoomDefinition } from '@/core/router';
import { applyTheme, getThemeChoice, loadBool, save } from '@/core/store';
import { allRooms, createRooms, setPaletteOpener } from '@/modules/rooms';
import { audioIfReady, clickTick, hoverTick, openTick, player, playerIfReady } from '@/ui/audio-store';
import { createCommandPalette, type Command } from '@/ui/command';
import { buildCommands } from '@/ui/menu';
import { createNavBar } from '@/ui/nav-ui';
import { navById } from '@/app/nav';
import { toast } from '@/ui/toast';
import { paletteRef, routerRef } from '@/app/router-ref';
import { playTrackById } from '@/modules/music';
import { createNightBackground } from '@/ui/night-bg';
import { createLoadingScreen, trackLoading } from '@/ui/loading-screen';

/* ---------------- 门帘 ---------------- */

function buildDoor(): HTMLElement {
  return el(
    'div',
    { class: 'door', 'aria-hidden': 'true' },
    el('div', { class: 'door__leaf' }),
    el('div', { class: 'door__leaf' }),
    el(
      'div',
      { class: 'door__words' },
      el(
        'div',
        { class: 'door__words-inner' },
        el('span', { class: 'door__mark' }, '未白'),
        el('h1', { class: 'door__title' }, '妙妙屋'),
        el('div', { class: 'door__hint' }, '点一下，门就开了'),
      ),
    ),
  );
}

/* ---------------- 启动 ---------------- */

async function boot(): Promise<void> {
  (window as unknown as { __mmwStage?: string }).__mmwStage = 'boot:start';
  applyTheme(getThemeChoice());

  const app = document.getElementById('app');
  if (!app) throw new Error('缺少 #app 挂载点');

  /* ---------------- 加载页 + 夜空背景 ---------------- */
  const loading = createLoadingScreen();
  document.body.append(loading.el);
  const stopTracking = trackLoading((v, stage) => {
    loading.setProgress(v);
    loading.setStage(stage);
  });

  const night = createNightBackground();
  document.body.prepend(night.el);
  // 背景上那层很淡的水印跟着当前板块走
  const roomNameOf = (id: string): string => navById(id as never)?.label ?? '';

  const seen = loadBool('door-seen', false);
  // 门帘推迟到加载页淡出之后再加，否则两层会叠在一起
  let doorEl: HTMLElement | null = null;

  /* 无障碍：第一个可聚焦元素是"跳到主要内容" */
  document.body.prepend(el('a', { class: 'skip-link', href: '#main' }, '跳到主要内容'));

  /* ---------------- 骨架 ---------------- */
  const shell = el('div', { class: 'app-shell' });
  const roomHost = el('main', { id: 'main', class: 'room-host' });
  // 页脚要包一层：它自己是个 flex 子项，
  // 直接放进滚动容器会让滚动内容被"压缩"（实测 room-host 从 0 被挤到 68px）。
  const footerHost = el('div', { class: 'sitefooter-host' });
  shell.append(roomHost, footerHost);
  app.append(shell);
  (window as unknown as { __mmwStage?: string }).__mmwStage = 'shell:done';

  /* ---------------- 命令面板 ---------------- */
  const playerRef = await player();

  const palette = createCommandPalette({
    getCommands: (): Command[] =>
      buildCommands({
        rooms: allRooms(),
        go: (id) => routerRef.current?.go(id),
        openPalette: () => palette.open(),
        playTrack: (trackId, navigate) => {
          void playTrackById(trackId, navigate);
        },
        isPlaying: () => playerRef.status.state === 'playing',
        pause: () => playerRef.pause(),
      }),
    onToggleSound: (open) => openTick(open),
  });
  document.body.append(palette.root);
  paletteRef.current = () => palette.open();
  setPaletteOpener(() => palette.open());

  /* ---------------- 路由表 ---------------- */
  let rooms: RoomDefinition[];
  try {
    (window as unknown as { __mmwStage?: string }).__mmwStage = 'rooms:await';
    rooms = await createRooms();
    (window as unknown as { __mmwStage?: string }).__mmwStage = `rooms:done(${rooms.length})`;
  } catch (err) {
    console.error('路由表装配失败：', err);
    roomHost.append(
      el(
        'div',
        { class: 'room' },
        el(
          'div',
          { class: 'room__inner' },
          el('h1', { class: 'page__title' }, '屋子没搭起来'),
          el('p', { class: 'page__lede' }, '控制台里有详情。通常是浏览器不支持 Web Audio。'),
        ),
      ),
    );
    return;
  }

  /* ---------------- 顶部导航 ---------------- */
  const nav = createNavBar({
    onSelect: (id) => routerRef.current?.go(id),
    onSearch: () => palette.open(),
  });
  shell.prepend(nav.root);

  /* ---------------- 页脚：放进滚动区里 ----------------
     踩过的坑：原来页脚在滚动区**外面**（app-shell 的 flex 子项），
     它固定占掉约 300px，把滚动区挤成 601px 高——
     结果首页那个 sticky 的 3D 走廊被夹在一个偏矮的容器里，
     顶边偏移 116px、滚动进度也算不准。
     放进滚动区之后：滚动区 = 整个视口高度，页脚跟着内容走，
     滚到底才出现——这也更符合"读完内容才看到页脚"的直觉。 */
  footerHost.append(nav.footer);
  roomHost.append(footerHost);

  /* ---------------- 路由 ---------------- */
  const router = new Router({
    routes: rooms,
    fallback: 'home',
    onChange: (room) => {
      nav.setActive(room.id);
      nav.setFooterRoom(navById(room.id));
      night.setSection(roomNameOf(room.id));
      document.title = room.id === 'home' ? '未白の妙妙屋' : `${room.name} · 未白の妙妙屋`;
      const main = document.getElementById('main');
      if (main && document.activeElement === document.body) {
        main.setAttribute('tabindex', '-1');
        main.focus({ preventScroll: true });
      }
    },
  });
  routerRef.current = router;
  router.start(roomHost);

  /* ---------------- 启动完成：收掉加载页 ---------------- */
  stopTracking();
  loading.setStage('好了');
  await loading.finish();

  /* 第一次来：加载页之后演一次推门。之后的访问直接进。 */
  if (!seen) {
    doorEl = buildDoor();
    document.body.append(doorEl);
  }

  /* ---------------- 声音解锁：等第一次真实手势 ---------------- */
  let unlocked = false;

  const openDoor = (): void => {
    document.documentElement.classList.add('mmw-seen');
    save('door-seen', true);
    doorEl?.remove();
    doorEl = null;
  };

  /**
   * 第一次真实手势：只做两件事
   *   1. 唤醒音频上下文（浏览器要求必须由手势触发，否则后面点了播放也没声）
   *   2. 推开首次的门帘
   *
   * 注意：**这里不出任何声音**。
   * 之前这里会响一声"推门吱呀"或点击音，但用户点一下页面往往只是想
   * 滚动或点链接，平白出声是打扰。声音应该只在用户明确要求时出现——
   * 也就是音乐厅里的那个播放按钮。
   */
  const unlock = (): void => {
    if (unlocked) return;
    unlocked = true;
    try {
      const engine = audioIfReady();
      if (!engine) {
        openDoor();
        return;
      }
      if (doorEl) {
        // 只推门，不配音效
        window.setTimeout(openDoor, 620);
      }
    } catch (err) {
      console.error('音频初始化失败：', err);
      openDoor();
    }
  };

  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
  if (seen) document.documentElement.classList.add('mmw-seen');

  /* ---------------- 调试入口 ---------------- */
  (window as unknown as { __mmw?: unknown }).__mmw = {
    get engine() {
      return audioIfReady();
    },
    get player() {
      return playerIfReady();
    },
    get router() {
      return routerRef.current;
    },
    get palette() {
      return palette;
    },
    get rooms() {
      return rooms;
    },
    stage: (): string | undefined => (window as unknown as { __mmwStage?: string }).__mmwStage,
  };

  /* ---------------- 界面音效已关闭 ----------------
     原来这里挂了两个全局监听：
       · pointerover 扫过任何按钮/链接 → 一声轻响
       · click 点任何按钮/链接 → 一声"哒"
     听起来是"细节感"，但实际体验是**每次操作都被回应一次**，
     鼠标划过一排导航就是一串噪音。屋主明确说不要，所以关掉。

     代码没有删：playUiTick 和 hoverTick/clickTick 还在 ui/audio-store.ts 里，
     音乐厅内部的按钮（播放、换曲、录音）仍然会用 clickTick 给自己一点反馈。
     如果以后想恢复全局音效，把下面这两段监听加回来即可：
       见 git 历史里的 main.ts「全局交互音效」那一节。 */
  const UI_SOUNDS_ENABLED = false;
  if (UI_SOUNDS_ENABLED) {
    const HOVER_SELECTOR = 'button, a, [role="menuitem"], input[type="range"]';
    document.addEventListener(
      'pointerover',
      (e) => {
        const target = e.target;
        if (!(target instanceof Element)) return;
        if (!target.closest(HOVER_SELECTOR)) return;
        hoverTick();
      },
      { passive: true },
    );

    document.addEventListener('click', (e) => {
      const target = e.target;
      if (!(target instanceof Element)) return;
      if (target.closest('button, a')) clickTick();
    });
  }

  /* ---------------- 页面不可见时暂停 ----------------
     setInterval 在后台标签页会被节流到 1 秒一次，排程必然断音。
     与其断续地响，不如老实暂停，回来再继续。 */
  let pausedByVisibility = false;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (playerRef.status.state === 'playing') {
        playerRef.pause();
        pausedByVisibility = true;
      }
    } else if (pausedByVisibility) {
      pausedByVisibility = false;
      void playerRef.play();
    }
  });

  /* ---------------- 系统主题变化时跟着变 ---------------- */
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    applyTheme(getThemeChoice());
  });

  /* ---------------- 首次提示 ---------------- */
  window.setTimeout(() => {
    if (!loadBool('tips-shown', false)) {
      toast('按 Ctrl / ⌘ + K 可以搜到文章、项目、照片、动态和导航。', { duration: 5200 });
      save('tips-shown', true);
    }
  }, 2800);
}

boot().catch((err: unknown) => {
  console.error('启动失败：', err);
  const app = document.getElementById('app');
  if (app) {
    app.textContent = `妙妙屋没能启动：${err instanceof Error ? err.message : String(err)}`;
  }
});
