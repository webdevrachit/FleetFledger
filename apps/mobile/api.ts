import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type { Photo, PhotoPhase } from '@fleetledger/shared';

const origin = (process.env.EXPO_PUBLIC_API_URL ?? (Platform.OS === 'web' ? '' : 'http://127.0.0.1:4000')).replace(/\/$/, '');
export type Api = <T>(path: string, method?: string, body?: unknown) => Promise<T>;
export type Capture = { uri: string; phase: PhotoPhase; label: string };
const tokenKey = 'fleetledger-session';
export async function savedToken() { return Platform.OS === 'web' ? null : SecureStore.getItemAsync(tokenKey); }
export async function saveToken(token?: string) {
  if (Platform.OS !== 'web') {
    if (token) await SecureStore.setItemAsync(tokenKey, token);
    else await SecureStore.deleteItemAsync(tokenKey);
  }
}
async function failure(response: Response) {
  const body = await response.json().catch(() => null);
  const issues = body?.error?.fields?.map((field: { field: string; message: string }) => field.field + ': ' + field.message);
  return new Error(issues?.length ? issues.join(' · ') : body?.error?.message ?? 'Request failed. Try again.');
}
export async function request<T>(path: string, token?: string, method = 'GET', data?: unknown): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    let res: Response;
    try {
      res = await fetch(origin + '/api' + path, {
        method, headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}),
          ...(data ? { 'Content-Type': 'application/json' } : {}) },
        body: data ? JSON.stringify(data) : undefined, signal: controller.signal,
      });
    } catch { throw new Error('Cannot reach FleetLedger. Check your connection and retry.'); }
    if (!res.ok) throw await failure(res);
    return res.status === 204 ? undefined as T : res.json();
  } finally { clearTimeout(timeout); }
}
export function photoSource(id: string, token: string, full: boolean) {
  return { uri: origin + '/api/photos/' + id + (full ? '' : '?thumb=1'), headers: { Authorization: 'Bearer ' + token } };
}
export async function webPhoto(id: string, token: string, full: boolean, signal: AbortSignal) {
  const source = photoSource(id, token, full);
  const res = await fetch(source.uri, { headers: source.headers, signal });
  if (!res.ok) throw await failure(res);
  return URL.createObjectURL(await res.blob());
}
export async function upload(id: string, token: string, photo: Capture, progress: (n: number) => void): Promise<Photo> {
  const data = new FormData();
  data.append('phase', photo.phase);
  data.append('label', photo.label);
  if (Platform.OS === 'web') {
    try {
      const response = await fetch(photo.uri);
      if (!response.ok) throw new Error('Capture unavailable.');
      data.append('photo', await response.blob(), 'capture.jpg');
    } catch {
      throw new Error('The browser could not read this capture. Retake the photograph and try again.');
    }
  } else {
    data.append('photo', { uri: photo.uri, type: 'image/jpeg', name: 'capture.jpg' } as unknown as Blob);
  }
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', origin + '/api/services/' + id + '/photos');
    xhr.timeout = 45000;
    xhr.setRequestHeader('Authorization', 'Bearer ' + token);
    xhr.upload.onprogress = event => { if (event.lengthComputable) progress(event.loaded / event.total); };
    xhr.onload = () => {
      try {
        const result = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300) resolve(result);
        else reject(new Error(result?.error?.message ?? 'Upload failed. Try again.'));
      } catch { reject(new Error('Upload confirmation was unreadable. Retry this photograph.')); }
    };
    xhr.onerror = xhr.ontimeout = () => reject(new Error('Upload interrupted. Your photograph is ready to retry.'));
    xhr.send(data);
  });
}
export const params = (values: Record<string, string | number | undefined>) =>
  '?' + Object.entries(values).filter(([, value]) => value !== undefined && value !== '').map(([key, value]) => key + '=' + encodeURIComponent(String(value))).join('&');
export const shortDate = (value?: string | null) => value ? value.slice(0, 10) : '—';
export const today = () => new Date().toISOString().slice(0, 10);
