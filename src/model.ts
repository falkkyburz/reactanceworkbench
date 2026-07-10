export type ObjectType = "R" | "L" | "C" | "RL" | "RC" | "LC" | "RLC";
export type ParameterKey = "r" | "l" | "c";
export type ChartRange = { fMin: number; fMax: number; zMin: number; zMax: number };
export type FrequencyUnit = "hz" | "rad";

export type CircuitObject = {
  id: string;
  name: string;
  type: ObjectType;
  color: string;
  visible: boolean;
  r?: number;
  l?: number;
  c?: number;
};

export const TYPE_COLORS: Record<ObjectType, string> = {
  R: "#f9b44b",
  L: "#4dd497",
  C: "#65a6ff",
  RL: "#b37cff",
  RC: "#ff7898",
  LC: "#34c9d0",
  RLC: "#ff6bd6",
};

export const PARAMS: Record<ObjectType, ParameterKey[]> = {
  R: ["r"],
  L: ["l"],
  C: ["c"],
  RL: ["r", "l"],
  RC: ["r", "c"],
  LC: ["l", "c"],
  RLC: ["r", "l", "c"],
};

const DEFAULTS: Record<ParameterKey, number> = { r: 100, l: 1e-3, c: 1e-6 };

export function createObject(type: ObjectType, index: number): CircuitObject {
  const object: CircuitObject = {
    id: crypto.randomUUID(),
    name: `${type}${index}`,
    type,
    color: TYPE_COLORS[type],
    visible: true,
  };
  for (const parameter of PARAMS[type]) object[parameter] = DEFAULTS[parameter];
  return object;
}

export function impedance(object: CircuitObject, frequencyHz: number): number {
  const omega = 2 * Math.PI * frequencyHz;
  const r = object.r ?? 0;
  const xl = omega * (object.l ?? 0);
  const xc = object.c ? 1 / (omega * object.c) : 0;
  switch (object.type) {
    case "R": return r;
    case "L": return xl;
    case "C": return xc;
    case "RL": return Math.hypot(r, xl);
    case "RC": return Math.hypot(r, xc);
    case "LC": return Math.abs(xl - xc);
    case "RLC": return Math.hypot(r, xl - xc);
  }
}

export function resonanceFrequency(object: CircuitObject): number | null {
  if ((object.type !== "LC" && object.type !== "RLC") || !object.l || !object.c) return null;
  return 1 / (2 * Math.PI * Math.sqrt(object.l * object.c));
}

export function qualityFactor(object: CircuitObject): number | null {
  if (object.type !== "RLC" || !object.r || !object.l || !object.c) return null;
  return Math.sqrt(object.l / object.c) / object.r;
}

export function updateQualityFactor(object: CircuitObject, q: number): CircuitObject {
  if (object.type !== "RLC" || !object.l || !object.c || q <= 0) return object;
  return { ...object, r: Math.sqrt(object.l / object.c) / q };
}

export function updateFromDrag(
  object: CircuitObject,
  frequencyHz: number,
  impedanceOhm: number,
): CircuitObject {
  const omega = 2 * Math.PI * frequencyHz;
  const next = { ...object };
  switch (object.type) {
    case "R": next.r = impedanceOhm; break;
    case "L": next.l = impedanceOhm / omega; break;
    case "C": next.c = 1 / (omega * impedanceOhm); break;
    case "RL": {
      const xl = omega * (object.l ?? 0);
      next.r = Math.max(1e-15, Math.sqrt(Math.max(impedanceOhm ** 2 - xl ** 2, 0)));
      break;
    }
    case "RC": {
      const xc = object.c ? 1 / (omega * object.c) : 0;
      next.r = Math.max(1e-15, Math.sqrt(Math.max(impedanceOhm ** 2 - xc ** 2, 0)));
      break;
    }
    case "LC": {
      const sign = omega * (object.l ?? 0) >= (object.c ? 1 / (omega * object.c) : 0) ? 1 : -1;
      next.l = Math.max(1e-18, (sign * impedanceOhm + (object.c ? 1 / (omega * object.c) : 0)) / omega);
      break;
    }
    case "RLC": {
      const reactance = omega * (object.l ?? 0) - (object.c ? 1 / (omega * object.c) : 0);
      next.r = Math.max(1e-15, Math.sqrt(Math.max(impedanceOhm ** 2 - reactance ** 2, 0)));
      break;
    }
  }
  return next;
}
