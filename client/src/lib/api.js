const BASE = import.meta.env.VITE_API_URL || '';
export const TOKEN_KEY = 'vh_token';
export const getToken = () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } };
export const setToken = (t) => { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch { } };

export class ApiError extends Error {
  constructor(message, status, fields) { super(message); this.status = status; this.fields = fields || {}; }
}

export async function api(path, { method = 'GET', body, blob = false } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }

  let res;
  try { res = await fetch(`${BASE}/api${path}`, { method, headers, body: payload }); }
  catch { throw new ApiError('Cannot reach the server. Is the backend running?', 0); }

  if (!res.ok) {
    let data = {};
    try { data = await res.json(); } catch { }
    if (res.status === 401 && token) window.dispatchEvent(new Event('vh:unauthorized'));
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status, data.fields);
  }
  if (blob) return res.blob();
  const type = res.headers.get('content-type') || '';
  return type.includes('application/json') ? res.json() : res.text();
}

export async function download(path, filename) {
  const blob = await api(path, { blob: true });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function previewUrl(path) {
  const blob = await api(path, { blob: true });
  return { url: URL.createObjectURL(blob), type: blob.type };
}

export const toDate = (v) => new Date(String(v).includes('T') ? v : `${String(v).replace(' ', 'T')}Z`);
export const fmtDate = (v, opts = { day: 'numeric', month: 'short', year: 'numeric' }) => (v ? toDate(v).toLocaleDateString('en-IN', opts) : '-');
export const fmtTime = (v) => (v ? toDate(v).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '');
export const fmtDateTime = (v) => (v ? `${fmtDate(v)}, ${fmtTime(v)}` : '-');
export const timeAgo = (v) => {
  const s = Math.max(1, Math.floor((Date.now() - toDate(v).getTime()) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};
