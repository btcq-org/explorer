import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { debounce, normalizeTxHash } from './tx-search';

const HASH = 'A1B2C3D4E5F60718293A4B5C6D7E8F90A1B2C3D4E5F60718293A4B5C6D7E8F90';

describe('normalizeTxHash', () => {
  it('accepts an uppercase hash', () => {
    expect(normalizeTxHash(HASH)).toBe(HASH);
  });
  it('accepts lowercase, whitespace and a 0x prefix', () => {
    expect(normalizeTxHash(`  0x${HASH.toLowerCase()}\n`)).toBe(HASH);
  });
  it('rejects partial or non-hex input', () => {
    expect(normalizeTxHash(HASH.slice(0, 63))).toBeNull();
    expect(normalizeTxHash(`${HASH}0`)).toBeNull();
    expect(normalizeTxHash(HASH.replace('A', 'G'))).toBeNull();
    expect(normalizeTxHash('')).toBeNull();
  });
});

describe('debounce', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('runs once with the last arguments after the wait', () => {
    const fn = vi.fn();
    const d = debounce(fn, 1000);
    d('a');
    vi.advanceTimersByTime(500);
    d('b');
    vi.advanceTimersByTime(999);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledOnce();
    expect(fn).toHaveBeenCalledWith('b');
  });

  it('flush runs the pending call immediately, once', () => {
    const fn = vi.fn();
    const d = debounce(fn, 1000);
    d('x');
    d.flush();
    expect(fn).toHaveBeenCalledWith('x');
    vi.advanceTimersByTime(2000);
    d.flush();
    expect(fn).toHaveBeenCalledOnce();
  });

  it('cancel drops the pending call', () => {
    const fn = vi.fn();
    const d = debounce(fn, 1000);
    d('x');
    d.cancel();
    vi.advanceTimersByTime(2000);
    expect(fn).not.toHaveBeenCalled();
  });
});
