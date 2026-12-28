"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { StorageMode, User, UserGender } from "@/types/database";

interface AuthContextValue {
  user: User | null;
  demoUsers: User[];
  storageMode: StorageMode;
  allowedEmailDomains: string[];
  unreadCount: number;
  loading: boolean;
  refreshAuth: () => Promise<void>;
  loginWithUserId: (userId: string) => Promise<User>;
  sendOtp: (email: string) => Promise<{ email: string; expiresInSeconds: number; demoOtp: string }>;
  verifyOtp: (email: string, otp: string) => Promise<{ user: User; needsOnboarding: boolean }>;
  completeProfile: (name: string, gender: UserGender) => Promise<User>;
  logout: () => Promise<void>;
  setUnreadCount: (count: number) => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  demoUsers: [],
  storageMode: "local",
  allowedEmailDomains: ["iith.ac.in"],
  unreadCount: 0,
  loading: true,
  refreshAuth: async () => {},
  loginWithUserId: async () => {
    throw new Error("AuthProvider not initialized");
  },
  sendOtp: async () => {
    throw new Error("AuthProvider not initialized");
  },
  verifyOtp: async () => {
    throw new Error("AuthProvider not initialized");
  },
  completeProfile: async () => {
    throw new Error("AuthProvider not initialized");
  },
  logout: async () => {},
  setUnreadCount: () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [demoUsers, setDemoUsers] = useState<User[]>([]);
  const [storageMode, setStorageMode] = useState<StorageMode>("local");
  const [allowedEmailDomains, setAllowedEmailDomains] = useState<string[]>(["iith.ac.in"]);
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
      setAllowedEmailDomains(data.allowedEmailDomains ?? ["iith.ac.in"]);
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

  const sendOtp = useCallback(async (email: string) => {
    const res = await fetch("/api/auth/otp/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error?.message ?? "Could not send OTP");
    return {
      email: data.email as string,
      expiresInSeconds: data.expiresInSeconds as number,
      demoOtp: data.demoOtp as string,
    };
  }, []);

  const verifyOtp = useCallback(
    async (email: string, otp: string): Promise<{ user: User; needsOnboarding: boolean }> => {
      const res = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, otp }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? "OTP verification failed");
      setUser(data.user);
      setUnreadCount(data.unreadCount ?? 0);
      return {
        user: data.user as User,
        needsOnboarding: Boolean(data.needsOnboarding),
      };
    },
    []
  );

  const completeProfile = useCallback(
    async (name: string, gender: UserGender): Promise<User> => {
      const res = await fetch("/api/auth/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, gender }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? "Could not save profile");
      setUser(data.user);
      return data.user as User;
    },
    []
  );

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
        allowedEmailDomains,
        unreadCount,
        loading,
        refreshAuth,
        loginWithUserId,
        sendOtp,
        verifyOtp,
        completeProfile,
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
