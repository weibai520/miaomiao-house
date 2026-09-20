/* ===========================================================
   markdown.ts —— 极小的 Markdown 子集解析器
   ---------------------------------------------------------------
   为什么自己写而不用 marked / markdown-it：
   1. 只需要五种语法，引一个库反而要处理它的全部配置面
   2. 安全 —— 这里全程用 createElement 和 textContent 构造 DOM，
      从来没有 innerHTML，所以哪怕文章里写了 <script> 也只是文字
   3. 能顺手给标题加 id 和锚点，做章节跳转和目录

   支持的语法见 data/posts.ts 顶部的说明。
   =========================================================== */

import { el } from '@/core/dom';

export interface MarkdownResult {
  /** 文章正文容器 */
  body: HTMLElement;
  /** 提取出来的标题，供目录使用 */
  headings: Array<{ id: string; text: string; level: 2 | 3 }>;
}

/** 把标题文字转成可用的锚点 id，中文也保留（浏览器能处理） */
function slugify(text: string, used: Set<string>): string {
  const base =
    text
      .trim()
      .toLowerCase()
      .replace(/[\s]+/g, '-')
      .replace(/[^\p{L}\p{N}-]/gu, '')
      .slice(0, 48) || 'section';
  let id = base;
  let n = 2;
  while (used.has(id)) {
    id = `${base}-${n}`;
    n++;
  }
  used.add(id);
  return id;
}

/* ------------------------------------------------------------------
   行内解析：**粗体**、`代码`、[文字](链接)
   全程用文本节点和元素构造，不用 innerHTML。
   ------------------------------------------------------------------ */

const INLINE_PATTERN = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\)|https?:\/\/[^\s<>()]+)/g;

function appendInline(parent: Node, text: string): void {
  let last = 0;
  for (const match of text.matchAll(INLINE_PATTERN)) {
    const token = match[0];
    const index = match.index ?? 0;
    if (index > last) parent.appendChild(document.createTextNode(text.slice(last, index)));

    if (token.startsWith('**') && token.endsWith('**')) {
      parent.appendChild(el('strong', null, token.slice(2, -2)));
    } else if (token.startsWith('`')) {
      parent.appendChild(el('code', null, token.slice(1, -1)));
    } else if (token.startsWith('[')) {
      const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (m) {
        parent.appendChild(
          el(
            'a',
            { href: m[2], target: '_blank', rel: 'noopener noreferrer' },
            m[1] ?? '',
          ),
        );
      } else {
        parent.appendChild(document.createTextNode(token));
      }
    } else {
      // 裸链接：显示成短一点的样子，但 href 用完整的
      parent.appendChild(
        el('a', { href: token, target: '_blank', rel: 'noopener noreferrer' }, token),
      );
    }
    last = index + token.length;
  }
  if (last < text.length) parent.appendChild(document.createTextNode(text.slice(last)));
}

/** 生成一个段落（或引用块里的段落） */
function makeParagraph(lines: string[]): HTMLElement {
  const p = el('p');
  appendInline(p, lines.join(' '));
  return p;
}

export function renderMarkdown(source: string): MarkdownResult {
  const body = el('div', { class: 'article__body' });
  const headings: MarkdownResult['headings'] = [];
  const usedIds = new Set<string>();

  const lines = source.replace(/\r\n/g, '\n').split('\n');
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? '';

    // 空行
    if (line.trim() === '') {
      i++;
      continue;
    }

    // 代码块
    if (line.trimStart().startsWith('```')) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !(lines[i] ?? '').trimStart().startsWith('```')) {
        codeLines.push(lines[i] ?? '');
        i++;
      }
      i++; // 跳过结束的 ```
      const pre = el('pre');
      pre.appendChild(el('code', null, codeLines.join('\n')));
      body.appendChild(pre);
      continue;
    }

    // 分隔线
    if (/^\s*---+\s*$/.test(line)) {
      body.appendChild(el('hr'));
      i++;
      continue;
    }

    // 标题
    const headingMatch = /^(#{2,3})\s+(.*)$/.exec(line);
    if (headingMatch) {
      const level = (headingMatch[1] ?? '').length === 2 ? 2 : 3;
      const text = (headingMatch[2] ?? '').trim();
      const id = slugify(text, usedIds);
      const node = el(level === 2 ? 'h2' : 'h3', { id });
      appendInline(node, text);
      body.appendChild(node);
      headings.push({ id, text, level: level as 2 | 3 });
      i++;
      continue;
    }

    // 表格：连续两行都以 | 开头，且第二行是分隔行
    if (line.trimStart().startsWith('|')) {
      const block: string[] = [];
      while (i < lines.length && (lines[i] ?? '').trimStart().startsWith('|')) {
        block.push((lines[i] ?? '').trim());
        i++;
      }
      if (block.length >= 2 && /^\|[\s:|-]+\|$/.test(block[1] ?? '')) {
        const table = el('table');
        const thead = el('thead');
        const headRow = el('tr');
        for (const cell of splitRow(block[0] ?? '')) {
          const th = el('th');
          appendInline(th, cell);
          headRow.appendChild(th);
        }
        thead.appendChild(headRow);
        table.appendChild(thead);

        const tbody = el('tbody');
        for (const row of block.slice(2)) {
          const tr = el('tr');
          for (const cell of splitRow(row)) {
            const td = el('td');
            appendInline(td, cell);
            tr.appendChild(td);
          }
          tbody.appendChild(tr);
        }
        table.appendChild(tbody);
        body.appendChild(table);
      } else {
        // 不是表格就退回普通段落，别把内容吃掉
        body.appendChild(makeParagraph(block));
      }
      continue;
    }

    // 引用
    if (line.trimStart().startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && (lines[i] ?? '').trimStart().startsWith('>')) {
        quoteLines.push((lines[i] ?? '').replace(/^\s*>\s?/, ''));
        i++;
      }
      const bq = el('blockquote');
      bq.appendChild(makeParagraph(quoteLines));
      body.appendChild(bq);
      continue;
    }

    // 无序列表
    if (/^\s*[-*]\s+/.test(line)) {
      const list = el('ul');
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i] ?? '')) {
        const itemText = (lines[i] ?? '').replace(/^\s*[-*]\s+/, '');
        const li = el('li');
        appendInline(li, itemText);
        list.appendChild(li);
        i++;
      }
      body.appendChild(list);
      continue;
    }

    // 有序列表
    if (/^\s*\d+\.\s+/.test(line)) {
      const list = el('ol');
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i] ?? '')) {
        const itemText = (lines[i] ?? '').replace(/^\s*\d+\.\s+/, '');
        const li = el('li');
        appendInline(li, itemText);
        list.appendChild(li);
        i++;
      }
      body.appendChild(list);
      continue;
    }

    // 普通段落：连续非空行合成一段
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i] ?? '';
      if (
        cur.trim() === '' ||
        cur.trimStart().startsWith('```') ||
        /^#{2,3}\s/.test(cur) ||
        /^\s*[-*]\s+/.test(cur) ||
        /^\s*\d+\.\s+/.test(cur) ||
        cur.trimStart().startsWith('>') ||
        cur.trimStart().startsWith('|') ||
        /^\s*---+\s*$/.test(cur)
      ) {
        break;
      }
      paraLines.push(cur.trim());
      i++;
    }
    if (paraLines.length > 0) body.appendChild(makeParagraph(paraLines));
  }

  return { body, headings };
}

/** 把 | a | b | 拆成 ['a','b'] */
function splitRow(row: string): string[] {
  return row
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}
