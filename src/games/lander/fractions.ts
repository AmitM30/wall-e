export function gcd(a: number, b: number): number {
  return b === 0 ? Math.abs(a) : gcd(b, a % b);
}

/** "3/4", "1/2", "0" or "1": a fraction in lowest terms. */
export function fracText(n: number, d: number): string {
  if (n <= 0) return '0';
  if (n >= d) return '1';
  const g = gcd(n, d);
  return `${n / g}/${d / g}`;
}

/** Round a 0-1 amount to the nearest 1/denom and print it in lowest terms. */
export function nearestFraction(x: number, denom = 8): string {
  const n = Math.round(Math.max(0, Math.min(1, x)) * denom);
  return fracText(n, denom);
}

export const pct = (x: number): string => `${Math.round(x * 100)}%`;
