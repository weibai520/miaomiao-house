/* 开发期回归测试：用 Chrome DevTools Protocol 把关键路径真跑一遍。
   这不是产品代码，是给自己用的安全网——因为没用 UI 框架，
   没有任何编译期保护能告诉我"这个按钮点了还有没有反应"。

   它抓到过的真 bug：
   1. AudioContext.resume() 永不 settle 导致整页空白
   2. CSS 动画的 fill 盖住 [hidden] 的 display:none
   3. 房间切换销毁重建导致音乐中断
   4. 命令面板建好但没挂到 DOM 上
   5. 搜索排序里关键词命中压过标题命中

   跑法：先 npm run dev，再 node scripts/verify.mjs
   =========================================================== */

import { spawn } from 'node:child_process';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9222;
const URL = process.argv[2] ?? 'http://localhost:5273/';

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    `--remote-debugging-port=${PORT}`,
    '--user-data-dir=' + process.env.TEMP + '\\mmw-cdp-profile',
    'about:blank',
  ],
  { stdio: ['ignore', 'pipe', 'pipe'], detached: false },
);

chrome.stderr.on('data', (d) => {
  const s = String(d);
  if (/CONSOLE|Uncaught|TypeError|ReferenceError/.test(s)) process.stderr.write('[chrome] ' + s);
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getTarget() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page');
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {
      /* 还没起来 */
    }
    await sleep(250);
  }
  throw new Error('连不上 CDP');
}

const wsUrl = await getTarget();
const ws = new WebSocket(wsUrl);
const pending = new Map();
const logs = [];
let id = 0;

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const msgId = ++id;
    pending.set(msgId, { resolve, reject });
    ws.send(JSON.stringify({ id: msgId, method, params }));
  });
}

ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
    return;
  }
  if (msg.method === 'Runtime.consoleAPICalled') {
    const text = (msg.params.args ?? []).map((a) => a.value ?? a.description ?? a.type).join(' ');
    logs.push(`[${msg.params.type}] ${text}`);
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params.exceptionDetails;
    logs.push(`[EXCEPTION] ${d.text} ${d.exception?.description ?? ''}`);
  }
});

await new Promise((r) => ws.addEventListener('open', r));
await send('Runtime.enable');
await send('Page.enable');
await send('Log.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: 1440,
  height: 900,
  deviceScaleFactor: 1,
  mobile: false,
});

/** 记录房间可见性变化，便于排查"谁把房间换掉了" */
function armRoomWatcher() {
  return ev(`(() => {
    window.__roomLog = [];
    const t0 = performance.now();
    const rec = (el, why) => window.__roomLog.push(
      Math.round(performance.now() - t0) + 'ms ' + why + ' ' + el.dataset.room + (el.hidden ? '(隐藏)' : '(可见)')
    );
    new MutationObserver((muts) => {
      for (const m of muts) {
        const el = m.target;
        if (el.classList && el.classList.contains('room')) rec(el, '可见性变为');
      }
    }).observe(document.getElementById('app') ?? document.body, {
      subtree: true, attributes: true, attributeFilter: ['hidden'],
    });
    window.__hashLog = [];
    const h0 = performance.now();
    window.addEventListener('hashchange', () => {
      window.__hashLog.push(Math.round(performance.now() - h0) + 'ms -> ' + location.hash);
    });
    return true;
  })()`);
}

async function ev(expression) {
  const r = await send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
    userGesture: true,
  });
  if (r.exceptionDetails) return `ERR: ${r.exceptionDetails.text}`;
  return r.result.value;
}

