/* ===========================================================
   projects.ts —— 项目
   ---------------------------------------------------------------
   每个项目必须写清"为什么做"（why）。写不出 why 的项目，
   本质上只是一个技术演示，那就直说它是演示。
   =========================================================== */

export type ProjectStatus = '在做' | '能用' | '停着' | '只是个实验';

export interface Project {
  id: string;
  name: string;
  status: ProjectStatus;
  /** 它是什么，一两句 */
  what: string;
  /** 为什么做它 —— 这一栏最重要 */
  why: string;
  stack: string[];
  /** 有链接就放，没有就空着 */
  links?: Array<{ label: string; url: string }>;
}

export const projects: readonly Project[] = [
  {
    id: 'p-miaomiao',
    name: '妙妙屋（这个站）',
    status: '在做',
    what:
      '这个网站本身。纯静态，没有后端，没有 UI 框架，没有音频文件。' +
      '文章、照片、动态、留言、导航这些基础板块都有，另外挂着一个会自己作曲的音乐厅。',
    why:
      '想要一个自己的地方，而不是一个"个人主页模板"。所以选了几个别人不太会选的取舍：' +
      '不引 UI 框架、声音全部现场合成、动效只为了表达状态而不是为了好看。',
    stack: ['Vite', 'TypeScript', '原生 DOM', 'Canvas', 'Web Audio'],
    links: [{ label: '源码结构说明', url: '#/about' }],
  },
  {
    id: 'p-audio',
    name: 'Web Audio 生成式音乐引擎',
    status: '能用',
    what:
      '五种合成音色（拨弦、风铃、钟、木鱼、流水）+ 调和弦进行 + 随机游走旋律 + ' +
      '程序化混响。压缩后不到 8KB，零音频文件。',
    why:
      '想验证一件事：不存音频文件，光靠算，能不能做出"能一直听下去"的音乐。' +
      '结论是可以，但前提是旋律要有约束（游走 + 落点），不能纯随机。',
    stack: ['Web Audio API', 'TypeScript'],
    links: [{ label: '打开音乐厅', url: '#/house-music' }],
  },
  {
    id: 'p-markdown',
    name: '极小的 Markdown 解析器',
    status: '能用',
    what:
      '支持标题、列表、引用、代码块、表格和四种行内语法。全程用 createElement 构造 DOM，' +
      '没有一处 innerHTML。',
    why:
      '引 marked 要多出几十 KB 和一堆配置面，而这里只需要五种语法。' +
      '自己写的另一个好处是能顺手给标题加锚点，目录和章节跳转直接就有了。',
    stack: ['TypeScript', 'DOM'],
  },
  {
    id: 'p-verify',
    name: '无头浏览器回归测试',
    status: '能用',
    what:
      '一个用 Chrome DevTools Protocol 驱动的脚本，把关键路径真跑一遍：' +
      '启动、菜单、搜索排序、播放器排程、房间常驻、主题令牌、本地持久化。',
    why:
      '因为没有 UI 框架，没有任何编译期保护我"这个按钮点了还有没有反应"。' +
      '而且它抓到过三个真 bug——其中两个（动画盖住 display、房间被销毁）都不报错，' +
      '只有断言"同一时刻只有一个房间可见"才能发现。',
    stack: ['Node.js', 'CDP', 'WebSocket'],
  },
  {
    id: 'p-windchime',
    name: '弹性绳风铃',
    status: '停着',
    what: '质点-弹簧物理做的风铃：可拖拽摆锤，有风力和重力，铃舌碰撞会真的响。',
    why:
      '为了搞清楚"交互的物理感"到底从哪来。目前的答案：来自阻尼和碰撞的时机，' +
      '而不是来自看起来复杂的公式。还在调，暂时没挂到站点里。',
    stack: ['Canvas', '物理模拟'],
  },
];

/** 各种状态各有多少个，给页面顶部做统计 */
export function projectStats(): Array<{ status: ProjectStatus; count: number }> {
  const order: ProjectStatus[] = ['在做', '能用', '停着', '只是个实验'];
  return order
    .map((status) => ({ status, count: projects.filter((p) => p.status === status).length }))
    .filter((x) => x.count > 0);
}
