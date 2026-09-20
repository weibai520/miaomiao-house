/* ===========================================================
   router.ts —— hash 路由
   为什么用 hash：纯静态托管也能用（不需要服务端 rewrite），
   而且每个房间可以分享链接，例如 #/music。
   =========================================================== */

export type RouteId =
  /* 主体：一个正常个人站该有的板块 */
  | 'home'
  | 'posts'
  | 'projects'
  | 'photos'
  | 'moments'
  | 'quotes'
  | 'guestbook'
  | 'links'
  | 'about'
  /* 小屋：可互动的房间，以后慢慢长 */
  | 'house'
  | 'house-music'
  | 'house-toys'
  | 'house-games'
  | 'house-nav'
  | 'house-toolbox'
  | 'house-room';

export interface RouteContext {
  /** 房间根容器，view 渲染的宿主 */
  root: HTMLElement;
  /** 切走时调用；清理定时器、事件、canvas 循环 */
  onCleanup: (fn: () => void) => void;
  /** 本次进入带的参数，如 #/music?sleep */
  params: URLSearchParams;
}

export interface RoomDefinition {
  id: RouteId;
  /** 印章菜单里的单字，越短越好 */
  glyph: string;
  name: string;
  desc: string;
  /** 门牌上的一句短话 */
  whisper: string;
  /** 渲染房间内容到 root */
  view: (ctx: RouteContext) => void;
}

/** 路由表里允许出现带子路径的 id（例如 #/posts/slug），解析时只取首段 */

export interface RouterOptions {
  routes: readonly RoomDefinition[];
  fallback: RouteId;
  /** 每次切换完成后的回调（用于更新门牌、菜单高亮） */
  onChange?: (room: RoomDefinition) => void;
  /** 切换过渡时长，需与 CSS 中 --t-base 保持一致 */
  leaveDuration?: number;
}

interface Parsed {
  id: string;
  params: URLSearchParams;
}

/**
 * 把 hash 的首段解析成路由 id。
 *
 * 关键点：房间自己可以带子路径（例如 #/posts/某篇文章），
 * 所以命中路由表之前不能直接拿整串去查——查不到就会 fallback 到首页，
 * 表现是"点进文章又被弹回首页"。这里逐段回退，直到命中为止。
 */
function resolveRoute(id: string, byId: Map<string, RoomDefinition>): RoomDefinition | undefined {
  if (id === '') return undefined;
  let candidate = id;
  for (;;) {
    const hit = byId.get(candidate);
    if (hit) return hit;
    const slash = candidate.lastIndexOf('/');
    if (slash <= 0) return undefined;
    candidate = candidate.slice(0, slash);
  }
}