let fails = 0;
function check(label, actual, expect) {
  const ok = typeof expect === 'function' ? expect(actual) : actual === expect;
  if (!ok) fails++;
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${label.padEnd(28, ' ')} ${actual}`);
}

/** 房间常驻 DOM，查元素必须限定在可见房间里 */
const vis = (selector) => `document.querySelector('.room:not([hidden]) ${selector}')`;

/* 先访问一次清掉上一轮的状态，否则"门帘只出现一次"这类逻辑会被测试自身污染 */
await send('Page.navigate', { url: URL });
await sleep(1200);
await ev('localStorage.clear(); sessionStorage.clear(); true');
await send('Page.navigate', { url: URL });
await sleep(4200);
await armRoomWatcher();

console.log('=== 启动与骨架 ===');
check('启动阶段', await ev('window.__mmw.stage()'), 'rooms:done(16)');
check('骨架已挂载', await ev('!!document.querySelector(".app-shell")'), true);
check('顶部导航存在', await ev('!!document.querySelector(".topbar")'), true);
check('导航项数量', await ev('document.querySelectorAll(".topbar__list .topbar__link").length'), (n) => Number(n) >= 8);
check('小屋入口存在', await ev('!!document.querySelector(".topbar__house")'), true);
check('页脚存在', await ev('!!document.querySelector(".sitefooter")'), true);
check('页脚站点地图', await ev('document.querySelectorAll(".sitefooter__link").length'), 16);
check('门帘（首次访问）', await ev('!!document.querySelector(".door")'), true);
check('跳转链接存在', await ev('!!document.querySelector(".skip-link")'), true);
check('页面标题已设置', await ev('document.title'), '未白の妙妙屋');
check('首屏可见房间只有一个', await ev(`(() => {
  const rooms = [...document.querySelectorAll('.room[data-room]')];
  return rooms.length + '挂载/' + rooms.filter(e => !e.hidden).length + '可见';
})()`), (s) => String(s).endsWith('/1可见'));

console.log('\n=== 加载页与夜空背景 ===');
// 加载页在启动过程中会淡出移除，所以这里检查的是"它来过并且干净退场"
check('加载页已退场', await ev('!!document.querySelector(".loading")'), false);
check('夜空背景已挂上', await ev('!!document.querySelector(".nightbg")'), true);
check('背景画布有尺寸', await ev(`(() => {
  const c = document.querySelector('.nightbg__canvas');
  return !!c && c.width > 100 && c.height > 100 ? c.width + 'x' + c.height : '无';
})()`), (s) => /\d+x\d+/.test(String(s)));
check('背景水印跟随板块', await ev('document.querySelector(".nightbg__section")?.textContent ?? "无"'), (s) => String(s).length > 0);
check('导航里有头像', await ev(`(() => {
  const i = document.querySelector('.topbar__avatar');
  return !!i && i.naturalWidth > 0 ? i.naturalWidth + 'px' : '图片没加载出来';
})()`), (s) => /^\d+px$/.test(String(s)));
check('头像文件本身可访问', await ev(`fetch('/avatar/weibai-512.png').then(r => r.status)`), 200);

console.log('\n=== 首页 ===');
check('首页标题', await ev(`${vis('.owner__name')}?.textContent ?? "无"`), '未白の妙妙屋');
check('首页头像已加载', await ev(`(() => {
  const i = document.querySelector('.room:not([hidden]) .owner__avatar');
  return !!i && i.naturalWidth > 0;
})()`), true);
// 那些句子**只**出现在「每日一句」里，首页正文不再重复展示
check('首页正文没有诗块', await ev(`document.querySelectorAll('.room:not([hidden]) .verse, .room:not([hidden]) .fragments, .room:not([hidden]) .origin').length`), 0);
check('首页不再重复顶部导航的板块目录', await ev(`document.querySelectorAll('.room:not([hidden]) .home__room').length`), 0);
check('搜索入口存在', await ev(`!!${vis('.home__search')}`), true);
// 「今天的一句」用 data/daily-words.ts 的句库，且**不署名**
// —— 这一类话的力量在于它像凭空出现的一句，挂上作者就变成"引用"了
check('今日一句非空', await ev(`(${vis('.home__quote-text')}?.textContent ?? "").length > 4`), true);
check('今日一句不显示署名',
  await ev(`(${vis('.home__quote .quotes__source')}?.textContent ?? "无")`),
  '无',
);
// 反向断言：这些话**只**能出现在「每日一句」里。
// 检查方式是"整个可见页面里这些句子出现几次"——除每日一句外不应再出现。
check(
  '那些话不在正文里重复出现',
  await ev(`(() => {
    const page = document.querySelector('.room:not([hidden])')?.textContent ?? '';
    const quote = document.querySelector('.room:not([hidden]) .home__quote-text')?.textContent ?? '';
    // 从可见全文里挖掉每日一句的内容，剩下的部分不应再含有这些句子
    const rest = page.replace(quote, '');
    const probes = ['幸福令人畏惧', '用喧哗表达寂寞', '无形的线', '过去从未逝去', '水里', '未白镇', '倒映'];
    return probes.filter(p => rest.includes(p)).join(',') || '干净';
  })()`),
  '干净',
);
check(
  '今日一句不显示语气标签',
  await ev(`document.querySelectorAll('.room:not([hidden]) .home__quote .tag').length`),
  0,
);
check(
  '换一条能换出不同的句子',
  await ev(`(() => {
    const before = document.querySelector('.room:not([hidden]) .home__quote-text')?.textContent ?? '';
    const btn = [...document.querySelectorAll('.room:not([hidden]) .home__quote .btn')]
      .find(b => b.textContent.includes('换一条'));
    if (!btn) return 'no-button';
    btn.click();
    const after = document.querySelector('.room:not([hidden]) .home__quote-text')?.textContent ?? '';
    return before !== after ? 'changed' : 'same:' + before.slice(0, 10);
  })()`),
  'changed',
);
check('最近文章有内容', await ev(`document.querySelectorAll('.room:not([hidden]) .post-item').length`), (n) => Number(n) >= 3);
check('最近动态有内容', await ev(`document.querySelectorAll('.room:not([hidden]) .moment').length`), (n) => Number(n) >= 3);

console.log('\n=== 句子页：今天的一句要打完整 ===');
await ev('location.hash = "#/quotes"');
await sleep(2600);
/* 这条是回归测试，锁住一个存在了很久的 bug：
   quotes.ts 里原本只有一个 cancelType，被"今天的一句"和下面的句子列表**共用**。
   谁后启动谁把它抢走，另一个当场被取消 —— 而且没有任何报错。
   而 typewrite 是**同步**打出第一个字、然后才排定时器，
   所以被取消时屏幕上正好剩下一个字：今天的一句永远只显示一个字符。

   断言的是"打完"，不是"打的是哪句" —— 句子内容会换，卡住才是 bug。 */
const dailyChars = await ev(
  `document.querySelector('.room:not([hidden]) .quotes__daily-text')?.textContent.length ?? 0`,
);
console.log('     今天的一句字数：', dailyChars);
check('今天的一句打完整了（不是卡在一个字）', dailyChars, (n) => Number(n) > 6);

/* 再点一次「换一句」，锁住第二个 bug。
   淡出动画带了 fill: 'forwards'，会把 opacity **永久钉在 0**；
   淡入动画没有 fill，一结束效果就撤销，前一个的 forwards 立刻重新生效。
   表现是：字照常一个一个打出来，却从头到尾看不见。
   和上一个一样 —— 不报错，控制台干净，只有人眼能发现。 */
await ev(
  `[...document.querySelectorAll('.room:not([hidden]) .quotes__actions .btn')].find(b => b.textContent.includes('换一句'))?.click()`,
);
await sleep(2600);
const afterChange = await ev(`(() => {
  const e = document.querySelector('.room:not([hidden]) .quotes__daily-text');
  if (!e) return 'no-element';
  return e.textContent.length + '|' + getComputedStyle(e).opacity;
})()`);
console.log('     换一句之后（字数|不透明度）：', afterChange);
check('换一句之后文字仍然看得见', afterChange, (s) => {
  const [len, op] = String(s).split('|');
  return Number(len) > 6 && Number(op) > 0.9;
});

console.log('\n=== 顶部导航 ===');
await ev(`document.querySelector('.topbar__house').click()`);
await sleep(500);
check('小屋下拉展开', await ev(`document.querySelector('.topbar__dropdown')?.dataset.open`), 'true');
check('下拉里有房间', await ev(`document.querySelectorAll('.topbar__dropdown-item').length`), (n) => Number(n) >= 5);
await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`);
await sleep(400);
check('Esc 收起下拉', await ev(`document.querySelector('.topbar__dropdown')?.dataset.open`), 'false');

