"use client";

import { useCallback, useEffect, useState } from "react";

const cache = new Map<string, unknown>();
const inflight = new Map<string, Promise<unknown>>();
const listeners = new Map<string, Set<() => void>>();

function notify(key: string) {
  const subs = listeners.get(key);
  if (subs) {
    subs.forEach((fn) => fn());
  }
}

async function fetchAndStore<T>(key: string, url: string): Promise<T> {
  const existing = inflight.get(key);
  if (existing) {
    return existing as Promise<T>;
  }

  const req = fetch(url, { cache: "no-store" })
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`Request failed (${res.status})`);
      }
      const data = (await res.json()) as T;
      cache.set(key, data);
      notify(key);
      return data;
    })
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, req);
  return req;
}

export function prefetchQuery(key: string, url: string) {
  if (cache.has(key) || inflight.has(key)) return;
  void fetchAndStore(key, url).catch(() => {
    // Ignore background prefetch errors
  });
}

export function invalidateCache(key: string) {
  cache.delete(key);
  notify(key);
}

export function clearAllCache() {
  cache.clear();
  inflight.clear();
  listeners.forEach((subs) => subs.forEach((fn) => fn()));
}

export function useCachedQuery<T>(key: string, url: string) {
  const [data, setData] = useState<T | undefined>(() =>
    cache.has(key) ? (cache.get(key) as T) : undefined
  );
  const [loading, setLoading] = useState<boolean>(() => !cache.has(key));
  const [revalidating, setRevalidating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const revalidate = useCallback(async () => {
    if (!cache.has(key)) {
      setLoading(true);
    } else {
      setRevalidating(true);
    }
    try {
      const fresh = await fetchAndStore<T>(key, url);
      setData(fresh);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load data");
    } finally {
      setLoading(false);
      setRevalidating(false);
    }
  }, [key, url]);

  useEffect(() => {
    let subs = listeners.get(key);
    if (!subs) {
      subs = new Set();
      listeners.set(key, subs);
    }
    const syncFromCache = () => {
      if (cache.has(key)) {
        setData(cache.get(key) as T);
        setLoading(false);
      }
    };
    subs.add(syncFromCache);

    void revalidate();

    return () => {
      subs?.delete(syncFromCache);
    };
  }, [key, revalidate]);

  return {
    data,
    loading,
    revalidating,
    error,
    refresh: revalidate,
  };
}
