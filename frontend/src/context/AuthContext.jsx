import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import client, { clearToken, getToken, setToken } from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  // If a token is stored we must ask the server who it belongs to before deciding what to render.
  const [loading, setLoading] = useState(() => Boolean(getToken()));

  useEffect(() => {
    if (!getToken()) return undefined;
    let cancelled = false;
    client
      .get('/auth/me')
      .then((res) => !cancelled && setUser(res.data.user))
      .catch(() => { /* a 401 already cleared the token (interceptor); a network error just means signed-out UI */ })
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, []);

  // The API client fires this when a protected call returns 401.
  useEffect(() => {
    const onExpired = () => setUser(null);
    window.addEventListener('auth:expired', onExpired);
    return () => window.removeEventListener('auth:expired', onExpired);
  }, []);

  const finishAuth = useCallback((data) => {
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const login = useCallback(
    async (email, password, role) =>
      finishAuth((await client.post('/auth/login', { email, password, role })).data),
    [finishAuth]
  );
  const register = useCallback(
    async (form) => finishAuth((await client.post('/auth/register', form)).data),
    [finishAuth]
  );
  // re-read the signed-in user (e.g. after they edit their name on the profile page)
  const refreshUser = useCallback(async () => setUser((await client.get('/auth/me')).data.user), []);
  const logout = useCallback(() => {
    clearToken();
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, loading, login, register, logout, refreshUser }), [user, loading, login, register, logout, refreshUser]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