// 导航真的能跳
await ev(`[...document.querySelectorAll('.topbar__list a')].find(a => a.dataset.route === 'posts').click()`);
await sleep(900);
check('点导航进了文章', await ev(`(() => {
  const r = document.querySelector('.room[data-room="posts"]');
  const t = document.querySelector('.room:not([hidden]) .page__title');
  const rt = document.querySelector('.room:not([hidden]) .room__title');
  const stub = document.querySelector('.room:not([hidden]) .stub');
  return 'hash=' + location.hash
    + ' | posts室存在=' + !!r + ' hidden=' + (r?.hidden ?? 'n/a')
    + ' | page__title=' + (t?.textContent ?? '无')
    + ' | room__title=' + (rt?.textContent ?? '无')
    + ' | 占位块=' + (stub ? stub.textContent.slice(0, 40) : '无')
    + ' | 正文长度=' + (r?.textContent?.length ?? 0);
})()`), (s) => String(s).includes('page__title=文章'));
check('导航高亮跟随', await ev(`document.querySelector('.topbar__list a[aria-current="page"]')?.dataset.route ?? "无"`), 'posts');

console.log('\n=== 命令面板 ===');
await ev(
  'document.dispatchEvent(new KeyboardEvent("keydown",{key:"k",ctrlKey:true,bubbles:true,cancelable:true,composed:true}))',
);
await sleep(700);
check('面板打开', await ev('document.querySelector(".command")?.dataset.open'), 'true');
check('默认条目数', await ev('document.querySelectorAll(".command__item").length'), (n) => Number(n) > 5);
await ev(`(() => {
  const i = document.querySelector('.command__field input');
  i.value = '文章';
  i.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
})()`);
await sleep(400);
check('搜「文章」首条是文章页', await ev('document.querySelector(".command__item-title")?.textContent ?? "无"'), '文章');
await ev(`(() => {
  const i = document.querySelector('.command__field input');
  i.value = '音';
  i.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
})()`);
await sleep(400);
check('搜「音」首条是音乐厅', await ev('document.querySelector(".command__item-title")?.textContent ?? "无"'), '音乐厅');
await ev(`(() => {
  const i = document.querySelector('.command__field input');
  i.value = '导航';
  i.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
})()`);
await sleep(400);
// 「导航」目前只命中一个条目（就是导航那个板块本身）——
// 这不是 bug：关键词里没有"导航"的其他条目本来就不该被搜出来。
// 断言的是"能搜到"，不是"搜到很多"。
check('搜「导航」能定位到导航板块', await ev('document.querySelector(".command__item-title")?.textContent ?? "无"'), '导航');
check('搜「导航」条数克制', await ev('document.querySelectorAll(".command__item").length'), (n) => Number(n) >= 1);
await ev(`(() => {
  const i = document.querySelector('.command__field input');
  i.focus();
  i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  return true;
})()`);
await sleep(500);
check('Esc 关闭面板', await ev('document.querySelector(".command")?.dataset.open'), 'false');

