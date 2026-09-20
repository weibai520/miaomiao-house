/* ===========================================================
   menu.ts —— 命令面板的内容装配
   ---------------------------------------------------------------
   把"房间 / 曲目 / 句子 / 工具 / 导航 / 操作"六类东西
   汇进同一个可搜索列表。这就是妙妙屋比普通个人站"有用"的地方：
   你不用记住东西藏在哪里。
   =========================================================== */

import { quotes } from '@/data/quotes';
import { links } from '@/data/links';
import { tools } from '@/data/tools';
import { tracks } from '@/data/tracks';
import { cycleTheme, toggleFavorite } from '@/core/store';
import type { RouteId, RoomDefinition } from '@/core/router';
import type { Command, CommandKind } from '@/ui/command';
import { openTick } from '@/ui/audio-store';
import { toast } from '@/ui/toast';

export interface MenuDeps {
  /** 全部房间，用来生成"去哪"这一类命令 */
  rooms: readonly RoomDefinition[];
  /** 跳到某个房间 */
  go: (id: RouteId) => void;
  /** 打开命令面板（给"操作"里的自指命令用） */
  openPalette: () => void;
  /** 让正在播放的曲目切到指定 track id */
  playTrack: (trackId: string, navigateToMusic: boolean) => void;
  /** 当前是否正在播放 */
  isPlaying: () => boolean;
  /** 暂停 */
  pause: () => void;
}

export function buildCommands(deps: MenuDeps): Command[] {
  const out: Command[] = [];

  /* ---------------- 操作 ---------------- */
  const actions: Command[] = [
    {
      id: 'act-theme',
      kind: '操作',
      title: '切换主题（自动 / 亮 / 暗）',
      subtitle: '现在的心情',
      icon: '灯',
      keywords: 'theme dark light 深色 浅色 夜间',
      run: () => {
        const next = cycleTheme();
        const label = next === 'auto' ? '跟随系统' : next === 'light' ? '亮' : '暗';
        toast(`主题：${label}`);
      },
    },
    {
      id: 'act-play',
      kind: '操作',
      title: deps.isPlaying() ? '暂停音乐' : '开始演奏',
      subtitle: '音乐厅',
      icon: '音',
      keywords: 'play pause 音乐 播放 暂停',
      run: () => {
        if (deps.isPlaying()) {
          deps.pause();
          toast('停了。');
        } else {
          deps.playTrack('', false);
          toast('开始演奏——合成的声音，没有音频文件。');
        }
      },
    },
    {
      id: 'act-random-quote',
      kind: '操作',
      title: '随机抽一句',
      subtitle: '无说教角',
      icon: '句',
      keywords: 'quote random 名言 随机 句子',
      run: () => {
        const q = quotes[Math.floor(Math.random() * quotes.length)];
        if (q) toast(q.text.length > 42 ? `${q.text.slice(0, 42)}…` : q.text, { duration: 5200 });
      },
    },
    {
      id: 'act-toggle-fav',
      kind: '操作',
      title: '收藏/取消收藏「每日一句」',
      subtitle: '存到本地，不需要登录',
      icon: '星',
      keywords: 'favorite star 收藏',
      run: () => {
        const today = quotes[new Date().getDate() % quotes.length];
        if (!today) return;
        const on = toggleFavorite(today.id);
        toast(on ? '收下了。' : '放回去了。');
      },
    },
    {
      id: 'act-help',
      kind: '操作',
      title: '看看这里都是什么',
      subtitle: '关于妙妙屋',
      icon: '?',
      keywords: 'help about 帮助 说明',
      run: () => {
        openTick(true);
        toast('8 个房间、会自己作曲的音乐厅、38 句有脾气的话、4 个自研游戏。', { duration: 6000 });
      },
    },
  ];
  out.push(...actions);

  /* ---------------- 房间：这是命令面板最核心的一类，不能漏 ----------------
     踩过的坑：一开始只塞了曲目/句子/工具/链接，忘了房间本身，
     结果搜「音」翻不出音乐厅，第一条反而是一个描述里带"音效"的外链站。
     搜索的第一职责是"我能去哪儿"，先满足它。 */
  for (const r of deps.rooms) {
    out.push({
      id: `room-${r.id}`,
      kind: '房间',
      title: r.name,
      subtitle: r.desc,
      icon: r.glyph,
      keywords: `${r.id} ${r.desc} ${r.whisper} 房间 去哪 导航`,
      run: () => {
        deps.go(r.id);
      },
    });
  }

  /* ---------------- 曲目 ---------------- */
  for (const t of tracks) {
    out.push({
      id: `track-${t.id}`,
      kind: '曲目',
      title: t.name,
      subtitle: `${t.mood} · ${t.bpm} BPM`,
      icon: '♪',
      keywords: `${t.scene} ${t.voice} ${t.scale} ${t.mood}`,
      run: () => {
        deps.playTrack(t.id, true);
        toast(`《${t.name}》—— ${t.scene}`);
      },
    });
  }

  /* ---------------- 句子：只放短句，长的留给房间自己展示 ---------------- */
  for (const q of quotes) {
    if (q.text.length > 46) continue;
    out.push({
      id: `quote-${q.id}`,
      kind: '句子',
      title: q.text,
      subtitle: `${q.tone} · ${q.tags.join('/')}`,
      icon: '言',
      keywords: `${q.source ?? ''} ${q.tags.join(' ')} ${q.tone} 名言 句子`,
      run: () => {
        deps.go('quotes');
        window.setTimeout(() => {
          const target = document.querySelector(`[data-quote-id="${q.id}"]`);
          if (target) {
            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
            target.animate(
              [{ background: 'var(--seal-soft)' }, { background: 'transparent' }],
              { duration: 1600, easing: 'cubic-bezier(0.22,1,0.36,1)' },
            );
          } else {
            // 句子在流言墙上才有 data-quote-id；别的视图里就提示一下
            toast(q.text, { duration: 6000 });
          }
        }, 400);
      },
    });
  }

  /* ---------------- 工具 ---------------- */
  for (const t of tools) {
    out.push({
      id: `tool-${t.id}`,
      kind: '工具',
      title: t.name,
      subtitle: t.when,
      icon: t.glyph,
      keywords: `tool 工具 ${t.name}`,
      run: () => {
        deps.go('house-toolbox');
        toast(`${t.name}：${t.when}`);
      },
    });
  }

  /* ---------------- 导航 ---------------- */
  for (const l of links) {
    out.push({
      id: `link-${l.id}`,
      kind: '导航',
      title: l.name,
      subtitle: l.desc,
      icon: l.glyph ?? l.name.slice(0, 1),
      keywords: `${l.tags.join(' ')} ${l.category} ${l.desc} 外部链接 指路牌`,
      run: () => {
        window.open(l.url, '_blank', 'noopener,noreferrer');
      },
    });
  }

  return out;
}

export type { Command, CommandKind };
