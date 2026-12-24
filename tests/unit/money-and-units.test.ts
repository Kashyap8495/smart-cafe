import { describe, expect, it } from 'vitest';
import { allocate, fromPaise, mulDiv, toPaise } from '@/lib/money';
import { toBaseQuantity } from '@/lib/units';

describe('money', () => {
  it('parses rupees to paise without float error', () => {
    expect(toPaise('149.50')).toBe(14950);
    expect(toPaise('0.1')).toBe(10);
    expect(toPaise(1.15)).toBe(115);
  });
  it('rejects malformed amounts', () => {
    for (const bad of ['', '-1', '1.234', 'abc', '1,000']) expect(() => toPaise(bad)).toThrow();
  });
  it('formats paise as a decimal string', () => expect(fromPaise(5)).toBe('0.05'));
  it('rounds half up', () => expect(mulDiv(5, 1, 2)).toBe(3));
  it('splits a discount so that the parts add back exactly', () => {
    const parts = allocate(100, [333, 333, 334]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(100);
  });
  it('never allocates more than a line is worth', () => expect(allocate(500, [100, 100])).toEqual([100, 100]));
});

describe('unit conversion', () => {
  it('converts purchase units to stock units', () => {
    expect(toBaseQuantity(2.5, 'kg', 'g')).toBe(2500);
    expect(toBaseQuantity(1.2345, 'L', 'ml')).toBe(1234.5);
    expect(toBaseQuantity(2, 'dozen', 'piece')).toBe(24);
  });
  it('refuses to mix weight and volume', () => expect(() => toBaseQuantity(1, 'L', 'g')).toThrow());
});