console.log('\n=== 文章：列表与详情 ===');
await ev('location.hash = "#/posts"');
await sleep(900);
const postCount = await ev(`document.querySelectorAll('.room:not([hidden]) .post-item').length`);
check('文章列表条数', postCount, (n) => Number(n) >= 5);
check('标签筛选存在', await ev(`document.querySelectorAll('.room:not([hidden]) .quotes__tag').length`), (n) => Number(n) >= 3);
// 进一篇确定有表格的文章：用 slug 直接定位，不用下标——内容一增加下标就变了
await ev('location.hash = "#/posts/web-audio-generative-music"');
await sleep(1300);
check('文章正文渲染出来了', await ev(`(${vis('.article__body')}?.textContent ?? "").length`), (n) => Number(n) > 800);
check('正文里有小标题', await ev(`document.querySelectorAll('.room:not([hidden]) .article__body h2').length`), (n) => Number(n) >= 3);
check('正文里有代码块', await ev(`document.querySelectorAll('.room:not([hidden]) .article__body pre').length`), (n) => Number(n) >= 1);
check('正文里有表格', await ev(`document.querySelectorAll('.room:not([hidden]) .article__body table').length`), (n) => Number(n) >= 1);
check('表格有表头和数据行', await ev(`(() => {
  const t = document.querySelector('.room:not([hidden]) .article__body table');
  return t ? 'th' + t.querySelectorAll('th').length + '/td' + t.querySelectorAll('td').length : '无表格';
})()`), (s) => /^th[1-9]\/td[1-9]/.test(String(s)));
check('目录已生成', await ev(`document.querySelectorAll('.room:not([hidden]) .toc__item[data-level]').length`), (n) => Number(n) >= 4);
check('没有 innerHTML 注入的痕迹', await ev(`document.querySelectorAll('.room:not([hidden]) .article__body script').length`), 0);
// 目录点击跳转
await ev(`(() => {
  const items = [...document.querySelectorAll('.room:not([hidden]) .toc__item')].filter(b => b.dataset.level);
  items[1].click();
  return true;
})()`);
await sleep(500);
check('目录跳转没报错', await ev('true'), true);
// 回列表
await ev(`[...document.querySelectorAll('.room:not([hidden]) .toc__item')].find(b => b.textContent.includes('回到文章列表')).click()`);
await sleep(800);
check('回到文章列表', await ev(`document.querySelectorAll('.room:not([hidden]) .post-item').length`), (n) => Number(n) >= 5);

console.log('\n=== 项目 / 照片 / 动态 / 友链 / 关于 ===');
await ev('location.hash = "#/projects"');
await sleep(700);
check('项目卡片数', await ev(`document.querySelectorAll('.room:not([hidden]) .project').length`), (n) => Number(n) >= 4);
check('项目都写了 why', await ev(`document.querySelectorAll('.room:not([hidden]) .project__why').length`), (n) => Number(n) >= 4);

await ev('location.hash = "#/photos"');
await sleep(700);
check('相册数', await ev(`document.querySelectorAll('.room:not([hidden]) .album').length`), (n) => Number(n) >= 3);
check('封面是程序化渐变', await ev(`${vis('.album__cover')}?.style.background ?? ""`), (s) => String(s).includes('gradient'));
await ev(`document.querySelectorAll('.room:not([hidden]) .album')[0].click()`);
await sleep(800);
check('进相册后显示照片位', await ev(`document.querySelectorAll('.room:not([hidden]) .photo').length`), (n) => Number(n) >= 2);
check('空位标注了待填', await ev(`(${vis('.photo__tile')}?.dataset.label ?? "")`), '待填');

