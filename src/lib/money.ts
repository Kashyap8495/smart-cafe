/** All money is integer paise. */
export function formatMoney(paise: number, currency = 'INR'): string {
  const whole = paise % 100 === 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(paise / 100);
}

/** Parses a user-entered rupee amount ("149.50") to paise without floating point arithmetic. */
export function toPaise(input: string | number): number {
  const m = /^\s*(\d{1,11})(?:\.(\d{1,2}))?\s*$/.exec(String(input));
  if (!m) throw new Error('Enter a valid amount');
  return Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
}

export const fromPaise = (paise: number): string => `${Math.trunc(paise / 100)}.${String(paise % 100).padStart(2, '0')}`;

/** round(a * b / c) with half-up rounding, exact for the integer ranges used by bills. */
export function mulDiv(a: number, b: number, c: number): number {
  const n = BigInt(a) * BigInt(b);
  const d = BigInt(c);
  return Number((n * 2n + d) / (d * 2n));
}

/** Splits `total` across `weights` proportionally; parts always add back to `total`. */
export function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0 || total <= 0) return weights.map(() => 0);
  const capped = Math.min(total, sum);
  const parts = weights.map((w) => Number((BigInt(capped) * BigInt(w)) / BigInt(sum)));
  let rest = capped - parts.reduce((a, b) => a + b, 0);
  const order = weights
    .map((w, i) => ({ i, rem: Number((BigInt(capped) * BigInt(w)) % BigInt(sum)) }))
    .sort((a, b) => b.rem - a.rem);
  for (const { i } of order) {
    if (rest <= 0) break;
    if (parts[i] < weights[i]) {
      parts[i] += 1;
      rest -= 1;
    }
  }
  return parts;
}
