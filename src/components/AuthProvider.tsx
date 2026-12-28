"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { StorageMode, User } from "@/types/database";

interface AuthContextValue {
  user: User | null;
  demoUsers: User[];
  storageMode: StorageMode;
  unreadCount: number;
  loading: boolean;
  refreshAuth: () => Promise<void>;
  loginWithUserId: (userId: string) => Promise<User>;
  loginWithIdentifier: (identifier: string) => Promise<User>;
  logout: () => Promise<void>;
  setUnreadCount: (count: number) => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  demoUsers: [],
  storageMode: "local",
  unreadCount: 0,
  loading: true,
  refreshAuth: async () => {},
  loginWithUserId: async () => {
    throw new Error("AuthProvider not initialized");
  },
  loginWithIdentifier: async () => {
    throw new Error("AuthProvider not initialized");
  },
  logout: async () => {},
  setUnreadCount: () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [demoUsers, setDemoUsers] = useState<User[]>([]);
  const [storageMode, setStorageMode] = useState<StorageMode>("local");
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setUser(data.user ?? null);
      setDemoUsers(data.demoUsers ?? []);
      setStorageMode(data.storageMode ?? "local");
      setUnreadCount(data.unreadCount ?? 0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  const loginWithUserId = useCallback(async (userId: string): Promise<User> => {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error?.message ?? "Login failed");
    setUser(data.user);
    setUnreadCount(data.unreadCount ?? 0);
    return data.user as User;
  }, []);

  const loginWithIdentifier = useCallback(async (identifier: string): Promise<User> => {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error?.message ?? "Login failed");
    setUser(data.user);
    setUnreadCount(data.unreadCount ?? 0);
    return data.user as User;
  }, []);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setUnreadCount(0);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        demoUsers,
        storageMode,
        unreadCount,
        loading,
        refreshAuth,
        loginWithUserId,
        loginWithIdentifier,
        logout,
        setUnreadCount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