function parseHash(hash: string): Parsed {
  const raw = hash.replace(/^#\/?/, '');
  const qIndex = raw.indexOf('?');
  const id = (qIndex === -1 ? raw : raw.slice(0, qIndex)).replace(/\/+$/, '');
  const query = qIndex === -1 ? '' : raw.slice(qIndex + 1);
  return { id, params: new URLSearchParams(query) };
}

interface Mounted {
  room: RoomDefinition;
  el: HTMLElement;
  cleanups: Array<() => void>;
  /** 已经渲染过内容了（延迟渲染：没进过的房间不提前渲染） */
  rendered: boolean;
}

export class Router {
  private readonly opts: RouterOptions;
  private readonly byId = new Map<string, RoomDefinition>();
  private readonly mounted = new Map<RouteId, Mounted>();
  private current: RoomDefinition | null = null;
  private host: HTMLElement | null = null;
  private busy = false;

  constructor(opts: RouterOptions) {
    this.opts = opts;
    for (const r of opts.routes) this.byId.set(r.id, r);
  }

  /** 当前房间 */
  get currentRoom(): RoomDefinition | null {
    return this.current;
  }

  /** 挂载到宿主容器并开始监听 */
  start(host: HTMLElement): void {
    this.host = host;
    window.addEventListener('hashchange', this.handleHashChange);
    this.render(parseHash(window.location.hash));
  }

  /** 编程式跳转 */
  go(id: RouteId): void {
    const target = `#/${id}`;
    if (window.location.hash === target) {
      // 同一个房间：重放一次，给用户"确实切换了"的反馈
      this.render(parseHash(target));
      return;
    }
    window.location.hash = target;
  }

  private readonly handleHashChange = (): void => {
    this.render(parseHash(window.location.hash));
  };

  private render(parsed: Parsed): void {
    if (!this.host) return;
    // 开发期轨迹：排查"谁把房间换掉了"用。生产环境也没成本，只是往数组里塞字符串。
    const w = window as unknown as { __routerTrace?: string[] };
    (w.__routerTrace ??= []).push(
      `${performance.now().toFixed(0)}ms render id=${parsed.id} busy=${this.busy} cur=${this.current?.id ?? '无'}`,
    );
    if (w.__routerTrace.length > 60) w.__routerTrace.shift();

    if (this.busy) {
      // 过渡还没做完又来一次跳转：等它结束再处理最终状态
      window.setTimeout(
        () => this.render(parseHash(window.location.hash)),
        this.opts.leaveDuration ?? 220,
      );
      return;
    }

    const next = resolveRoute(parsed.id, this.byId) ?? this.byId.get(this.opts.fallback);
    if (!next) throw new Error('路由表为空，至少需要一个 fallback 房间');

    const same = this.current?.id === next.id;
    this.current = next;
    void parsed;

    if (same) {
      // 同房间重复进入：回顶部并轻微重放一次，给"确实响应了"的反馈，不重建
      const m = this.mounted.get(next.id);
      if (m) {
        m.el.scrollTo({ top: 0, behavior: 'smooth' });
        this.animateIn(m.el);
      }
      return;
    }
    this.swap(next);
  }

  /** 房间节点的挂载与显示切换 */
  private swap(room: RoomDefinition): void {
    const host = this.host;
    if (!host) return;

    // 懒挂载：没进过的房间不提前渲染
    const target = this.mounted.get(room.id) ?? this.ensure(room);
    const leaving = this.visibleEntry();
    const reduced = this.prefersReducedMotion();
    const firstRender = !target.rendered;

    if (!leaving || reduced || leaving === target) {
      this.hideAll();
      this.show(target, !firstRender);
      if (firstRender) this.renderInto(target);
      this.opts.onChange?.(room);
      return;
    }

    this.busy = true;
    this.animateOut(leaving.el, () => {
      this.busy = false;
      this.hideAll();
      this.show(target, true);
      if (firstRender) this.renderInto(target);
      this.opts.onChange?.(room);
    });
  }

  /** 当前可见的那个已挂载房间 */
  private visibleEntry(): Mounted | null {
    for (const m of this.mounted.values()) {
      if (!m.el.hidden) return m;
    }
    return null;
  }

  private hideAll(): void {
    for (const m of this.mounted.values()) {
      m.el.hidden = true;
      m.el.classList.remove('room--leaving');
    }
  }

  private show(entry: Mounted, animate: boolean): void {
    entry.el.hidden = false;
    if (!entry.rendered) entry.rendered = true;
    // 用 Web Animations API 播入场，而不是 CSS 类：
    // CSS 动画的 fill 会盖住 [hidden] 的 display，导致"隐藏的房间还显示着"。
    if (animate && !this.prefersReducedMotion()) this.animateIn(entry.el);
  }

  private animateIn(el: HTMLElement): void {
    try {
      el.animate(
        [
          { opacity: 0, transform: 'translateY(14px) scale(0.995)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 420, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
      );
    } catch {
      /* 老浏览器不支持就静默跳过，功能不受影响 */
    }
  }

  private animateOut(el: HTMLElement, done: () => void): void {
    /* done() 必须只执行一次，所以这里包一层闸门。

       原因：下面 finish 回调里那句 anim.cancel() 是用来清掉 fill:forwards 的
       （不清的话，动画结束后元素会一直保持 opacity:0，盖住后续状态）。
       但 cancel() 会**同步**触发 cancel 事件 —— 于是第 257 行那个监听器
       紧接着又把 done() 叫了一次。

       后果不是"多跑一点逻辑"，而是 renderInto 执行两遍：
       房间内容在 DOM 里被追加两份，整页高度直接翻倍。
       第一次进首页不会中招（那时没有"上一个房间"，走的是同步分支），
       但从首页点到第二个板块开始，每个房间都会重复。

       这个 bug 藏了很久没被发现，是因为无头浏览器默认
       prefers-reduced-motion: reduce，swap() 直接走同步分支，
       压根不经过 animateOut —— 截图和回归测试全都看不见它。
       真实浏览器里没开"减少动效"，所以是线上一直在发生的事。 */
    let settled = false;
    const once = (): void => {
      if (settled) return;
      settled = true;
      done();
    };

    try {
      const anim = el.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(-8px)' }], {
        duration: 220,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'forwards',
      });
      anim.addEventListener('finish', () => {
        try {
          anim.cancel(); // 必须取消，否则 fill:forwards 会盖住后续状态
        } catch {
          /* 忽略 */
        }
        once();
      });
      anim.addEventListener('cancel', () => once());
    } catch {
      once();
    }
  }

  /** 建立并首次渲染一个房间 */
  private ensure(room: RoomDefinition): Mounted {
    const host = this.host;
    if (!host) throw new Error('路由尚未挂载');

    const el = document.createElement('section');
    el.className = 'room';
    el.dataset.room = room.id;
    el.hidden = true;
    el.setAttribute('aria-label', room.name);
    host.append(el);

    const entry: Mounted = {
      room,
      el,
      cleanups: [],
      rendered: false,
    };

    entry.cleanups.push(() => el.remove());
    this.mounted.set(room.id, entry);
    return entry;
  }

  /** 真正调用房间的 view */
  private renderInto(entry: Mounted): void {
    try {
      entry.room.view({
        root: entry.el,
        params: new URLSearchParams(window.location.hash.split('?')[1] ?? ''),
        onCleanup: (fn) => entry.cleanups.push(fn),
      });
    } catch (err) {
      console.error(`房间 ${entry.room.id} 渲染失败：`, err);
      const stub = document.createElement('div');
      stub.className = 'stub';
      stub.textContent = '这个房间出了点问题，控制台里有详情。';
      entry.el.append(stub);
    }
  }

  /**
   * 淘汰一个房间，释放它的资源。
   *
   * 注意：这里必须同时清掉 DOM 节点（cleanups 里那个 el.remove()）。
   * 只从 mounted map 里删是不够的——那样 map 和 DOM 会不一致，
   * 同一个房间重新进入时会再建一个节点，DOM 里就多出一个幽灵副本，
   * 而查元素时命中的可能是隐藏的那个。这个 bug 排查了很久，记在这。
   *
   * 目前没有调用点（房间全部常驻，一共 15 个，内存上完全无所谓），
   * 留着是给以后内容变多时用的。
   */
  evict(entry: Mounted): void {
    while (entry.cleanups.length > 0) {
      const fn = entry.cleanups.pop();
      try {
        fn?.();
      } catch (err) {
        console.error(`房间 ${entry.room.id} 清理时出错：`, err);
      }
    }
    this.mounted.delete(entry.room.id);
  }

  /** 当前挂载了多少个房间（调试用） */
  get mountedCount(): number {
    return this.mounted.size;
  }

  private prefersReducedMotion(): boolean {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  destroy(): void {
    window.removeEventListener('hashchange', this.handleHashChange);
    for (const m of this.mounted.values()) {
      while (m.cleanups.length > 0) {
        try {
          m.cleanups.pop()?.();
        } catch (err) {
          console.error('房间清理时出错：', err);
        }
      }
    }
    this.mounted.clear();
    this.host = null;
    this.current = null;
  }
}
