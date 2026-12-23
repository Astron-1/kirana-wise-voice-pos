export async function api<T = any>(path: string, body?: unknown, method?: string): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const init: RequestInit =
    body === undefined
      ? { method: method || 'GET', headers, credentials: 'same-origin' }
      : {
          method: method || 'POST',
          headers,
          body: JSON.stringify(body),
          credentials: 'same-origin',
        };

  const res = await fetch('/api/' + path, init);
  const data = await res.json();
  if (res.status === 401 && data?.code === 'AUTH_REQUIRED') {
    window.dispatchEvent(new CustomEvent('momora:auth-required'));
  }
  if (!res.ok) throw Error(data.error || 'Request failed');
  return data;
}
