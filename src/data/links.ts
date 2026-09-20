/* ===========================================================
   links.ts —— 指路牌的站点库
   原则：精选，不堆量。每个站都要能回答"我什么时候会想点它"。
   desc 必须写具体用途，不许写"很好用的网站"这种废话。
   =========================================================== */

export type LinkCategory =
  | '开发'
  | 'GitHub'
  | 'AI'
  | '文档速查'
  | '设计与素材'
  | '学习'
  | '工具'
  | '影音'
  | '阅读';

export interface LinkItem {
  id: string;
  name: string;
  url: string;
  /** 一句话说明用途 —— 这是这个导航站最值钱的部分 */
  desc: string;
  tags: string[];
  category: LinkCategory;
  /** 展示用的单字图标；不写就用名字第一个字 */
  glyph?: string;
}

export const LINK_CATEGORIES: readonly LinkCategory[] = [
  '开发',
  'GitHub',
  'AI',
  '文档速查',
  '设计与素材',
  '学习',
  '工具',
  '影音',
  '阅读',
];

export const links: readonly LinkItem[] = [
  /* ---------------- AI ----------------
     2026-09 补的一整类。原来八类里一个 AI 工具都没有，
     但这一类现在已经是"每天都会点开"的东西了，缺着不合理。

     这一类的 desc 回答的是**什么时候用哪一个** ——
     全是 AI 助手的时候，"它是什么"没有区分度，
     "什么时候该找它"才有。 */
  {
    id: 'l-ai-doubao',
    name: '豆包',
    url: 'https://www.doubao.com/',
    desc: '写中文的东西先找它。国内的，直接打开就能用，不用账号折腾。',
    tags: ['对话', '中文'],
    category: 'AI',
    glyph: '豆',
  },
  {
    id: 'l-ai-claude',
    name: 'Claude',
    url: 'https://claude.ai/',
    desc: '长文和代码。要它先读完一整篇再回答的时候用它 —— 上下文给得住。',
    tags: ['对话', '长文本', '代码'],
    category: 'AI',
    glyph: 'C',
  },
  {
    id: 'l-ai-gemini',
    name: 'Gemini',
    url: 'https://gemini.google.com/',
    desc: '能读图。截图里有字、有表格的时候丢给它，比手打快得多。',
    tags: ['对话', '多模态'],
    category: 'AI',
    glyph: 'G',
  },
  {
    id: 'l-ai-ollama',
    name: 'Ollama',
    url: 'https://ollama.com/',
    desc: '在自己电脑上跑模型，数据不出本机 —— 和这个站的规矩一样。',
    tags: ['本地', '隐私'],
    category: 'AI',
    glyph: '本',
  },
  {
    id: 'l-ai-modelscope',
    name: 'ModelScope 魔搭',
    url: 'https://www.modelscope.cn/',
    desc: '国内的开源模型社区。想找一个能下载下来自己跑的中文模型，从这儿找。',
    tags: ['开源', '模型'],
    category: 'AI',
    glyph: '模',
  },
  {
    id: 'l-ai-analysis',
    name: 'Artificial Analysis',
    url: 'https://artificialanalysis.ai/',
    desc: '模型能力排行。冒出一个没听过的新模型时，先看它和谁一档，再决定要不要试。',
    tags: ['排行', '选型'],
    category: 'AI',
    glyph: '榜',
  },
  {
    id: 'l-ai-aistudio',
    name: 'Google AI Studio',
    url: 'https://aistudio.google.com/',
    desc: '想自己搭个小工具、或者试还没正式发布的模型时来这儿，不用先写前端。',
    tags: ['开发', '试验'],
    category: 'AI',
    glyph: '试',
  },
  {
    id: 'l-ai-stitch',
    name: 'Google Stitch',
    url: 'https://stitch.withgoogle.com/',
    desc: '用一句话或一张图生成界面，还能导出代码。做原型、不想从空白画布开始时。',
    tags: ['设计', '生成'],
    category: 'AI',
    glyph: '界',
  },

  /* ---------------- 工具 · 图片 ----------------
     这一组是特意补的：站里照片墙还空着、插图相册也等着放图，
     而"把图弄成想要的样子"这件事会反复用到。
     优先收了**在浏览器本地处理、不上传**的那几个 —— 和这个站
     "数据不出本机"的调子一致。 */
  {
    id: 'l-tool-oneimage',
    name: 'OneImage',
    url: 'https://oneimage.co/',
    desc: '压缩、裁剪、转格式，全在浏览器里做完再下载，图片不上传。处理私人照片时用它。',
    tags: ['图片', '本地', '隐私'],
    category: '工具',
    glyph: '图',
  },
  {
    id: 'l-tool-koukoutu',
    name: '抠抠图',
    url: 'https://www.koukoutu.com/',
    desc: '一键去背景，出透明 PNG。做头像、做贴纸的时候用。',
    tags: ['图片', '抠图'],
    category: '工具',
    glyph: '抠',
  },
  {
    id: 'l-tool-phototool',
    name: '在线图像工具箱',
    url: 'https://phototool.cn/',
    desc: '格式转换和批量压缩。一堆截图要一次处理完的时候，比一张张来省事。',
    tags: ['图片', '批量'],
    category: '工具',
    glyph: '批',
  },
  {
    id: 'l-tool-saucenao',
    name: 'SauceNAO',
    url: 'https://saucenao.com/',
    desc: '以图搜图，专门找动漫插画的出处。存了一张喜欢的图却不知道哪来的，丢进去。',
    tags: ['图片', '找源'],
    category: '工具',
    glyph: '源',
  },
  {
    id: 'l-tool-ustc',
    name: '中科大测速',
    url: 'https://test.ustc.edu.cn/',
    desc: '测带宽和延迟。下载大文件慢的时候，先分清是网的问题还是对方服务器的问题。',
    tags: ['网络', '测速'],
    category: '工具',
    glyph: '速',
  },
  {
    id: 'l-tool-itdog',
    name: 'ITDOG',
    url: 'https://www.itdog.cn/',
    desc: 'Ping、路由追踪、网站测速。自己的站访问慢，用它一段一段定位卡在哪。',
    tags: ['网络', '排查'],
    category: '工具',
    glyph: '诊',
  },

  /* ---------------- 设计与素材 · 补 ----------------
     原来这一类只有 5 条，而"想找个现成的组件/看看别人怎么做"
     是写前端时最高频的动作之一。 */
  {
    id: 'l-design-shadcn',
    name: 'shadcn/ui',
    url: 'https://ui.shadcn.com/',
    desc: '组件代码直接复制进项目，不是装一个包。要"能改的现成组件"时用它。',
    tags: ['组件', 'React'],
    category: '设计与素材',
    glyph: '块',
  },
  {
    id: 'l-design-uiverse',
    name: 'Uiverse',
    url: 'https://uiverse.io/',
    desc: '社区贡献的开源 UI 元素。想要一个按钮或卡片的具体写法，按标签翻。',
    tags: ['组件', 'CSS'],
    category: '设计与素材',
    glyph: '件',
  },
  {
    id: 'l-design-magicui',
    name: 'Magic UI',
    url: 'https://magicui.design/',
    desc: '动效组件库，复制即用。知道想要某个动画效果、但不想从零写的时候。',
    tags: ['动效', '组件'],
    category: '设计与素材',
    glyph: '动',
  },
  {
    id: 'l-design-mobbin',
    name: 'Mobbin',
    url: 'https://mobbin.com/',
    desc: 'App 界面截图库。想看某个交互别人是怎么做的，按功能搜，别凭想象设计。',
    tags: ['参考', '移动端'],
    category: '设计与素材',
    glyph: '参',
  },
  {
    id: 'l-design-awwwards',
    name: 'Awwwards',
    url: 'https://www.awwwards.com/',
    desc: '网页设计评选。找灵感、看这一阵大家在做什么的时候翻一翻。',
    tags: ['参考', '灵感'],
    category: '设计与素材',
    glyph: '赏',
  },  /* ---------------- GitHub ----------------
     为什么单独给 GitHub 一类：
     GitHub 上的东西和普通网站不是一回事 —— 它是一个**项目仓库**，
     点进去往往是"读源码、看 README、翻 issue"，而不是"读一篇文章"。
     混在"开发"里会让人以为都是查文档的地方。

     这一类的 desc 全部回答"什么时候会想点它"，
     而不是"它是什么" —— 后者看名字就知道了。 */
  {
    id: 'l-gh-trending',
    name: 'GitHub Trending',
    url: 'https://github.com/trending',
    desc: '不知道今天该看点什么时候，打开它。这是"别人都在写什么"的实时答案。',
    tags: ['趋势', '发现'],
    category: 'GitHub',
    glyph: '热',
  },
  {
    id: 'l-gh-hellogithub',
    name: 'HelloGitHub',
    url: 'https://github.com/521xueweihan/HelloGitHub',
    desc: '中文的开源项目月刊。适合周末翻一期，找那种"原来还能这么做"的灵感。',
    tags: ['中文', '月刊', '发现'],
    category: 'GitHub',
    glyph: '月',
  },
  {
    id: 'l-gh-daily',
    name: 'GitHubDaily',
    url: 'https://github.com/GitHubDaily/GitHubDaily',
    desc: '每天分享一个有趣的项目。刷起来很轻松，也容易一口气翻掉一小时。',
    tags: ['中文', '发现'],
    category: 'GitHub',
    glyph: '日',
  },
  {
    id: 'l-gh-byox',
    name: 'Build Your Own X',
    url: 'https://github.com/codecrafters-io/build-your-own-x',
    desc: '从零手写数据库、编译器、操作系统……想搞懂某个东西到底怎么转起来的时候来这。',
    tags: ['教程', '原理'],
    category: 'GitHub',
    glyph: '造',
  },
  {
    id: 'l-gh-books',
    name: 'free-programming-books',
    url: 'https://github.com/EbookFoundation/free-programming-books',
    desc: '免费编程书的书单，按语言和主题分好了。想系统补一门课时，先来这儿挑一本。',
    tags: ['书单', '学习'],
    category: 'GitHub',
    glyph: '书',
  },
  {
    id: 'l-gh-roadmap',
    name: 'developer-roadmap',
    url: 'https://github.com/kamranahmedse/developer-roadmap',
    desc: '前端/后端/运维的路线图。学乱了、或者不知道该学什么的时候看一眼，能定位自己站在哪。',
    tags: ['路线图', '学习'],
    category: 'GitHub',
    glyph: '路',
  },
  {
    id: 'l-gh-readme-stats',
    name: 'GitHub Readme Stats',
    url: 'https://github.com/anuraghazra/github-readme-stats',
    desc: '给自己的 README 加一张统计卡片。想装修 GitHub 主页时，这是第一个想到的。',
    tags: ['主页', '装修'],
    category: 'GitHub',
    glyph: '卡',
  },
  {
    id: 'l-gh-shields',
    name: 'Shields.io',
    url: 'https://github.com/badges/shields',
    desc: 'README 上那些小徽章（构建状态、版本号、下载量）都是它生成的。拼一个贴上就行。',
    tags: ['徽章', 'README'],
    category: 'GitHub',
    glyph: '徽',
  },
  {
    id: 'l-gh-gitignore',
    name: 'github/gitignore',
    url: 'https://github.com/github/gitignore',
    desc: '各种语言和框架的 .gitignore 模板。新建仓库懒得自己列的时候，直接抄一份。',
    tags: ['模板', 'git'],
    category: 'GitHub',
    glyph: '忽',
  },
  {
    id: 'l-gh-star-history',
    name: 'Star History',
    url: 'https://github.com/star-history/star-history',
    desc: '看一个项目的 star 曲线。判断它是在往上走还是已经没人管了 —— 这比看 star 总数准得多。',
    tags: ['选型', '判断'],
    category: 'GitHub',
    glyph: '线',
  },

  /* ---------------- 开发 ---------------- */
  {
    id: 'l-mdn',
    name: 'MDN Web Docs',
    url: 'https://developer.mozilla.org/zh-CN/',
    desc: 'HTML/CSS/JS 的标准答案。查 API 行为、浏览器兼容性，第一个该打开的地方。',
    tags: ['前端', '标准', 'API'],
    category: '开发',
    glyph: 'M',
  },
  {
    id: 'l-can-i-use',
    name: 'Can I use',
    url: 'https://caniuse.com/',
    desc: '某个 CSS/JS 特性能不能用。动手写之前先查，省掉一次返工。',
    tags: ['兼容性', '前端'],
    category: '开发',
    glyph: '兼',
  },
  {
    id: 'l-vite',
    name: 'Vite',
    url: 'https://cn.vitejs.dev/',
    desc: '本项目用的构建工具。查配置项和插件写法。',
    tags: ['构建', '工具链'],
    category: '开发',
    glyph: 'V',
  },
  {
    id: 'l-ts-handbook',
    name: 'TypeScript 手册',
    url: 'https://www.typescriptlang.org/docs/handbook/intro.html',
    desc: '类型体操之前先把手册读完一遍，多数"高级技巧"其实手册里都有。',
    tags: ['TypeScript', '类型'],
    category: '开发',
    glyph: 'T',
  },
  {
    id: 'l-regex101',
    name: 'RegExr / regex101',
    url: 'https://regex101.com/',
    desc: '正则实时高亮 + 逐段解释。写复杂正则别硬猜。',
    tags: ['正则', '调试'],
    category: '开发',
    glyph: '.*',
  },
  {
    id: 'l-codepen',
    name: 'CodePen',
    url: 'https://codepen.io/',
    desc: '随手验证一个 CSS 想法，不用建项目。找动效灵感也在这里。',
    tags: ['沙盒', 'CSS', '灵感'],
    category: '开发',
    glyph: 'P',
  },
  {
    id: 'l-github',
    name: 'GitHub',
    url: 'https://github.com/',
    desc: '找轮子之前先想清楚要不要自己写；找答案时善用 code search。',
    tags: ['代码', '开源'],
    category: '开发',
    glyph: 'G',
  },

  /* ---------------- 文档速查 ---------------- */
  {
    id: 'l-devhints',
    name: 'DevHints 速查表',
    url: 'https://devhints.io/',
    desc: '一页纸的语法速查。忘了 bash/vim/regex 语法时比搜索快。',
    tags: ['速查', '备忘'],
    category: '文档速查',
    glyph: '速',
  },
  {
    id: 'l-git-cheatsheet',
    name: 'Git 速查（GitHub）',
    url: 'https://training.github.com/downloads/zh_CN/github-git-cheat-sheet/',
    desc: '中文 Git 命令速查。救急用，不用翻文档。',
    tags: ['Git', '速查'],
    category: '文档速查',
    glyph: 'Git',
  },
  {
    id: 'l-devdocs',
    name: 'DevDocs',
    url: 'https://devdocs.io/',
    desc: '把几十种语言的文档合成一个界面，支持离线，查询速度极快。',
    tags: ['文档', '离线', '聚合'],
    category: '文档速查',
    glyph: 'D',
  },

  /* ---------------- 设计与素材 ---------------- */
  {
    id: 'l-coolors',
    name: 'Coolors',
    url: 'https://coolors.co/',
    desc: '配色方案生成与对比度检查。定色板时用它，别凭感觉调。',
    tags: ['配色', '设计'],
    category: '设计与素材',
    glyph: '色',
  },
  {
    id: 'l-realtime-colors',
    name: 'Realtime Colors',
    url: 'https://www.realtimecolors.com/',
    desc: '在真实页面布局上试字体和配色，避免"色板好看但落地难看"。',
    tags: ['配色', '字体', '预览'],
    category: '设计与素材',
    glyph: 'R',
  },
  {
    id: 'l-google-fonts',
    name: 'Google Fonts',
    url: 'https://fonts.google.com/',
    desc: '免费字体。注意中文字体体积大，优先用系统字体栈。',
    tags: ['字体'],
    category: '设计与素材',
    glyph: '字',
  },
  {
    id: 'l-unsplash',
    name: 'Unsplash',
    url: 'https://unsplash.com/',
    desc: '可商用免费照片。做占位图和背景图用。',
    tags: ['图片', '免费'],
    category: '设计与素材',
    glyph: 'U',
  },
  {
    id: 'l-heroicons',
    name: 'Iconify',
    url: 'https://icon-sets.iconify.design/',
    desc: '几十万图标的统一搜索。本项目的原则是手写内联 SVG，但找参考用它。',
    tags: ['图标', 'SVG'],
    category: '设计与素材',
    glyph: '图',
  },

  /* ---------------- 学习 ---------------- */
  {
    id: 'l-marxists',
    name: '中文马克思主义文库',
    url: 'https://www.marxists.org/chinese/',
    desc: '原著在线全文。引用之前先读上下文，别拿语录当结论。',
    tags: ['理论', '原著'],
    category: '学习',
    glyph: '马',
  },
  {
    id: 'l-wikipedia',
    name: '维基百科',
    url: 'https://zh.wikipedia.org/',
    desc: '查概念的第一站。注意它的参考文献往往比正文更有用。',
    tags: ['百科'],
    category: '学习',
    glyph: '维',
  },
  {
    id: 'l-sep',
    name: '斯坦福哲学百科',
    url: 'https://plato.stanford.edu/',
    desc: '某个哲学概念想认真了解时的入口。英文，但条目质量极高。',
    tags: ['哲学', '英文'],
    category: '学习',
    glyph: '哲',
  },
  {
    id: 'l-bilibili',
    name: '哔哩哔哩',
    url: 'https://www.bilibili.com/',
    desc: '看教程、看别人怎么做东西。搜索时加上"源码"关键词，效率翻倍。',
    tags: ['视频', '教程'],
    category: '学习',
    glyph: 'B',
  },

  /* ---------------- 工具 ---------------- */
  {
    id: 'l-squoosh',
    name: 'Squoosh',
    url: 'https://squoosh.app/',
    desc: '图片压缩，本地在浏览器里跑，不上传服务器。比在线压缩站安心。',
    tags: ['图片', '压缩', '隐私'],
    category: '工具',
    glyph: 'S',
  },
  {
    id: 'l-tinypng',
    name: 'TinyPNG',
    url: 'https://tinypng.com/',
    desc: 'PNG/JPG 批量压缩。压完记得肉眼比对一次，别压糊了。',
    tags: ['图片', '压缩'],
    category: '工具',
    glyph: 'T',
  },
  {
    id: 'l-excalidraw',
    name: 'Excalidraw',
    url: 'https://excalidraw.com/',
    desc: '手绘风白板。画架构图和思路图最快，不用登录。',
    tags: ['白板', '画图'],
    category: '工具',
    glyph: 'E',
  },
  {
    id: 'l-carbon',
    name: 'Carbon',
    url: 'https://carbon.now.sh/',
    desc: '把一段代码生成好看的图片，发文章和动态时用。',
    tags: ['代码截图'],
    category: '工具',
    glyph: 'C',
  },
  {
    id: 'l-jsoncrack',
    name: 'JSON Crack',
    url: 'https://jsoncrack.com/',
    desc: '把 JSON 变成可交互的图。结构复杂的接口数据用它看最清楚。',
    tags: ['JSON', '可视化'],
    category: '工具',
    glyph: '{}',
  },

  /* ---------------- 影音 ---------------- */
  {
    id: 'l-mikutap',
    name: 'Mikutap',
    url: 'https://aidn.jp/mikutap/',
    desc: '点哪响哪的初音交互玩具。想找"零门槛快乐"的交互参考就看它。',
    tags: ['交互', '音乐', '灵感'],
    category: '影音',
    glyph: 'M',
  },
  {
    id: 'l-freesound',
    name: 'Freesound',
    url: 'https://freesound.org/',
    desc: '免费音效库，注意逐条核对授权。本项目坚持全部合成，所以只作参考。',
    tags: ['音效', '素材'],
    category: '影音',
    glyph: '音',
  },
  {
    id: 'l-radio-garden',
    name: 'Radio Garden',
    url: 'https://radio.garden/',
    desc: '转地球听全世界的电台。写代码时的背景音，比歌单有意思。',
    tags: ['电台', '世界'],
    category: '影音',
    glyph: 'R',
  },

  /* ---------------- 阅读 ---------------- */
  {
    id: 'l-neatnik',
    name: 'Neatnik',
    url: 'https://neatnik.net/',
    desc: '一些极简的小玩具和文本工具，风格上是同类项目的邻居。',
    tags: ['小工具', '极简'],
    category: '阅读',
    glyph: 'N',
  },
  {
    id: 'l-zhihu',
    name: '知乎',
    url: 'https://www.zhihu.com/',
    desc: '当搜索用可以，当结论用不行。看回答先看它有没有给依据。',
    tags: ['问答'],
    category: '阅读',
    glyph: '知',
  },
];

export function linksByCategory(category: LinkCategory | null): LinkItem[] {
  if (!category) return [...links];
  return links.filter((l) => l.category === category);
}

/** 各分类的条目数 */
export function categoryCounts(): Array<{ category: LinkCategory; count: number }> {
  return LINK_CATEGORIES.map((category) => ({
    category,
    count: links.filter((l) => l.category === category).length,
  })).filter((x) => x.count > 0);
}
