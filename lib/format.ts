import type { Level } from './model.ts';

export const LEVEL_LABEL: Record<Level, string> = {
  low: 'Low', medium: 'Moderate', high: 'High', unknown: 'Unknown',
};

export const DEMO_LABEL = 'DEMO DATA — not live';

export function decimal(value: number, digits = 2): string {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: digits }).format(value);
}

export function usd(value: number | null): string {
  if (value === null) return 'Unavailable';
  if (value === 0) return '$0';
  if (value < 0.000001) return `$${value.toExponential(6)}`;
  return `$${decimal(value, value < 1 ? 10 : 2)}`;
}

export function compactUsd(value: number | null): string {
  if (value === null || value < 1_000) return usd(value);
  return new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2,
  }).format(value);
}

export function tokenAmount(raw: string | null, decimals: number | null): string {
  if (raw === null || decimals === null) return 'Unavailable';
  if (decimals === 0) return raw;
  const padded = raw.padStart(decimals + 1, '0');
  const whole = padded.slice(0, -decimals);
  const fraction = padded.slice(-decimals).replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole;
}

export function shortAddress(address: string): string {
  return `${address.slice(0, 7)}…${address.slice(-6)}`;
}