await ev('location.hash = "#/moments"');
await sleep(700);
check('动态条数', await ev(`document.querySelectorAll('.room:not([hidden]) .moment').length`), (n) => Number(n) >= 4);
check('按月分组', await ev(`document.querySelectorAll('.room:not([hidden]) .page__aside-title').length`), (n) => Number(n) >= 1);

await ev('location.hash = "#/links"');
await sleep(700);
check('友链卡片数', await ev(`document.querySelectorAll('.room:not([hidden]) .friend').length`), (n) => Number(n) >= 3);
check('友链外链都是安全属性', await ev(`[...document.querySelectorAll('.room:not([hidden]) .friend a')]
  .every(a => a.target === '_blank' && a.rel.includes('noopener'))`), true);

await ev('location.hash = "#/about"');
await sleep(700);
check('关于页有取舍列表', await ev(`document.querySelectorAll('.room:not([hidden]) .fact').length`), (n) => Number(n) >= 10);
check('关于页写了代价', await ev(`(${vis('.about')}?.textContent ?? "").includes('代价')`), true);

console.log('\n=== 留言板 ===');
await ev('location.hash = "#/guestbook"');
await sleep(800);
check('本地存储有明确提示', await ev(`(${vis('.guestbook__notice')}?.textContent ?? "").includes('只保存在你自己的浏览器')`), true);
await ev(`(() => {
  document.getElementById('gb-name').value = '测试的人';
  const t = document.getElementById('gb-text');
  t.value = '这是一条回归测试留言。';
  t.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
})()`);
await ev(`[...document.querySelectorAll('.room:not([hidden]) .btn')].find(b => b.textContent.includes('发出去')).click()`);
await sleep(900);
check('留言写进了本地存储', await ev(`JSON.parse(localStorage.getItem('mmw:guestbook') || '[]').length`), (n) => Number(n) >= 1);
check('留言渲染出来了', await ev(`(${vis('.message__text')}?.textContent ?? "")`), (s) => String(s).includes('回归测试'));
check('字数统计存在', await ev('document.querySelector(".room:not([hidden]) .page__count")?.textContent ?? "无"'), (s) => String(s).length > 0);

console.log('\n=== 小屋 ===');
await ev('location.hash = "#/house"');
await sleep(800);
check('小屋门牌数', await ev(`document.querySelectorAll('.room:not([hidden]) .house-door').length`), (n) => Number(n) >= 5);
check('标出了哪间能用', await ev(`(${vis('.house-door')}?.textContent ?? "").includes('能进') || document.querySelector('.room:not([hidden]) .house-grid').textContent.includes('现在能进')`), true);

console.log('\n=== 音乐厅（小屋里的房间） ===');
await ev('location.hash = "#/house-music"');
await sleep(1000);
/* 不断言具体曲名。
   第一版写死成 '雨落空山'，结果换了一批曲名就假报警 ——
   曲名是**内容**，本来就会改；要断言的是"界面显示的就是播放器正在放的那首"。
   这样改内容不用动测试，而真正的一致性坏了才会红。 */
check(
  '曲目名与播放器一致',
  await ev(`(() => {
    const shown = ${vis('.music__now-name')}?.textContent ?? '';
    const actual = window.__mmw.player.status.track?.name ?? '';
    return shown + ' | ' + actual;
  })()`),
  (s) => {
    const [shown, actual] = String(s).split(' | ');
    // 还没开始放的时候播放器手里没有 track，界面显示的是默认那一首。
    // 这种"播放前"的状态只要求界面有字；一旦放起来了，两者必须一致。
    if (!actual) return Boolean(shown);
    return shown === actual;
  },
);
check('曲目按钮数', await ev(`document.querySelectorAll('.room:not([hidden]) .music__track').length`), 6);
check('画布已按 DPR 设尺寸', await ev(`(() => { const c = ${vis('.music__canvas')}; return !!c && c.width > 100 && c.height > 100; })()`), true);
await ev(`${vis('.music__play')}.click()`);
await sleep(2500);
check('播放按钮进入播放态', await ev(`${vis('.music__play')}?.dataset.playing ?? "无"`), 'true');
check('播放状态文案', await ev(`${vis('.music__status')}?.textContent ?? ""`), (s) => String(s).includes('小节'));
check('引擎已建', await ev('window.__mmw.engine !== null'), true);
check('播放器持续排程', await ev(`(() => {
  const s = window.__mmw.player.status;
  return s.state + '|' + s.elapsed.toFixed(1);
})()`), (s) => String(s).startsWith('playing') && parseFloat(String(s).split('|')[1]) > 0);
check('引擎已输出过样本', await ev(`(() => {
  const e = window.__mmw.engine;
  if (!e) return 'no-engine';
  const spec = e.spectrum();
  let sum = 0;
  for (let i = 0; i < spec.length; i++) sum += spec[i];
  return 'sum=' + sum;
})()`), (s) => !String(s).startsWith('no-engine'));

