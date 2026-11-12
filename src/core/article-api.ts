/* 文章发布与评论 API（需登录态） */
import { API_BASE } from '@/core/api';
import { authHeaders } from '@/core/auth';

export interface CommentNode {
  id: number;
  parentNode: number | null;
  userId: number;
  articleId: number;
  name: string;
  description: string;
  status: number;
  createTime: number;
  children: CommentNode[];
}

interface ApiResult<T> {
  code: number;
  message: string;
  data: T;
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${url}`, options);
  const json = (await res.json()) as ApiResult<T>;
  if (json.code !== 200) throw new Error(json.message ?? '请求失败');
  return json.data;
}

export async function createArticle(input: {
  name: string;
  description: string;
  slug: string;
  content: string;
  tags: string;
}): Promise<number> {
  return request<number>('/api/articles', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(input),
  });
}

export async function publishArticle(id: number): Promise<void> {
  await request<null>(`/api/articles/${id}/status?status=1`, {
    method: 'PUT',
    headers: authHeaders(),
  });
}

export async function fetchCommentTree(articleId: number): Promise<CommentNode[]> {
  return request<CommentNode[]>(`/api/articles/${articleId}/comments/tree`);
}

export async function submitComment(articleId: number, description: string, parentId: number | null): Promise<number> {
  return request<number>(`/api/articles/${articleId}/comments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ description, parentId }),
  });
}