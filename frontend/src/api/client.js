import axios from 'axios';

const TOKEN_KEY = 'medicare_token';

// The JWT lives in localStorage (as the task allows). Trade-off: any XSS bug could read it,
// so the app never injects raw HTML, and the token expires after 1 hour.
export const getToken = () => {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
};
export const setToken = (token) => {
  try { localStorage.setItem(TOKEN_KEY, token); } catch { /* storage blocked: session lasts until reload */ }
};
export const clearToken = () => {
  try { localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ }
};

const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api/v1',
  timeout: 15000,
});

client.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// A 401 on a protected call means the session is gone (expired, or account deactivated).
// Wrong-password 401s from the login form itself must NOT trigger this.
const AUTH_FORMS = ['/auth/login', '/auth/register'];
client.interceptors.response.use(
  (res) => res,
  (err) => {
    const url = err.config?.url || '';
    if (err.response?.status === 401 && !AUTH_FORMS.some((p) => url.startsWith(p))) {
      clearToken();
      window.dispatchEvent(new Event('auth:expired'));
    }
    return Promise.reject(err);
  }
);

/** Turn any Axios failure into a message that is safe and useful to show a person. */
export function errorMessage(err) {
  if (err.response?.data?.message) return err.response.data.message;
  if (err.code === 'ECONNABORTED') return 'The server took too long to respond. Please try again.';
  if (err.request) return 'Cannot reach the server. Check that the backend is running.';
  return 'Something went wrong. Please try again.';
}

/** Server validation errors ([{field, message}]) -> { field: message } for inline display. */
export function fieldErrors(err) {
  const out = {};
  for (const e of err.response?.data?.errors || []) if (!out[e.field]) out[e.field] = e.message;
  return out;
}

export default client;
