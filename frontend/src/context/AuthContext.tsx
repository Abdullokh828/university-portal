import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { User } from '../types';
import { apiRequest } from '../lib/api';

interface AuthContextType {
  user: User | null;
  token: string | null;
  login: (userData: User) => void;
  updateUser: (userData: Partial<User>) => void;
  logout: () => void;
  refreshUser: () => Promise<void>;
  isStaff: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const STORAGE_KEY = 'university-portal-auth';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) {
      return;
    }

    try {
      const parsed = JSON.parse(saved) as { user: User; token: string | null };
      setUser(parsed.user);
      setToken(parsed.token);
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
  }, []);

  const persist = (nextUser: User | null, nextToken: string | null) => {
    setUser(nextUser);
    setToken(nextToken);
    if (nextUser) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ user: nextUser, token: nextToken }));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  };

  const login = (userData: User) => {
    persist(userData, userData.token ?? null);
  };

  const updateUser = (userData: Partial<User>) => {
    if (!user) {
      return;
    }

    persist({ ...user, ...userData, token: token ?? undefined }, token);
  };

  const logout = () => {
    persist(null, null);
  };

  const refreshUser = async () => {
    if (!token) {
      return;
    }

    try {
      const freshUser = await apiRequest<User>('/api/auth/me', { token });
      persist({ ...freshUser, token: token ?? undefined }, token);
    } catch {
      persist(null, null);
    }
  };

  const isStaff = user?.role === 'TEACHER' || user?.role === 'ADMIN';

  return (
    <AuthContext.Provider value={{ user, token, login, updateUser, logout, refreshUser, isStaff }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth должен использоваться внутри AuthProvider');
  }
  return context;
}
