import type { Page, Project, Service, ServiceType } from '@fleetledger/shared';
export type Api = <T>(path: string, method?: string, body?: unknown) => Promise<T>;
export async function request<T>(path: string, token?: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch('/api' + path, {
    method, headers: {
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    }, body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const lines = data?.error?.fields?.map((f: { field: string; message: string }) => f.field + ': ' + f.message);
    throw new Error(lines?.length ? lines.join(' · ') : data?.error?.message ?? 'Request failed. Try again.');
  }
  if (response.status === 204) return undefined as T;
  return response.json();
}
export type AuditEntry = { id: string; createdAt: string; action: string; target: string; user?: { name: string } };
type Count = { status: string; count: number };
export type Dashboard = {
  assets: number; engineers: number; activeProjects: number; pending: number; completed: number;
  repairing: number; cleaning: number; recent: Service[];
  progress: { id: string; name: string; counts: Count[] }[];
  engineersActivity: { id: string; name: string; counts: Count[] }[];
};
export const date = (value?: string | null) => value ? new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium', ...(value.length === 10 ? { timeZone: 'UTC' } : {}) }) : '—';
export const query = (fields: Record<string, string | number | undefined>) =>
  '?' + new URLSearchParams(Object.entries(fields).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)])).toString();
export type Common = { api: Api; token: string; projects: Project[]; types: ServiceType[]; refresh: () => void };
export type Paged<T> = { data?: Page<T>; page: number; setPage: (value: number) => void };
