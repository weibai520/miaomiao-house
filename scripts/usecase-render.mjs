/* 把需求分析里的用例图渲染成 PNG 预览图。
   ---------------------------------------------------------------
   为什么自己画而不用 PlantUML：
   PlantUML 需要 Java 环境，这台机器上不一定有；画布渲染又和站点其他部分
   （封面、印章、分享卡片）是同一套做法，风格统一、零依赖。

   提交作业用 用例图.puml（标准格式，老师认这个）；
   这些 PNG 是给你预览和贴进文档用的。

   跑法：先 npm run dev，再 node scripts/usecase-render.mjs
   --------------------------------------------------------------- */

import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = Number(process.env.PORT ?? 9511);
const BASE = 'http://localhost:5273/';
const OUT = process.env.OUT ?? '..\\需求分析\\图';
mkdirSync(OUT, { recursive: true });

/* ------------------------------------------------------------------
   图数据
   ------------------------------------------------------------------ */

const DIAGRAMS = [
  {
    name: '00-总体用例图',
    title: '图 1  未白の妙妙屋 —— 系统总体用例图',
    actors: [
      { id: 'V', label: '访客', sub: 'Visitor' },
      { id: 'O', label: '屋主', sub: '未白' },
      { id: 'R', label: '注册用户', sub: '规划中', planned: true },
    ],
    packages: [
      {
        id: 'P1',
        name: '一、主体板块（内容型）',
        ucs: [
          { id: 'UC01', label: '浏览首页' },
          { id: 'UC02', label: '阅读文章' },
          { id: 'UC03', label: '浏览项目' },
          { id: 'UC04', label: '浏览照片墙' },
          { id: 'UC05', label: '查看动态' },
          { id: 'UC06', label: '留言' },
          { id: 'UC07', label: '浏览友链' },
          { id: 'UC08', label: '了解站点与作者' },
        ],
      },
      {
        id: 'P2',
        name: '二、小屋（交互型）',
        ucs: [
          { id: 'UC10', label: '进入小屋' },
          { id: 'UC11', label: '听生成式音乐' },
          { id: 'UC12', label: '玩小游戏（规划）', planned: true },
          { id: 'UC13', label: '玩交互玩意（规划）', planned: true },
          { id: 'UC14', label: '精选导航（规划）', planned: true },
          { id: 'UC15', label: '本地工具（规划）', planned: true },
          { id: 'UC16', label: '走进我的屋（规划）', planned: true },
        ],
      },
      {
        id: 'P3',
        name: '三、检索与控制',
        ucs: [
          { id: 'UC20', label: '全局搜索' },
          { id: 'UC21', label: '切换板块' },
          { id: 'UC22', label: '切换明暗主题' },
        ],
      },
      {
        id: 'P4',
        name: '四、内容维护（屋主侧）',
        ucs: [
          { id: 'UC30', label: '维护内容数据' },
          { id: 'UC37', label: '管理留言' },
          { id: 'UC39', label: '执行回归测试' },
        ],
      },
      {
        id: 'P5',
        name: '五、用户与讨论（规划中）',
        planned: true,
        ucs: [
          { id: 'UC40', label: '注册账号', planned: true },
          { id: 'UC41', label: '登录', planned: true },
          { id: 'UC42', label: '发表评论', planned: true },
        ],
      },
    ],
    links: [
      ['assoc', 'V', 'UC01'], ['assoc', 'V', 'UC02'], ['assoc', 'V', 'UC03'],
      ['assoc', 'V', 'UC04'], ['assoc', 'V', 'UC05'], ['assoc', 'V', 'UC06'],
      ['assoc', 'V', 'UC07'], ['assoc', 'V', 'UC08'],
      ['assoc', 'V', 'UC10'], ['assoc', 'V', 'UC20'], ['assoc', 'V', 'UC21'], ['assoc', 'V', 'UC22'],
      ['assoc', 'O', 'UC30'], ['assoc', 'O', 'UC37'], ['assoc', 'O', 'UC39'],
      ['assoc', 'R', 'UC40'], ['assoc', 'R', 'UC41'], ['assoc', 'R', 'UC42'],
      ['inc', 'UC01', 'UC21'],
      ['inc', 'UC10', 'UC21'],
    ],
    notes: [
      { anchor: 'P1', text: '留言板：本地存储实现，\n界面明确提示"只存在本地"' },
      { anchor: 'P5', text: '注册/登录/评论为规划功能，\n留言板接口已预留' },
    ],
  },

  {
    name: '01-主体板块用例图',
    title: '图 2  主体板块（内容型）用例图',
    actors: [
      { id: 'V', label: '访客' },
      { id: 'SC', label: '系统时钟', sub: 'System Clock' },
    ],
    packages: [
      {
        id: 'P1',
        name: '主体板块（内容型）',
        ucs: [
          { id: 'UC01', label: '浏览首页' },
          { id: 'UC01a', label: '查看今日一句' },
          { id: 'UC01b', label: '查看最近更新' },
          { id: 'UC02', label: '阅读文章' },
          { id: 'UC02a', label: '按标签筛选' },
          { id: 'UC02b', label: '目录跳转' },
          { id: 'UC02c', label: '上一篇/下一篇' },
          { id: 'UC02d', label: '生成分享卡片' },
          { id: 'UC03', label: '浏览项目' },
          { id: 'UC04', label: '浏览照片墙' },
          { id: 'UC04a', label: '进入某个相册' },
          { id: 'UC05', label: '查看动态' },
          { id: 'UC05a', label: '按地点筛选' },
          { id: 'UC05b', label: '时间正/倒序' },
          { id: 'UC06', label: '留言' },
          { id: 'UC06a', label: '删除留言' },
          { id: 'UC07', label: '浏览友链' },
          { id: 'UC08', label: '了解站点与作者' },
        ],
      },
    ],
    links: [
      ['assoc', 'V', 'UC01'], ['assoc', 'V', 'UC02'], ['assoc', 'V', 'UC03'],
      ['assoc', 'V', 'UC04'], ['assoc', 'V', 'UC05'], ['assoc', 'V', 'UC06'],
      ['assoc', 'V', 'UC07'], ['assoc', 'V', 'UC08'],
      ['inc', 'UC01', 'UC01a'], ['inc', 'UC01', 'UC01b'],
      ['ext', 'UC02', 'UC02b'], ['ext', 'UC02', 'UC02c'], ['ext', 'UC02', 'UC02a'],
      ['ext', 'UC02', 'UC02d'],
      ['ext', 'UC04', 'UC04a'],
      ['ext', 'UC05', 'UC05a'], ['ext', 'UC05', 'UC05b'],
      ['ext', 'UC06', 'UC06a'],
      ['assoc', 'SC', 'UC01a'],
    ],
    notes: [
      { anchor: 'UC01a', text: '按日期做种子：同一天刷新\n多少次都是同一句' },
      { anchor: 'UC06', text: '本地存储；接口已抽象为\nMessageStore{list/add/remove}' },
    ],
  },

  {
    name: '02-小屋用例图',
    title: '图 3  小屋（交互型）用例图',
    actors: [
      { id: 'V', label: '访客' },
      { id: 'AE', label: '音频引擎', sub: 'Audio Engine' },
    ],
    packages: [
      {
        id: 'P2',
        name: '小屋（交互型）',
        ucs: [
          { id: 'UC10', label: '进入小屋' },
          { id: 'UC11', label: '听生成式音乐' },
          { id: 'UC11a', label: '选择曲目' },
          { id: 'UC11b', label: '切换情绪' },
          { id: 'UC11c', label: '调节音量' },
          { id: 'UC11d', label: '跟随时间选曲' },
          { id: 'UC11e', label: '切换可视化' },
          { id: 'UC11f', label: '录制并下载' },
          { id: 'UC12', label: '玩小游戏', planned: true },
          { id: 'UC13', label: '玩交互玩意', planned: true },
          { id: 'UC14', label: '精选导航', planned: true },
          { id: 'UC15', label: '本地工具', planned: true },
          { id: 'UC16', label: '走进我的屋', planned: true },
        ],
      },
    ],
    links: [
      ['assoc', 'V', 'UC10'], ['assoc', 'V', 'UC11'],
      ['inc', 'UC11', 'UC11a'], ['inc', 'UC11', 'UC11c'],
      ['ext', 'UC11', 'UC11b'], ['ext', 'UC11', 'UC11d'],
      ['ext', 'UC11', 'UC11e'], ['ext', 'UC11', 'UC11f'],
      ['assoc', 'AE', 'UC11'],
    ],
    notes: [
      { anchor: 'UC11', text: '零音频文件：五种合成音色\n+ 程序化混响 + 随机游走旋律' },
      { anchor: 'UC12', text: '规划：生命游戏变体、鸟群、\n呼吸节律、像素沙盒' },
    ],
  },

  {
    name: '03-检索与控制用例图',
    title: '图 4  检索与浏览控制用例图',
    actors: [
      { id: 'V', label: '访客' },
      { id: 'K', label: '键盘', sub: 'Ctrl / ⌘ + K' },
    ],
    packages: [
      {
        id: 'P3',
        name: '检索与浏览控制',
        ucs: [
          { id: 'UC20', label: '全局搜索' },
          { id: 'UC20a', label: '模糊匹配多类对象' },
          { id: 'UC20b', label: '键盘选择与执行' },
          { id: 'UC21', label: '切换板块' },
          { id: 'UC21a', label: '前进/后退' },
          { id: 'UC21b', label: '直达深链接' },
          { id: 'UC22', label: '切换明暗主题' },
          { id: 'UC22a', label: '跟随系统' },
        ],
      },
    ],
    links: [
      ['assoc', 'V', 'UC20'], ['assoc', 'V', 'UC21'], ['assoc', 'V', 'UC22'],
      ['inc', 'UC20', 'UC20a'], ['ext', 'UC20', 'UC20b'],
      ['ext', 'UC21', 'UC21a'], ['ext', 'UC21', 'UC21b'],
      ['ext', 'UC22', 'UC22a'],
      ['assoc', 'K', 'UC20b'],
    ],
    notes: [
      { anchor: 'UC20a', text: '字段优先级档位：\n标题 > 关键词 > 类别 > 副标题' },
    ],
  },

  {
    name: '04-共享服务用例图',
    title: '图 5  共享支撑服务用例图（内部）',
    actors: [{ id: 'B', label: '浏览器', sub: 'Browser' }],
    packages: [
      {
        id: 'S',
        name: '共享支撑服务（内部）',
        ucs: [
          { id: 'S1', label: '音频合成与排程' },
          { id: 'S2', label: '程序化视觉生成' },
          { id: 'S3', label: '本地偏好持久化' },
          { id: 'S4', label: '路由与房间常驻' },
          { id: 'S5', label: '轻提示与音效反馈' },
          { id: 'S6', label: '无障碍与减弱动效' },
          { id: 'S7', label: 'Markdown 解析' },
        ],
      },
    ],
    links: [
      ['assoc', 'B', 'S1'], ['assoc', 'B', 'S2'], ['assoc', 'B', 'S3'], ['assoc', 'B', 'S4'],
      ['assoc', 'B', 'S5'], ['assoc', 'B', 'S6'], ['assoc', 'B', 'S7'],
    ],
    notes: [
      { anchor: 'S1', text: '浏览器策略：音频必须用户手势后\nresume，且 resume() 不保证 settle' },
      { anchor: 'S3', text: '隐私模式下写入会抛错：\n静默降级，不打断用户' },
      { anchor: 'S7', text: '全程 createElement + textContent，\n没有一处 innerHTML' },
    ],
  },

  {
    name: '05-内容维护用例图',
    title: '图 6  内容维护与发布用例图（屋主侧）',
    actors: [
      { id: 'O', label: '屋主', sub: '未白' },
      { id: 'BUILD', label: '构建工具', sub: 'Vite' },
    ],
    packages: [
      {
        id: 'P4',
        name: '内容维护与发布',
        ucs: [
          { id: 'UC30', label: '新增/修改文章' },
          { id: 'UC31', label: '维护项目信息' },
          { id: 'UC32', label: '维护照片与相册' },
          { id: 'UC33', label: '发布动态' },
          { id: 'UC34', label: '维护句子库' },
          { id: 'UC35', label: '维护曲目参数' },
          { id: 'UC36', label: '维护导航站点' },
          { id: 'UC37', label: '管理留言' },
          { id: 'UC38', label: '本地预览调试' },
          { id: 'UC39', label: '执行回归测试' },
          { id: 'UC3A', label: '构建静态产物' },
        ],
      },
    ],
    links: [
      ['assoc', 'O', 'UC30'], ['assoc', 'O', 'UC31'], ['assoc', 'O', 'UC32'],
      ['assoc', 'O', 'UC33'], ['assoc', 'O', 'UC34'], ['assoc', 'O', 'UC35'],
      ['assoc', 'O', 'UC36'], ['assoc', 'O', 'UC37'],
      ['assoc', 'O', 'UC38'], ['assoc', 'O', 'UC39'], ['assoc', 'O', 'UC3A'],
      ['inc', 'UC38', 'BUILD'], ['inc', 'UC3A', 'BUILD'], ['inc', 'UC39', 'UC38'],
    ],
    notes: [
      { anchor: 'UC30', text: '内容与逻辑分离：内容都在 src/data/，\n加内容不改界面代码' },
      { anchor: 'UC39', text: '84 项 CDP 回归测试，\n抓到过 7 个不报错的 bug' },
    ],
  },

  {
    name: '06-规划中-用户与讨论用例图',
    title: '图 7  用户与讨论用例图（规划中）',
    actors: [
      { id: 'V', label: '访客' },
      { id: 'R', label: '注册用户' },
      { id: 'O', label: '屋主' },
      { id: 'AUTH', label: '认证服务', sub: '规划' },
    ],
    packages: [
      {
        id: 'P5',
        name: '用户与讨论（规划中）',
        planned: true,
        ucs: [
          { id: 'UC40', label: '注册账号', planned: true },
          { id: 'UC41', label: '登录/登出', planned: true },
          { id: 'UC42', label: '发表评论', planned: true },
          { id: 'UC43', label: '管理个人资料', planned: true },
          { id: 'UC44', label: '审核/删除评论', planned: true },
        ],
      },
    ],
    links: [
      ['assoc', 'V', 'UC40'], ['assoc', 'V', 'UC41'],
      ['assoc', 'R', 'UC42'], ['assoc', 'R', 'UC43'], ['assoc', 'O', 'UC44'],
      ['inc', 'UC40', 'AUTH'], ['inc', 'UC41', 'AUTH'],
    ],
    notes: [
      { anchor: 'UC42', text: '现状：留言板已按"将来有后端"写好接口，\n接后端时只换实现，界面不改' },
    ],
  },
];

