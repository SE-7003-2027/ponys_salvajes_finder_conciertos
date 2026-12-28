import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readCache, writeCache } from './cache';

describe('cache service', () => {
  beforeEach(() => {
    // Every test starts with an empty localStorage
    localStorage.clear();
    // Fake timers let us control Date.now() and "travel" in time
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns null when the key does not exist', () => {
    expect(readCache('missing', 1000)).toBeNull();
  });

  it('returns the stored data while the TTL has not passed', () => {
    writeCache('events', [{ id: '1' }]);
    vi.advanceTimersByTime(500);

    expect(readCache('events', 1000)).toEqual([{ id: '1' }]);
  });

  it('still returns the data exactly at the TTL limit', () => {
    writeCache('events', 'data');
    vi.advanceTimersByTime(1000);

    expect(readCache('events', 1000)).toBe('data');
  });

  it('returns null and removes the entry once the TTL has passed', () => {
    writeCache('events', 'data');
    vi.advanceTimersByTime(1001);

    expect(readCache('events', 1000)).toBeNull();
    expect(localStorage.getItem('events')).toBeNull();
  });

  it('returns null and removes the entry when the stored value is not valid JSON', () => {
    localStorage.setItem('events', '{not valid json');

    expect(readCache('events', 1000)).toBeNull();
    expect(localStorage.getItem('events')).toBeNull();
  });

  it('overwrites a previous value for the same key', () => {
    writeCache('events', 'old');
    writeCache('events', 'new');

    expect(readCache('events', 1000)).toBe('new');
  });
});