/* 妙妙屋后端 API 客户端（miaomiao-server） */
interface ApiResult<T> {
  code: number;
  message: string;
  data: T;
}

interface ArticleVO {
  id: number;
  name: string;
  description: string | null;
  slug: string;
  content: string;
  tags: string | null;
  status: number;
  createTime: number;
  publishedAt: number | null;
}

interface ArticlePage {
  total: number;
  pageNum: number;
  pageSize: number;
  list: ArticleVO[];
}

export const API_BASE: string =
  (import.meta as { env?: { VITE_API_BASE?: string } }).env?.VITE_API_BASE ?? 'http://127.0.0.1:8080';

/** 拉取后端已发布文章（分页拉 200 篇足够个人站使用） */
export async function fetchPublishedArticles(): Promise<ArticleVO[]> {
  const res = await fetch(`${API_BASE}/api/articles/page?pageNum=1&pageSize=200`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = (await res.json()) as ApiResult<ArticlePage>;
  if (json.code !== 200) throw new Error(json.message ?? '读取文章失败');
  return json.data.list ?? [];
}