/* ------------------------------------------------------------------
   渲染引擎（在浏览器里执行）
   布局思路：
     1. 用例包横向排开，包内用例纵向排
     2. 每个参与者按它关联的用例的纵向中位线定位——这样连线基本是水平的
     3. 关联线从参与者的手边连到目标包左边缘（同一个包只画一条线，避免扇形发散）
   ------------------------------------------------------------------ */

const RENDER_JS = String.raw`
(() => {
  const D = __DIAGRAM__;
  const S = 2;

  const FONT = '"Microsoft YaHei","PingFang SC",sans-serif';
  const UC_FONT = '15px ' + FONT;
  const ACTOR_FONT = 'bold 15px ' + FONT;
  const PKG_FONT = 'bold 15px ' + FONT;
  const TITLE_FONT = 'bold 21px ' + FONT;
  const NOTE_FONT = '13px ' + FONT;

  const UC_H = 40;
  const GAP_Y = 13;
  const GAP_X = 76;
  const padL = 132;
  const padT = 92;
  const padB = 66;
  const padR = 46;
  const ACTOR_COL = 150;

  const measure = document.createElement('canvas').getContext('2d');
  const textW = (t, f) => { measure.font = f; return measure.measureText(t).width; };

  // ---- 包的尺寸 ----
  const pkgs = D.packages.map((p) => {
    let w = 0;
    for (const u of p.ucs) w = Math.max(w, textW(u.label, UC_FONT));
    w = Math.max(w + 64, 200);
    const h = p.ucs.length * (UC_H + GAP_Y) - GAP_Y + 56;
    return { p, w, h };
  });

  const bodyH = Math.max(...pkgs.map((x) => x.h));
  const totalPkgW = pkgs.reduce((s, x) => s + x.w, 0) + GAP_X * (pkgs.length - 1);
  const notesW = D.notes && D.notes.length ? 246 : 0;

  const W = padL + ACTOR_COL + 84 + totalPkgW + (notesW ? GAP_X + notesW : 0) + padR;
  const H = padT + bodyH + padB;

  // ---- 画布 ----
  document.body.innerHTML = '';
  document.body.style.margin = '0';
  document.body.style.background = '#FBF8F2';
  const cv = document.createElement('canvas');
  cv.width = W * S; cv.height = H * S;
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  document.body.appendChild(cv);
  const ctx = cv.getContext('2d');
  ctx.scale(S, S);

  const INK = '#3A3226', LINE = '#8A7A66', SEAL = '#C0392B';
  const FILL = '#F8F4EC', FILL_PLAN = '#F0F0F0', GREY = '#9A9A9A';

  ctx.fillStyle = '#FBF8F2'; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < W * H * 0.015; i++) {
    ctx.fillStyle = 'rgba(58,50,38,' + (Math.random() * 0.03).toFixed(3) + ')';
    ctx.fillRect(Math.random() * W, Math.random() * H, 1.2, 1.2);
  }

  // 标题
  ctx.font = TITLE_FONT; ctx.fillStyle = INK; ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(D.title, 40, 50);
  ctx.strokeStyle = SEAL; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(40, 64);
  ctx.lineTo(40 + textW(D.title, TITLE_FONT) * 0.36, 64); ctx.stroke();

  // ---- 用例包与用例 ----
  const pos = new Map();          // id -> 位置信息
  const pkgOf = new Map();        // 用例 id -> 包 id
  const pkgX = new Map();         // 包 id -> {x, w, left, right}

  let x = 40 + ACTOR_COL;
  pkgs.forEach(({ p, w, h }) => {
    const planned = !!p.planned;
    const top = padT;
    pkgX.set(p.id, { x, w, left: x, right: x + w, top, bottom: top + h });

    ctx.beginPath(); ctx.roundRect(x, top + 20, w, h, 7);
    ctx.fillStyle = planned ? '#F6F6F6' : '#FFFDF8'; ctx.fill();
    ctx.strokeStyle = planned ? '#C2C2C2' : LINE; ctx.lineWidth = 1.5; ctx.stroke();

    ctx.font = PKG_FONT;
    const nw = textW(p.name, PKG_FONT) + 24;
    ctx.beginPath(); ctx.roundRect(x + 12, top, nw, 26, 5);
    ctx.fillStyle = planned ? '#F6F6F6' : '#FFFDF8'; ctx.fill(); ctx.stroke();
    ctx.fillStyle = planned ? '#808080' : SEAL;
    ctx.fillText(p.name, x + 23, top + 19);

    let uy = top + 20 + 30;
    for (const u of p.ucs) {
      const uw = w - 36, ux = x + 18;
      ctx.beginPath(); ctx.roundRect(ux, uy, uw, UC_H, UC_H / 2);
      ctx.fillStyle = u.planned ? FILL_PLAN : FILL; ctx.fill();
      ctx.strokeStyle = u.planned ? '#C2C2C2' : LINE; ctx.lineWidth = 1.25; ctx.stroke();
      ctx.font = UC_FONT; ctx.fillStyle = u.planned ? '#808080' : INK;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(u.label, ux + uw / 2, uy + UC_H / 2 + 1);

      pos.set(u.id, { kind: 'uc', cx: ux + uw / 2, cy: uy + UC_H / 2, left: ux, right: ux + uw, top: uy, bottom: uy + UC_H });
      pkgOf.set(u.id, p.id);
      uy += UC_H + GAP_Y;
    }
    x += w + GAP_X;
  });

  // ---- include / extend：同包内的短虚线 ----
  // 同一个包里的关联用右侧竖线绕一下，避免和别的线交叉
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  const drawArrow = (fx, fy, tx, ty) => {
    ctx.strokeStyle = '#A08E78'; ctx.lineWidth = 1.2; ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.setLineDash([]);
    const a = Math.atan2(ty - fy, tx - fx);
    ctx.save(); ctx.translate(tx, ty); ctx.rotate(a);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-9, -4); ctx.lineTo(-9, 4);
    ctx.closePath(); ctx.fillStyle = '#A08E78'; ctx.fill(); ctx.restore();
  };
  const label = (mx, my, text) => {
    ctx.font = 'italic 12px ' + FONT;
    const lw = textW(text, 'italic 12px ' + FONT) + 10;
    ctx.fillStyle = '#FBF8F2'; ctx.fillRect(mx - lw / 2, my - 9, lw, 18);
    ctx.fillStyle = '#A08E78'; ctx.textAlign = 'center'; ctx.fillText(text, mx, my + 4);
  };

  for (const [type, from, to] of D.links) {
    if (type === 'assoc') continue;
    const a = pos.get(from), b = pos.get(to);
    if (!a || !b) continue;
    if (b.cy > a.cy) {
      // 目标在下方：从起点底部中点绕到目标顶部
      const px = Math.max(a.right - 26, b.right - 26);
      drawArrow(a.cx, a.bottom, px, a.bottom + 5);
      ctx.strokeStyle = '#A08E78'; ctx.setLineDash([6, 5]);
      ctx.beginPath(); ctx.moveTo(px, a.bottom + 5); ctx.lineTo(px, b.top - 8); ctx.stroke();
      ctx.setLineDash([]);
      drawArrow(px, b.top - 8, b.cx, b.top - 1);
      label(px + 44, (a.bottom + b.top) / 2, type === 'inc' ? '«include»' : '«extend»');
    } else {
      const px = Math.max(a.right - 26, b.right - 26);
      drawArrow(a.cx, a.top, px, a.top - 6);
      ctx.strokeStyle = '#A08E78'; ctx.setLineDash([6, 5]);
      ctx.beginPath(); ctx.moveTo(px, a.top - 6); ctx.lineTo(px, b.bottom + 8); ctx.stroke();
      ctx.setLineDash([]);
      drawArrow(px, b.bottom + 8, b.cx, b.bottom + 1);
      label(px + 44, (a.top + b.bottom) / 2, type === 'inc' ? '«include»' : '«extend»');
    }
  }

  // ---- 参与者：按关联用例的纵向中位线定位 ----
  // 两个坑：
  //   1. 多个参与者可能算出相近的 y，画出来会叠在一起 → 要强制最小间距
  //   2. 名字写在火柴人正下方，最后一个会被底边裁掉 → 名字放左侧
  const actorInfo = new Map();
  for (const act of D.actors) {
    const targets = D.links.filter((l) => l[0] === 'assoc' && l[1] === act.id).map((l) => pos.get(l[2])).filter(Boolean);
    const cy = targets.length
      ? targets.reduce((s, t) => s + t.cy, 0) / targets.length
      : padT + bodyH / 2;
    actorInfo.set(act.id, { ...act, cy });
  }

  // 按 y 排序后向下顺推，保证任意两个参与者至少隔 MIN_ACTOR_GAP。
  // 排序有个副作用：画出来的上下顺序会随数据变。
  // 图的可读性依赖固定的上下顺序，所以这里按"声明顺序"重新排列，
  // 让第一个声明的参与者（访客）永远在最上面。
  const MIN_ACTOR_GAP = 118;
  const ordered = D.actors.map((a) => actorInfo.get(a.id));
  const lowerBound = padT + 30;
  const upperBound = padT + bodyH - 26;
  // 先按声明顺序把 y 排成单调递增，再整体推到合适位置
  ordered.sort((a, b) => a.cy - b.cy);
  // 让声明顺序与纵向顺序一致：按声明顺序重排 y
  const declared = D.actors.map((a) => actorInfo.get(a.id));
  const ys = ordered.map((a) => a.cy);
  declared.forEach((a, i) => { a.cy = ys[i]; });
  let cursor = lowerBound;
  for (const a of declared) {
    a.cy = Math.max(a.cy, cursor);
    cursor = a.cy + MIN_ACTOR_GAP;
  }
  const overflow = cursor - MIN_ACTOR_GAP - upperBound;
  if (overflow > 0) {
    for (let i = declared.length - 1; i >= 0; i--) {
      declared[i].cy -= overflow;
      if (i > 0 && declared[i].cy - declared[i - 1].cy < MIN_ACTOR_GAP) {
        declared[i - 1].cy = declared[i].cy - MIN_ACTOR_GAP;
      }
    }
  }

  const actorX = padL + 42;
  for (const act of D.actors) {
    const cy = actorInfo.get(act.id).cy;
    const planned = !!act.planned;
    const col = planned ? GREY : SEAL;
    ctx.strokeStyle = col; ctx.lineWidth = 1.9;
    // 火柴人
    ctx.beginPath(); ctx.arc(actorX, cy - 30, 9, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(actorX, cy - 21); ctx.lineTo(actorX, cy + 8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(actorX - 15, cy - 10); ctx.lineTo(actorX + 15, cy - 10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(actorX, cy + 8); ctx.lineTo(actorX - 12, cy + 30); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(actorX, cy + 8); ctx.lineTo(actorX + 12, cy + 30); ctx.stroke();

    // 名字放在火柴人左侧，避免下方越界被裁
    ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
    ctx.font = ACTOR_FONT; ctx.fillStyle = planned ? '#8A8A8A' : INK;
    ctx.fillText(act.label, actorX - 20, cy - 2);
    if (act.sub) {
      ctx.font = '11px ' + FONT; ctx.fillStyle = LINE;
      ctx.fillText(act.sub, actorX - 20, cy + 15);
    }
    pos.set(act.id, { kind: 'actor', cx: actorX, cy, right: actorX + 15, left: actorX - 15 });
  }
  void actorInfo;

  // ---- 关联线：参与者 → 目标包左边缘（同包只一条，避免扇形发散） ----
  for (const act of D.actors) {
    const a = pos.get(act.id);
    const byPkg = new Map();
    for (const [type, from, to] of D.links) {
      if (type !== 'assoc' || from !== act.id) continue;
      const t = pos.get(to);
      if (!t) continue;
      const pid = pkgOf.get(to);
      if (!byPkg.has(pid)) byPkg.set(pid, []);
      byPkg.get(pid).push(t);
    }
    for (const [pid, targets] of byPkg) {
      const box = pkgX.get(pid);
      if (!box) continue;
      // 目标纵向中心：多个目标取平均，但夹在包范围内
      const rawY = targets.reduce((s, t) => s + t.cy, 0) / targets.length;
      const y = Math.max(box.top + 30, Math.min(box.bottom - 20, rawY));
      ctx.strokeStyle = '#8A7A66'; ctx.lineWidth = 1.15; ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(a.right, y);
      ctx.lineTo(box.left, y);
      ctx.stroke();
      // 目标端一个小圆点，表明"连到这个包"
      ctx.beginPath(); ctx.arc(box.left, y, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#8A7A66'; ctx.fill();
    }
  }

  // ---- 注释 ----
  if (D.notes && D.notes.length) {
    let ny = padT + 26;
    const nx = x - GAP_X + 26;
    for (const n of D.notes) {
      const lines = n.text.split('\n');
      let wMax = 0;
      for (const ln of lines) wMax = Math.max(wMax, textW(ln, NOTE_FONT));
      const bw = wMax + 26, bh = lines.length * 19 + 20, fold = 11;
      ctx.fillStyle = '#FFF7E4'; ctx.strokeStyle = '#DCB972'; ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(nx, ny); ctx.lineTo(nx + bw - fold, ny); ctx.lineTo(nx + bw, ny + fold);
      ctx.lineTo(nx + bw, ny + bh); ctx.lineTo(nx, ny + bh); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(nx + bw - fold, ny); ctx.lineTo(nx + bw - fold, ny + fold); ctx.lineTo(nx + bw, ny + fold);
      ctx.stroke();
      ctx.font = NOTE_FONT; ctx.fillStyle = '#6B5A3E'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      lines.forEach((ln, i) => ctx.fillText(ln, nx + 13, ny + 23 + i * 19));
      ny += bh + 16;
    }
  }

  // ---- 图例 ----
  const lgY = H - 32;
  let lgX = padL;
  ctx.font = '12px ' + FONT; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.strokeStyle = LINE; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(lgX, lgY - 4); ctx.lineTo(lgX + 28, lgY - 4); ctx.stroke();
  ctx.fillStyle = LINE; ctx.beginPath(); ctx.arc(lgX + 28, lgY - 4, 3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8A7A66'; ctx.fillText('关联（参与者—用例）', lgX + 38, lgY);
  lgX += 190;
  ctx.strokeStyle = '#A08E78'; ctx.setLineDash([6, 5]);
  ctx.beginPath(); ctx.moveTo(lgX, lgY - 4); ctx.lineTo(lgX + 28, lgY - 4); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#8A7A66'; ctx.fillText('«include» / «extend»', lgX + 38, lgY);
  lgX += 176;
  ctx.fillStyle = FILL_PLAN; ctx.strokeStyle = '#C2C2C2';
  ctx.beginPath(); ctx.roundRect(lgX, lgY - 13, 26, 15, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#8A7A66'; ctx.fillText('规划中（尚未实现）', lgX + 34, lgY);

  // 右下角印章
  const size = 30, sx = W - 48, sy = H - 46;
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(-5 * Math.PI / 180);
  ctx.fillStyle = SEAL;
  const r = 4, h = size / 2;
  ctx.beginPath();
  ctx.moveTo(r - h, -h); ctx.arcTo(h, -h, h, h, r); ctx.arcTo(h, h, -h, h, r);
  ctx.arcTo(-h, h, -h, -h, r); ctx.arcTo(-h, -h, h, -h, r); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#FBEAE6'; ctx.font = '14px "KaiTi","STKaiti",serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('未白', 0, 1);
  ctx.restore();

  return { w: W, h: H };
})();
`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = `${process.env.TEMP}\\mmw-usecase-${Date.now()}`;