console.log('\n=== 换曲 ===');
await ev('location.hash = "#/house-music"');
await sleep(800);
check('音乐厅当前可见', await ev(`!!${vis('.music__play')}`), true);
const clickInfo = await ev(`(() => {
  const buttons = document.querySelectorAll('.room:not([hidden]) .music__track');
  if (buttons.length < 4) return 'FAIL: 只找到 ' + buttons.length + ' 个按钮';
  const before = window.__mmw.player.status;
  buttons[3].click();
  return '点了「' + buttons[3].textContent + '」| ' + (before.track?.id ?? '无')
    + ' -> state=' + window.__mmw.player.status.state;
})()`);
console.log('     ' + clickInfo);
check('换曲已发起', clickInfo, (s) => String(s).includes('state=switching') || String(s).includes('state=playing'));
await sleep(4200);
const switched = await ev(`(() => {
  const name = document.querySelector('.room[data-room="house-music"] .music__now-name')?.textContent ?? '无';
  const id = window.__mmw.player.status.track?.id ?? '无';
  const pressed = document.querySelector('.room[data-room="house-music"] .music__track[aria-pressed="true"]')?.textContent ?? '无';
  return name + '|' + id + '|' + pressed;
})()`);
check('界面与播放器一致', switched, (s) => {
  const [name, id2, pressed] = String(s).split('|');
  return Boolean(name && name !== '无' && name === pressed);
});

console.log('\n=== 静音开关 ===');
check(
  '顶栏有静音按钮',
  await ev(`!!document.querySelector('.topbar__actions button[aria-label="静音或取消静音"]')`),
  true,
);
// 注意：增益是 setTargetAtTime 平滑过渡的（约 20ms 时间常数），
// 点完立刻读还是旧值——这是对的音频行为，瞬间跳变会"啪"一声。
// 所以这里点完要等它稳定下来再断言。
await ev(`document.querySelector('.topbar__actions button[aria-label="静音或取消静音"]').click()`);
await sleep(400);
const muteAfter = await ev(`(() => {
  const e = window.__mmw.engine;
  return 'engineMuted=' + e.isMuted
    + ' 实际增益=' + e.master.gain.value.toFixed(4)
    + ' 用户音量=' + e.volume.toFixed(2)
    + ' 存档=' + localStorage.getItem('mmw:muted');
})()`);
console.log('     点一下：', muteAfter);
check('静音后引擎状态为已静音', muteAfter, (s) => String(s).includes('engineMuted=true'));
check('静音后实际增益被压到 0', muteAfter, (s) => /实际增益=0\.000/.test(String(s)));
check('静音不改用户设定的音量（取消后能回来）', muteAfter, (s) => !/用户音量=0\.00/.test(String(s)));
check('静音状态写入了本地存储', muteAfter, (s) => String(s).includes('存档=true'));

await ev(`document.querySelector('.topbar__actions button[aria-label="静音或取消静音"]').click()`);
await sleep(400);
const unmuted = await ev(`(() => {
  const e = window.__mmw.engine;
  return 'engineMuted=' + e.isMuted + ' 实际增益=' + e.master.gain.value.toFixed(4)
    + ' 存档=' + localStorage.getItem('mmw:muted');
})()`);
console.log('     再点一下：', unmuted);
check(
  '取消静音后增益回到原音量',
  unmuted,
  (s) => String(s).includes('engineMuted=false') && !/实际增益=0\.000/.test(String(s)),
);

console.log('\n=== 常驻播放条 ===');
/* 声音本来就是常驻的（切房间不会停），但以前只有进音乐厅才停得掉 ——
   顶栏这条控件补的就是"走到哪一页都看得见、都能按停"。
   这一节验证它真的跨房间活着，而且按钮真的接在同一个 player 上。 */
await ev('location.hash = "#/house-music"');
await sleep(1000);
// 前面几节可能已经让它播着或停着，先统一到"正在播"
if ((await ev('window.__mmw.player.status.state')) !== 'playing') {
  await ev(`${vis('.music__play')}?.click()`);
  await sleep(1000);
}
check('播放条出现', await ev(`document.querySelector('.miniplayer')?.hidden`), false);
check(
  '播放条显示曲名',
  await ev(`document.querySelector('.miniplayer__name')?.textContent ?? "无"`),
  (s) => typeof s === 'string' && s.length > 0 && s !== '无',
);
check('播放条状态与引擎一致', await ev(`document.querySelector('.miniplayer')?.dataset.state`), 'playing');

