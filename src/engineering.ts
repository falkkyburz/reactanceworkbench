import type { ParameterKey } from "./model";

const PREFIXES = [
  { value: 1e12, symbol: "T" }, { value: 1e9, symbol: "G" },
  { value: 1e6, symbol: "M" }, { value: 1e3, symbol: "k" },
  { value: 1, symbol: "" }, { value: 1e-3, symbol: "m" },
  { value: 1e-6, symbol: "µ" }, { value: 1e-9, symbol: "n" },
  { value: 1e-12, symbol: "p" }, { value: 1e-15, symbol: "f" },
];

export const UNITS: Record<ParameterKey, string> = { r: "Ω", l: "H", c: "F" };

export function formatEngineering(value: number, unit = "", digits = 4): string {
  if (!Number.isFinite(value)) return "—";
  if (value === 0) return `0 ${unit}`.trim();
  const abs = Math.abs(value);
  const prefix = PREFIXES.find((candidate) => abs >= candidate.value) ?? PREFIXES.at(-1)!;
  const scaled = value / prefix.value;
  return `${Number(scaled.toPrecision(digits))} ${prefix.symbol}${unit}`.trim();
}

export function parseEngineering(input: string): number | null {
  const normalized = input.trim().replace(/μ/g, "µ").replace(/ohms?|Ω/gi, "");
  const match = normalized.match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)\s*([TGMkmunµpf]?)/i);
  if (!match) return null;
  const multipliers: Record<string, number> = {
    T: 1e12, G: 1e9, M: 1e6, k: 1e3, K: 1e3,
    "": 1, m: 1e-3, u: 1e-6, µ: 1e-6, n: 1e-9, p: 1e-12, f: 1e-15,
  };
  const value = Number(match[1]) * (multipliers[match[2]] ?? 1);
  return Number.isFinite(value) && value > 0 ? value : null;
}