const chrome = spawn(
  CHROME,
  [
    '--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars',
    `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, 'about:blank',
  ],
  { stdio: 'ignore' },
);

let wsUrl = null;
for (let i = 0; i < 60 && !wsUrl; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    const page = list.find((t) => t.type === 'page' && t.url === 'about:blank') ?? list.find((t) => t.type === 'page');
    wsUrl = page?.webSocketDebuggerUrl ?? null;
  } catch {
    /* 还没起来 */
  }
  if (!wsUrl) await sleep(250);
}
if (!wsUrl) throw new Error('连不上 CDP');

const ws = new WebSocket(wsUrl);
let id = 0;
const pending = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  }
});
await new Promise((r) => ws.addEventListener('open', r));
const send = (method, params = {}) =>
  new Promise((res, rej) => {
    const i = ++id;
    pending.set(i, (m) => (m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result)));
    ws.send(JSON.stringify({ id: i, method, params }));
  });

async function ev(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) {
    throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description ?? ''));
  }
  return r.result?.value;
}

await send('Runtime.enable');
await send('Page.enable');
await send('Page.navigate', { url: `${BASE}?usecase-workspace=${Date.now()}` });
await sleep(2500);
const where = await ev('location.href');
if (!String(where).includes('localhost:5273')) throw new Error('工作台地址不对：' + where);

for (const d of DIAGRAMS) {
  const js = RENDER_JS.replace('__DIAGRAM__', JSON.stringify(d));
  const size = await ev(js);
  if (!size || !size.w) throw new Error(`图 ${d.name} 渲染失败`);
  // 视口必须等于画布尺寸，否则截图只截到视口那一块
  await send('Emulation.setDeviceMetricsOverride', {
    width: size.w, height: size.h, deviceScaleFactor: 1, mobile: false,
  });
  await sleep(300);
  const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  const file = join(OUT, `${d.name}.png`);
  writeFileSync(file, Buffer.from(shot.data, 'base64'));
  console.log(`  ${d.name}  ${size.w}×${size.h}`);
}

console.log(`\n共 ${DIAGRAMS.length} 张，输出在 ${OUT}/`);
ws.close();
chrome.kill();
process.exit(0);
