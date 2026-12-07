import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { api } from '../services/api.js';
import { login as loginRequest } from '../services/auth.js';

const AuthContext = createContext(null);

/**
 * Holds the JWT in React state only (never in localStorage/sessionStorage), so a
 * page reload ends the session – an explicit MVP decision, see ADR-0005.
 */
export function AuthProvider({ children, initialSession = null }) {
  const [session, setSession] = useState(initialSession);
  const [logoutIntent, setLogoutIntent] = useState(false);

  const login = useCallback(async (credentials) => {
    const { token, user } = await loginRequest(credentials);
    setLogoutIntent(false);
    setSession({ token, user });
    return user;
  }, []);

  const logout = useCallback(() => {
    setLogoutIntent(true);
    setSession(null);
  }, []);
  const clearLogoutIntent = useCallback(() => setLogoutIntent(false), []);

  // Authenticated API call; an expired or revoked token ends the session.
  const request = useCallback(async (path, options = {}) => {
    try {
      return await api(path, { ...options, token: session?.token });
    } catch (err) {
      if (err.status === 401 && session) setSession(null);
      throw err;
    }
  }, [session]);

  const value = useMemo(
    () => ({ user: session?.user ?? null, isAuthenticated: Boolean(session), login, logout, request, logoutIntent, clearLogoutIntent }),
    [session, login, logout, request, logoutIntent, clearLogoutIntent],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
