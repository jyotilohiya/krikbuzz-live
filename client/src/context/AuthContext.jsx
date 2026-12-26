import { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('krikbuzz_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('krikbuzz_token');
    if (!token) {
      setLoading(false);
      return;
    }

    api
      .me()
      .then((res) => {
        setUser(res.user);
        localStorage.setItem('krikbuzz_user', JSON.stringify(res.user));
      })
      .catch(() => {
        localStorage.removeItem('krikbuzz_token');
        localStorage.removeItem('krikbuzz_user');
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  async function login(email, password) {
    const res = await api.login({ email, password });
    localStorage.setItem('krikbuzz_token', res.token);
    localStorage.setItem('krikbuzz_user', JSON.stringify(res.user));
    setUser(res.user);
    return res.user;
  }

  async function signup(name, email, password) {
    const res = await api.signup({ name, email, password });
    localStorage.setItem('krikbuzz_token', res.token);
    localStorage.setItem('krikbuzz_user', JSON.stringify(res.user));
    setUser(res.user);
    return res.user;
  }

  function logout() {
    localStorage.removeItem('krikbuzz_token');
    localStorage.removeItem('krikbuzz_user');
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        isAdmin: user?.role === 'admin',
        login,
        signup,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
