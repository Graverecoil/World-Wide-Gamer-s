"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ClientState } from "@/lib/types";

const EMPTY: ClientState = {
  user: null,
  members: [],
  threads: [],
  messages: [],
  artworks: [],
  clips: [],
  appreciations: [],
  supports: [],
  creators: [],
  livePings: [],
  memberRequests: [],
  warnings: [],
  pings: [],
  tickets: [],
  customBoards: [],
  catalogEdits: [],
  onlineCount: 0,
};

type ForumValue = ClientState & {
  loading: boolean;
  flash: string | null;
  refresh: () => Promise<void>;
  act: (type: string, payload?: Record<string, unknown>) => Promise<{ createdId?: string }>;
  login: (username: string, password: string) => Promise<void>;
  signup: (input: {
    username: string;
    email: string;
    password: string;
    channels?: { twitch?: string; kick?: string; youtube?: string; tiktok?: string };
  }) => Promise<void>;
  logout: () => Promise<void>;
};

const ForumContext = createContext<ForumValue | null>(null);

function pick(data: (Partial<ClientState> & { flash?: string }) | null): ClientState {
  return {
    user: data?.user ?? null,
    members: data?.members ?? [],
    threads: data?.threads ?? [],
    messages: data?.messages ?? [],
    artworks: data?.artworks ?? [],
    clips: data?.clips ?? [],
    appreciations: data?.appreciations ?? [],
    supports: data?.supports ?? [],
    creators: data?.creators ?? [],
    livePings: data?.livePings ?? [],
    memberRequests: data?.memberRequests ?? [],
    warnings: data?.warnings ?? [],
    pings: data?.pings ?? [],
    tickets: data?.tickets ?? [],
    customBoards: data?.customBoards ?? [],
    catalogEdits: data?.catalogEdits ?? [],
    onlineCount: data?.onlineCount ?? 0,
  };
}

export function ForumProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<ClientState>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [flash, setFlash] = useState<string | null>(null);

  const apply = useCallback((data: Partial<ClientState> & { flash?: string }) => {
    if (data.flash) setFlash(data.flash);
    setState(pick(data));
    setLoading(false);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/state", { cache: "no-store" });
      if (response.status === 401) {
        setState(EMPTY);
        return;
      }
      if (!response.ok) return;
      const data = (await response.json()) as Partial<ClientState> & { error?: string };
      if (!data || typeof data !== "object" || !("user" in data) || data.error) return;
      setState(pick(data));
    } catch {
      // A dropped refresh must not sign the member out. The next poll tries again.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!state.user) return;
    const timer = window.setInterval(() => {
      void refresh();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [state.user, refresh]);

  useEffect(() => {
    if (!flash) return;
    const timer = window.setTimeout(() => setFlash(null), 3800);
    return () => window.clearTimeout(timer);
  }, [flash]);

  const act = useCallback(
    async (type: string, payload?: Record<string, unknown>) => {
      const response = await fetch("/api/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, payload }),
      });
      const data = (await response.json()) as Partial<ClientState> & { error?: string; flash?: string; createdId?: string };
      if (!response.ok) {
        if (response.status === 401) setState(EMPTY);
        throw new Error(data.error || "Request failed");
      }
      apply(data);
      return { createdId: data.createdId };
    },
    [apply],
  );

  const login = useCallback(
    async (username: string, password: string) => {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = (await response.json()) as Partial<ClientState> & { error?: string };
      if (!response.ok) throw new Error(data.error || "Login failed");
      apply(data);
      await refresh();
    },
    [apply, refresh],
  );

  const signup = useCallback(
    async (input: {
      username: string;
      email: string;
      password: string;
      channels?: { twitch?: string; kick?: string; youtube?: string; tiktok?: string };
    }) => {
      const response = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = (await response.json()) as Partial<ClientState> & { error?: string; flash?: string };
      if (!response.ok) throw new Error(data.error || "Could not create the account");
      apply(data);
      await refresh();
    },
    [apply, refresh],
  );

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setState(EMPTY);
    setFlash(null);
  }, []);

  const value = useMemo<ForumValue>(
    () => ({ ...state, loading, flash, refresh, act, login, signup, logout }),
    [state, loading, flash, refresh, act, login, signup, logout],
  );

  return <ForumContext.Provider value={value}>{children}</ForumContext.Provider>;
}

export function useForum() {
  const value = useContext(ForumContext);
  if (!value) throw new Error("useForum must be used inside ForumProvider");
  return value;
}