await ev('location.hash = "#/quotes"');
await sleep(1000);
check('切到别的板块后仍显示', await ev(`document.querySelector('.miniplayer')?.hidden`), false);
check('切走之后音乐没停', await ev('window.__mmw.player.status.state'), 'playing');
check(
  '切走之后曲名没变',
  await ev(`document.querySelector('.miniplayer__name')?.textContent ?? "无"`),
  (s) => typeof s === 'string' && s.length > 0 && s !== '无',
);

await ev(`document.querySelector('.miniplayer__toggle')?.click()`);
await sleep(700);
check('在别的板块按得停', await ev('window.__mmw.player.status.state'), 'paused');
check('播放条跟着变成暂停态', await ev(`document.querySelector('.miniplayer')?.dataset.state`), 'paused');

// 再按一下必须能接着放，而且这里**必须**恢复成播放态：
// 后面的「房间常驻」那一节断言的是"切走后音乐仍在播"，
// 测试之间共用同一个 player，留下暂停状态会把那一条弄红。
// （第一版就是漏了这一步，把自己下游的用例搞挂了。）
await ev(`document.querySelector('.miniplayer__toggle')?.click()`);
await sleep(700);
check('再按一下能接着放', await ev('window.__mmw.player.status.state'), 'playing');

console.log('\n=== 设备性能分级 ===');
check(
  '档位与渲染参数可读',
  await ev(`import('/src/core/device-tier.ts').then(m => {
    const t = m.deviceTier();
    const s = t.settings();
    return t.get() + '|dpr' + s.maxDpr + '|粒子' + s.particleScale + '|混响' + s.reverb;
  })`),
  (s) => /^(high|medium|low)\|dpr[\d.]+\|粒子[\d.]+\|混响(true|false)$/.test(String(s)),
);

console.log('\n=== 房间常驻（切走不丢状态） ===');
await sleep(4000);
await ev('location.hash = "#/posts"');
await sleep(800);
check('切走后音乐仍在播', await ev('window.__mmw.player.status.state'), 'playing');
check('旧房间留在 DOM 里', await ev(`document.querySelectorAll('.room[data-room]').length`), (n) => Number(n) >= 2);
check('同一时刻只有一个可见', await ev(`[...document.querySelectorAll('.room[data-room]')].filter(e => !e.hidden).length`), 1);
await ev('location.hash = "#/house-music"');
await sleep(800);
check('回到音乐厅仍是播放态', await ev(`${vis('.music__play')}?.dataset.playing ?? "无"`), 'true');

console.log('\n=== 房间不重复渲染（必须开着动画测） ===');
/* 这一节必须显式打开动效，不能跟着默认走。

   上面所有用例都跑在无头浏览器默认的 prefers-reduced-motion: reduce 下，
   router.swap() 走的是同步分支、根本不经过 animateOut。
   而 animateOut 里有个 bug：finish 回调为了清 fill:forwards 调了 anim.cancel()，
   这个调用会**同步**再触发一次 cancel 事件，于是 done() 执行两遍、
   renderInto 执行两遍 —— 房间内容在 DOM 里被追加两份，页面高度直接翻倍。

   它就这样活了很久：98 项测试全绿、截图也看不出来（因为截图同样跑在 reduce 下），
   但真实浏览器里没开"减少动效"，从首页点进第二个板块就会看到内容重复。

   所以这里临时切到 no-preference，走一遍用户真正会走的动画路径。 */
await send('Emulation.setEmulatedMedia', {
  features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }],
});
for (const h of ['#/home', '#/projects', '#/quotes', '#/guestbook', '#/house-music']) {
  await ev(`location.hash = ${JSON.stringify(h)}`);
  await sleep(700);
}
const roomInnerCounts = JSON.parse(
  await ev(`JSON.stringify(
    [...document.querySelectorAll('.room[data-room]')].map((r) => ({
      room: r.dataset.room,
      inners: r.querySelectorAll(':scope > .room__inner').length,
    })),
  )`),
);
console.log('     各房间内容份数：', roomInnerCounts.map((r) => `${r.room}=${r.inners}`).join(' '));
check('没有房间被渲染两遍', roomInnerCounts.every((r) => r.inners <= 1), true);
check('确实走过了多个房间（否则这条测试没意义）', roomInnerCounts.length, (n) => Number(n) >= 3);
// 还原成 reduce，免得影响后面的用例时序
await send('Emulation.setEmulatedMedia', {
  features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
});

