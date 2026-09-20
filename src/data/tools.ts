/* ===========================================================
   tools.ts —— 工具箱清单
   全部纯前端、数据不出本机。每个工具必须写清"什么时候用得上"，
   否则它就不该出现在这个列表里。
   =========================================================== */

export type ToolId =
  | 'json'
  | 'base64'
  | 'url'
  | 'timestamp'
  | 'color'
  | 'text'
  | 'regex'
  | 'password'
  | 'hash';

export interface ToolSpec {
  id: ToolId;
  name: string;
  /** 什么时候用得上 —— 一句话，必须具体 */
  when: string;
  glyph: string;
}

export const tools: readonly ToolSpec[] = [
  {
    id: 'json',
    name: 'JSON 格式化',
    when: '接口返回一大坨压缩过的 JSON，你需要看清它的结构时。',
    glyph: '{}',
  },
  {
    id: 'base64',
    name: 'Base64 编解码',
    when: '要把一小段文字塞进 URL 或配置里，或者反过来解读一段乱码时。',
    glyph: '64',
  },
  {
    id: 'url',
    name: 'URL 编解码',
    when: '链接里的中文和空格变成 %E4%B8%AD 这种样子，想看回原文时。',
    glyph: '%',
  },
  {
    id: 'timestamp',
    name: '时间戳转换',
    when: '日志里只有 1724659200 这种数字，你想知道那是几号几点时。',
    glyph: '⏱',
  },
  {
    id: 'color',
    name: '颜色转换',
    when: '设计稿给的是 #c0392b，而代码里需要 rgb() 或 hsl() 时。',
    glyph: '色',
  },
  {
    id: 'text',
    name: '文本统计',
    when: '要数一段文字有多少字、多少行、有多少重复行时。',
    glyph: '字',
  },
  {
    id: 'regex',
    name: '正则测试',
    when: '写了一条正则但不确定它到底会匹配到什么，想当场试时。',
    glyph: '.*',
  },
  {
    id: 'password',
    name: '随机密码',
    when: '注册一个不想动脑的站，需要一个不重复的密码时。',
    glyph: '钥',
  },
  {
    id: 'hash',
    name: '文本哈希',
    when: '想给一段文字算个短指纹，用来比对两段内容是否相同时。',
    glyph: '#',
  },
];

export function toolById(id: string): ToolSpec | undefined {
  return tools.find((t) => t.id === id);
}
