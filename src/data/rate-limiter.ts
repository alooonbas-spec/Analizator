import { DEFAULT_RATE_LIMIT_BURST, DEFAULT_RATE_LIMIT_PER_SEC } from "../constants.js";

interface Bucket {
  tokens: number;
  updatedAt: number;
}

export class TokenBucketLimiter {
  private readonly buckets = new Map<string, Bucket>();

  constructor(
    private readonly perSecond = DEFAULT_RATE_LIMIT_PER_SEC,
    private readonly burst = DEFAULT_RATE_LIMIT_BURST,
  ) {}

  allow(identity: string, now = Date.now()): boolean {
    const bucket = this.buckets.get(identity) ?? { tokens: this.burst, updatedAt: now };
    const elapsedSec = Math.max(0, (now - bucket.updatedAt) / 1000);
    bucket.tokens = Math.min(this.burst, bucket.tokens + elapsedSec * this.perSecond);
    bucket.updatedAt = now;
    if (bucket.tokens < 1) {
      this.buckets.set(identity, bucket);
      return false;
    }
    bucket.tokens -= 1;
    this.buckets.set(identity, bucket);
    return true;
  }
}
