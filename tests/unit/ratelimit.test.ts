import { describe, expect, it } from 'vitest';
import { makeLimiter } from '../../server/ratelimit.js';

describe('rate limit', () => {
  it('allows 20 checks per address in 10 minutes, then refuses until the oldest is 10 minutes old', () => {
    let t = 0;
    const limiter = makeLimiter(20, 600_000, () => t);
    for (let i = 0; i < 20; i++) expect(limiter.allow('203.0.113.5')).toBe(true);
    expect(limiter.allow('203.0.113.5')).toBe(false);
    expect(limiter.allow('198.51.100.7')).toBe(true);
    t = 599_999;
    expect(limiter.allow('203.0.113.5')).toBe(false);
    t = 600_000;
    expect(limiter.allow('203.0.113.5')).toBe(true);
  });
});
