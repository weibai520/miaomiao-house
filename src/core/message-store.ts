/* ===========================================================
   message-store.ts —— 留言的存储层
   ---------------------------------------------------------------
   现在只有 localStorage 实现，但接口是按"以后会换后端"设计的。
   界面只认这个接口，换实现的时候界面一行都不用改。

   接后端时要做的只有两件事：
   1. 写一个 remoteStore 实现同样的接口
   2. 改下面 store 的导出条件
   =========================================================== */

import { load, save } from '@/core/store';

export interface Message {
  id: string;
  name: string;
  text: string;
  /** 毫秒时间戳 */
  at: number;
  /** 是不是站长自己留的 */
  fromHost?: boolean;
}

export interface MessageInput {
  name: string;
  text: string;
}

export interface MessageStore {
  /** 'local' 时界面要明确告诉用户"只存在你自己的浏览器里" */
  readonly backend: 'local' | 'remote';
  list(): Promise<Message[]>;
  add(input: MessageInput): Promise<Message>;
  remove(id: string): Promise<void>;
}

const KEY = 'guestbook';

/** 单条留言的长度上限。定死是为了将来的后端也按这个校验 */
export const LIMITS = {
  nameMax: 24,
  textMax: 500,
  /** 本地版本最多存多少条，防止 localStorage 撑爆 */
  localMax: 200,
} as const;

function uid(): string {
  // crypto.randomUUID 在 http 的 localhost 之外不可用，所以要兜底
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function readAll(): Message[] {
  const raw = load<Message[]>(KEY, []);
  // 数据是用户可改的，所以要过滤一遍再信
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (m): m is Message =>
      Boolean(m) &&
      typeof m.id === 'string' &&
      typeof m.name === 'string' &&
      typeof m.text === 'string' &&
      typeof m.at === 'number',
  );
}

export const localStore: MessageStore = {
  backend: 'local',

  async list(): Promise<Message[]> {
    return readAll().sort((a, b) => b.at - a.at);
  },

  async add(input: MessageInput): Promise<Message> {
    const message: Message = {
      id: uid(),
      name: input.name.trim().slice(0, LIMITS.nameMax),
      text: input.text.trim().slice(0, LIMITS.textMax),
      at: Date.now(),
    };
    const all = readAll();
    all.push(message);
    // 超出上限就丢最旧的
    const trimmed = all.sort((a, b) => a.at - b.at).slice(-LIMITS.localMax);
    save(KEY, trimmed);
    return message;
  },

  async remove(id: string): Promise<void> {
    save(
      KEY,
      readAll().filter((m) => m.id !== id),
    );
  },
};

/**
 * 当前使用的存储。
 * 以后接了后端，这里换成：isRemote() ? remoteStore : localStore
 */
export const store: MessageStore = localStore;

/** 后端还没接上，界面靠这个显示提示语 */
export function backendIsLocal(): boolean {
  return store.backend === 'local';
}
