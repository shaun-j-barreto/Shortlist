import { createHash } from "node:crypto";
import {
  CACHE_MAX_ENTRIES,
  CACHE_TTL_MS,
  RATE_LIMIT_MAX_REQUESTS,
  RATE_LIMIT_WINDOW_MS,
} from "@/lib/constants";
import type { AnalyzeInput, AnalyzeResponse } from "./types";

type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

export class LruCache<T> {
  private readonly entries = new Map<string, CacheEntry<T>>();
  private readonly maxEntries: number;
  private readonly ttlMs: number;
  private readonly now: () => number;

  constructor(
    maxEntries = CACHE_MAX_ENTRIES,
    ttlMs = CACHE_TTL_MS,
    now: () => number = Date.now,
  ) {
    this.maxEntries = maxEntries;
    this.ttlMs = ttlMs;
    this.now = now;
  }

  get(key: string): T | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;

    if (entry.expiresAt <= this.now()) {
      this.entries.delete(key);
      return undefined;
    }

    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.value;
  }

  set(key: string, value: T): void {
    if (this.entries.has(key)) this.entries.delete(key);

    this.entries.set(key, {
      value,
      expiresAt: this.now() + this.ttlMs,
    });

    while (this.entries.size > this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) break;
      this.entries.delete(oldestKey);
    }
  }

  clear(): void {
    this.entries.clear();
  }

  get size(): number {
    return this.entries.size;
  }
}

export type RateLimitResult = {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
};

export class SlidingWindowRateLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly now: () => number;

  constructor(
    maxRequests = RATE_LIMIT_MAX_REQUESTS,
    windowMs = RATE_LIMIT_WINDOW_MS,
    now: () => number = Date.now,
  ) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.now = now;
  }

  check(key: string): RateLimitResult {
    const now = this.now();
    const cutoff = now - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter(
      (timestamp) => timestamp > cutoff,
    );

    if (recent.length >= this.maxRequests) {
      this.hits.set(key, recent);
      const oldest = recent[0] ?? now;
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((oldest + this.windowMs - now) / 1000),
      );
      return { allowed: false, retryAfterSeconds, remaining: 0 };
    }

    recent.push(now);
    this.hits.set(key, recent);

    return {
      allowed: true,
      retryAfterSeconds: 0,
      remaining: Math.max(0, this.maxRequests - recent.length),
    };
  }

  clear(): void {
    this.hits.clear();
  }
}

export function hashAnalysisKey(input: AnalyzeInput): string {
  const hash = createHash("sha256");
  hash.update(input.file.bytes);
  hash.update("\0");
  hash.update(
    [
      input.role.trim(),
      input.experience.trim(),
      input.domain.trim(),
      input.targetCompany.trim(),
      input.jobDescription.trim(),
    ].join("\0"),
  );
  return hash.digest("hex");
}

export const analysisCache = new LruCache<AnalyzeResponse>();
export const rateLimiter = new SlidingWindowRateLimiter();