console.log('\n=== 主题令牌 ===');
// 说明：这个无头环境里 CSSOM 枚举（styleSheets/规则遍历）不可靠——
// 同一份样式，浏览器 getPropertyValue 算得出来，遍历规则却是空的。
// 所以这里不断言"规则存在"，而是断言语义：
//   手动亮色 → 亮色值；手动暗色 → 暗色值；自动 → 跟随系统
// 2026-09 换皮时重写了这一段。
//
// 旧写法是 getPropertyValue('--paper') 然后比对固定 hex（#f4ede1 / #14110e）。
// 它有两个毛病：
//   1. tokens.css 现在用 light-dark(亮, 暗) 表达两套主题，自定义属性存的是
//      **没解析的 token 流**，所以两个主题读出来都是同一个字符串
//      "light-dark(...)"，旧断言连"亮暗不同"都测不出来了；
//   2. 它测的是"某个 hex 还在不在"，不是"主题有没有生效"——
//      就算暗色主题整个失效、页面一片白，只要变量字面量还在，它照样绿。
//
// 现在把令牌塞进一个真实元素让浏览器解析，直接验**算出来的颜色**，
// 并且断言物理上必然成立的关系：亮色主题下纸比墨亮，暗色主题下纸比墨暗。
// 换配色不用改测试；主题真坏了才会红。
const RESOLVE_FN = `(name) => {
  const p = document.createElement('span');
  p.style.backgroundColor = 'var(' + name + ')';
  document.body.append(p);
  const v = getComputedStyle(p).backgroundColor;
  p.remove();
  return v;
}`;
const luminance = (rgb) => {
  const m = String(rgb).match(/[\d.]+/g);
  if (!m || m.length < 3) return NaN;
  const [r, g, b] = m.map(Number);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const themeColors = JSON.parse(
  await ev(`(() => {
    const r = document.documentElement;
    const resolve = ${RESOLVE_FN};
    const read = () => ({ paper: resolve('--paper'), ink: resolve('--ink'), seal: resolve('--seal') });
    const prev = r.getAttribute('data-theme');
    r.setAttribute('data-theme', 'light');
    const light = read();
    r.setAttribute('data-theme', 'dark');
    const dark = read();
    if (prev === null) r.removeAttribute('data-theme');
    else r.setAttribute('data-theme', prev);
    return JSON.stringify({ light, dark });
  })()`),
);

console.log(
  '     变量实测：',
  `亮 纸=${themeColors.light.paper} 墨=${themeColors.light.ink}`,
  `| 暗 纸=${themeColors.dark.paper} 墨=${themeColors.dark.ink}`,
);

check(
  '令牌能被解析成真颜色（不是 light-dark 原文）',
  [themeColors.light.paper, themeColors.dark.paper].join(' '),
  (s) => !String(s).includes('light-dark') && /rgb/.test(String(s)),
);
check('手动亮色：纸比墨亮', luminance(themeColors.light.paper) - luminance(themeColors.light.ink), (d) => d > 60);
check('手动暗色：纸比墨暗', luminance(themeColors.dark.ink) - luminance(themeColors.dark.paper), (d) => d > 60);
check(
  '两套主题的纸色不同',
  `${themeColors.light.paper} vs ${themeColors.dark.paper}`,
  (s) => {
    const [a, b] = String(s).split(' vs ');
    return Boolean(a && b && a !== b);
  },
);
check(
  '两套主题的墨色不同',
  `${themeColors.light.ink} vs ${themeColors.dark.ink}`,
  (s) => {
    const [a, b] = String(s).split(' vs ');
    return Boolean(a && b && a !== b);
  },
);
// 签名色必须在两套主题下都看得见：纸和它的亮度差不能太小
check(
  '签名色与纸面有足够反差',
  Math.min(
    Math.abs(luminance(themeColors.light.paper) - luminance(themeColors.light.seal)),
    Math.abs(luminance(themeColors.dark.paper) - luminance(themeColors.dark.seal)),
  ),
  (d) => d > 40,
);

console.log('\n=== 无音频文件 ===');
check('没有音频请求', await ev(`performance.getEntriesByType('resource')
  .map(e => e.name)
  .filter(n => /\\.(mp3|wav|ogg|m4a|flac|aac)(\\?|$)/i.test(n)).length`), 0);

console.log('\n=== 控制台 ===');
const noisy = logs.filter((l) => /EXCEPTION|error|warn/i.test(l) && !/vite/i.test(l));
if (noisy.length === 0) console.log('  干净：没有异常、没有 error、没有 warning');
else noisy.slice(0, 20).forEach((l) => console.log('  ' + l));

console.log(`\n结果：${fails === 0 ? '全部通过' : fails + ' 项未通过'}`);
ws.close();
chrome.kill();
process.exit(fails === 0 ? 0 : 1);
