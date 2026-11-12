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

/* ===========================================================
   remoteStore  接后端（miaomiao-server）
   ---------------------------------------------------------------
   后端接口：
   POST /api/messages              发表留言，body { name, description }
   GET  /api/messages/page         分页返回已审核留言（MessageVO）
   DELETE /api/messages/{id}       删除（仅屋主）
   返回统一为 { code, message, data }，code=200 表示成功。
   =========================================================== */

interface ApiResult<T> {
  code: number;
  message: string;
  data: T;
}

interface MessagePage {
  total: number;
  pageNum: number;
  pageSize: number;
  list: MessageVO[];
}

interface MessageVO {
  id: number;
  name: string;
  description: string;
  status: number;
  createTime: number;
}

const API_BASE: string =
  (import.meta as { env?: { VITE_API_BASE?: string } }).env?.VITE_API_BASE ?? 'http://127.0.0.1:8080';

/** 用 localStorage 决定走本地还是远程：默认远程，回归测试会显式设为 local */
const REMOTE_KEY = 'mmw:guestbook-backend';

function preferRemote(): boolean {
  try {
    return localStorage.getItem(REMOTE_KEY) !== 'local';
  } catch {
    return true;
  }
}

function fromRemoteList(json: ApiResult<MessagePage>): Message[] {
  const page = json.data;
  return (page.list ?? []).map((m) => ({
    id: String(m.id),
    name: m.name,
    text: m.description,
    at: Number(m.createTime ?? Date.now()),
  }));
}

export const remoteStore: MessageStore = {
  backend: 'remote',

  async list(): Promise<Message[]> {
    const res = await fetch(`${API_BASE}/api/messages/page?pageNum=1&pageSize=200`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as ApiResult<MessagePage>;
    if (json.code !== 200) throw new Error(json.message ?? '读取留言失败');
    return fromRemoteList(json).sort((a, b) => b.at - a.at);
  },

  async add(input: MessageInput): Promise<Message> {
    const name = input.name.trim().slice(0, LIMITS.nameMax);
    const text = input.text.trim().slice(0, LIMITS.textMax);
    const res = await fetch(`${API_BASE}/api/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, description: text }),
    });
    const json = (await res.json()) as ApiResult<number>;
    if (json.code !== 200) throw new Error(json.message ?? '提交失败');
    // 新留言是"待审核"状态，先乐观显示给当前用户；其他人要等审核后可见
    return { id: String(json.data), name, text, at: Date.now() };
  },

  async remove(id: string): Promise<void> {
    const res = await fetch(`${API_BASE}/api/messages/${id}`, { method: 'DELETE' });
    const json = (await res.json()) as ApiResult<null>;
    if (json.code !== 200) throw new Error(json.message ?? '删除失败');
  },
};

/**
 * 当前使用的存储。
 * 默认 remote（接后端）；回归测试会写入 localStorage 标记切回 local。
 */
export const store: MessageStore = preferRemote() ? remoteStore : localStore;

/** 后端没接上时界面提示语靠这个区分 */
export function backendIsLocal(): boolean {
  return store.backend === 'local';
}
