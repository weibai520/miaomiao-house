/* 屋主审核 API：待审核留言/评论列表与通过/拒绝 */
import { API_BASE } from '@/core/api';
import { authHeaders } from '@/core/auth';

export interface ModMessage {
  id: number; name: string; description: string; status: number; createTime: number;
}
export interface ModComment {
  id: number; name: string; description: string; status: number; createTime: number; articleId: number;
}
interface ApiResult<T> { code: number; message: string; data: T; }
interface PageData<T> { total: number; list: T[]; }

async function get<T>(url: string): Promise<T> {
  const res = await fetch(`${API_BASE}${url}`, { headers: authHeaders() });
  const json = (await res.json()) as ApiResult<T>;
  if (json.code !== 200) throw new Error(json.message ?? '加载失败');
  return json.data;
}

async function put(url: string, body: unknown): Promise<void> {
  const res = await fetch(`${API_BASE}${url}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as ApiResult<null>;
  if (json.code !== 200) throw new Error(json.message ?? '操作失败');
}

export async function fetchPendingMessages(): Promise<ModMessage[]> {
  const page = await get<PageData<ModMessage>>('/api/messages/admin/page?status=0&pageNum=1&pageSize=50');
  return page.list ?? [];
}

export async function fetchPendingComments(): Promise<ModComment[]> {
  const page = await get<PageData<ModComment>>('/api/comments/page?status=0&pageNum=1&pageSize=50');
  return page.list ?? [];
}

export async function auditMessage(id: number, status: number): Promise<void> {
  await put(`/api/messages/${id}/status`, { status });
}

export async function auditComment(id: number, status: number): Promise<void> {
  await put(`/api/comments/${id}/status`, { status });
}