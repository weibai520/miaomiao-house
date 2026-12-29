/* 登录态：令牌存 localStorage，注册/登录走后端 API */
import { API_BASE } from '@/core/api';
import { load, save, remove } from '@/core/store';

export interface AuthUser {
  id: number;
  name: string;
  role: number;
  token: string;
}

const KEY = 'auth';

export function getAuth(): AuthUser | null {
  return load<AuthUser | null>(KEY, null);
}

function notifyAuthChange(): void {
  try {
    window.dispatchEvent(new Event('mmw-auth-change'));
  } catch {
    /* 非浏览器环境忽略 */
  }
}

export function saveAuth(user: AuthUser): void {
  save(KEY, user);
  notifyAuthChange();
}

export function clearAuth(): void {
  remove(KEY);
  notifyAuthChange();
}

export function authHeaders(): Record<string, string> {
  const user = getAuth();
  return user ? { Authorization: `Bearer ${user.token}` } : {};
}

function decodeTokenPayload(token: string): { id: number; role: number } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1]!.replace(/-/g, '+').replace(/_/g, '/');
    const text = atob(base64);
    const fields = text.split('|');
    return { id: Number(fields[0]), role: Number(fields[1]) };
  } catch {
    return null;
  }
}

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}${url}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as { code: number; message: string; data: T };
  if (json.code !== 200) throw new Error(json.message ?? '请求失败');
  return json.data;
}

export async function apiLogin(name: string, password: string): Promise<AuthUser> {
  const token = await post<string>('/api/users/login', { name, password });
  const payload = decodeTokenPayload(token);
  if (!payload) throw new Error('登录令牌解析失败');
  return { id: payload.id, name, role: payload.role, token };
}

export async function apiRegister(name: string, email: string, password: string): Promise<number> {
  return post<number>('/api/users/register', { name, email, password });
}