import axios from 'axios';
import { useAuthStore } from '@/store/auth.store';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

export const api = axios.create({ baseURL: API_URL });

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// The API wraps every payload as { success, data, message, meta }.
// Unwrap it once here so all callers can read res.data.<field> directly.
function unwrap(body: any) {
  if (body && typeof body === 'object' && body.success === true && 'data' in body) {
    return body.data;
  }
  return body;
}

// Shared in-flight refresh so N concurrent 401s trigger a single /auth/refresh.
// Without this, refresh-token rotation invalidates the token mid-flight and the
// later requests fail → spurious logout.
let refreshPromise: Promise<string> | null = null;

async function refreshAccessToken(): Promise<string> {
  const { refreshToken, setTokens, logout } = useAuthStore.getState();
  if (!refreshToken) {
    logout();
    throw new Error('No refresh token');
  }
  try {
    const resp = await axios.post(`${API_URL}/auth/refresh`, {}, {
      headers: { Authorization: `Bearer ${refreshToken}` },
    });
    const data = unwrap(resp.data);
    setTokens(data.accessToken, data.refreshToken);
    return data.accessToken as string;
  } catch (e) {
    logout();
    throw e;
  }
}

api.interceptors.response.use(
  (res) => {
    res.data = unwrap(res.data);
    return res;
  },
  async (err) => {
    const original = err.config;
    if (err.response?.status === 401 && original && !original._retry) {
      original._retry = true;
      try {
        // Coalesce concurrent refreshes into one request.
        refreshPromise = refreshPromise ?? refreshAccessToken();
        const accessToken = await refreshPromise;
        original.headers.Authorization = `Bearer ${accessToken}`;
        return api(original);
      } catch (refreshErr) {
        return Promise.reject(refreshErr);
      } finally {
        refreshPromise = null;
      }
    }
    return Promise.reject(err);
  },
);
