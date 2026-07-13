export type ObjectType = "R" | "L" | "C" | "RL" | "RC" | "LC" | "RLC" | "custom";
export type ParameterKey = "r" | "l" | "c";
export type ChartRange = { fMin: number; fMax: number; zMin: number; zMax: number };
export type FrequencyUnit = "hz" | "rad";
export type Topology = "series" | "parallel";
export type ComponentType = "R" | "L" | "C";
export type CircuitNode =
  | { id: string; kind: "component"; component: ComponentType; value: number }
  | { id: string; kind: "group"; topology: Topology; children: CircuitNode[] };

export type CircuitObject = {
  id: string;
  name: string;
  type: ObjectType;
  color: string;
  visible: boolean;
  topology: Topology;
  r?: number;
  l?: number;
  c?: number;
  circuit?: CircuitNode;
};

export const TYPE_COLORS: Record<ObjectType, string> = {
  R: "#f9b44b",
  L: "#4dd497",
  C: "#65a6ff",
  RL: "#b37cff",
  RC: "#ff7898",
  LC: "#34c9d0",
  RLC: "#ff6bd6",
  custom: "#e88bff",
};

export const PARAMS: Record<ObjectType, ParameterKey[]> = {
  R: ["r"],
  L: ["l"],
  C: ["c"],
  RL: ["r", "l"],
  RC: ["r", "c"],
  LC: ["l", "c"],
  RLC: ["r", "l", "c"],
  custom: [],
};

const DEFAULTS: Record<ParameterKey, number> = { r: 100, l: 1e-3, c: 1e-6 };
const RESONANCE_DRAG_MARGIN = 0.1;

export function circuitLabel(type: ObjectType, topology: Topology): string {
  if (type === "custom") return "Custom";
  return topology === "parallel" ? type.split("").join("|") : type;
}

export function createCircuitNode(component: ComponentType = "R"): CircuitNode {
  return { id: crypto.randomUUID(), kind: "component", component, value: DEFAULTS[component.toLowerCase() as ParameterKey] };
}

export function createCustomObject(index: number): CircuitObject {
  return {
    id: crypto.randomUUID(), name: index === 1 ? "Custom" : `Custom${index}`,
    type: "custom", topology: "series", color: TYPE_COLORS.custom, visible: true,
    circuit: { id: crypto.randomUUID(), kind: "group", topology: "series", children: [createCircuitNode("R"), createCircuitNode("L")] },
  };
}

export function createObject(type: ObjectType, index: number, topology: Topology = "series"): CircuitObject {
  const label = circuitLabel(type, topology);
  const object: CircuitObject = {
    id: crypto.randomUUID(),
    name: index === 1 ? label : `${label}${index}`,
    type,
    topology,
    color: TYPE_COLORS[type],
    visible: true,
  };
  for (const parameter of PARAMS[type]) object[parameter] = DEFAULTS[parameter];
  return object;
}

export function impedance(object: CircuitObject, frequencyHz: number): number {
  const omega = 2 * Math.PI * frequencyHz;
  const z = complexImpedance(object, omega);
  return Math.hypot(z.re, z.im);
}

function complexImpedance(object: CircuitObject, omega: number): Complex {
  if (object.type === "custom") return object.circuit ? nodeImpedance(object.circuit, omega) : { re: Number.NaN, im: Number.NaN };
  const r = object.r ?? 0;
  const xl = omega * (object.l ?? 0);
  const xc = object.c ? 1 / (omega * object.c) : 0;
  if (object.topology === "parallel") {
    switch (object.type) {
      case "RL": return reciprocal({ re: 1 / r, im: -1 / xl });
      case "RC": return reciprocal({ re: 1 / r, im: omega * (object.c ?? 0) });
      case "LC": return reciprocal({ re: 0, im: omega * (object.c ?? 0) - 1 / xl });
      default: break;
    }
  }
  switch (object.type) {
    case "R": return { re: r, im: 0 };
    case "L": return { re: 0, im: xl };
    case "C": return { re: 0, im: -xc };
    case "RL": return { re: r, im: xl };
    case "RC": return { re: r, im: -xc };
    case "LC": return { re: 0, im: xl - xc };
    case "RLC": return { re: r, im: xl - xc };
  }
}

type Complex = { re: number; im: number };
const addComplex = (a: Complex, b: Complex): Complex => ({ re: a.re + b.re, im: a.im + b.im });
function reciprocal(z: Complex): Complex {
  const denominator = z.re ** 2 + z.im ** 2;
  return denominator === 0 ? { re: Number.POSITIVE_INFINITY, im: 0 } : { re: z.re / denominator, im: -z.im / denominator };
}
function nodeImpedance(node: CircuitNode, omega: number): Complex {
  if (node.kind === "component") {
    if (node.component === "R") return { re: node.value, im: 0 };
    if (node.component === "L") return { re: 0, im: omega * node.value };
    return { re: 0, im: -1 / (omega * node.value) };
  }
  if (node.children.length === 0) return { re: Number.NaN, im: Number.NaN };
  if (node.topology === "series") return node.children.map((child) => nodeImpedance(child, omega)).reduce(addComplex, { re: 0, im: 0 });
  return reciprocal(node.children.map((child) => reciprocal(nodeImpedance(child, omega))).reduce(addComplex, { re: 0, im: 0 }));
}

export function phaseDegrees(object: CircuitObject, frequencyHz: number): number {
  if (frequencyHz <= 0) return Number.NaN;
  const z = complexImpedance(object, 2 * Math.PI * frequencyHz);
  return Math.atan2(z.im, z.re) * 180 / Math.PI;
}

export function cutoffFrequency(object: CircuitObject): number | null {
  if (object.type === "RL" && object.r && object.l) return object.r / (2 * Math.PI * object.l);
  if (object.type === "RC" && object.r && object.c) return 1 / (2 * Math.PI * object.r * object.c);
  return null;
}

export function resonanceFrequency(object: CircuitObject): number | null {
  if ((object.type !== "LC" && object.type !== "RLC") || !object.l || !object.c) return null;
  return 1 / (2 * Math.PI * Math.sqrt(object.l * object.c));
}

export function updateResonanceFromDrag(object: CircuitObject, frequencyHz: number): CircuitObject {
  if ((object.type !== "LC" && object.type !== "RLC") || !object.l || !object.c || frequencyHz <= 0) return object;
  const currentFrequency = 1 / (2 * Math.PI * Math.sqrt(object.l * object.c));
  const scale = currentFrequency / frequencyHz;
  return { ...object, l: object.l * scale, c: object.c * scale };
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
  const r = object.r ?? 0;
  const l = object.l ?? 0;
  const c = object.c ?? 0;
  const xl = omega * l;
  const xc = c > 0 ? 1 / (omega * c) : 0;
  const reactiveTarget = Math.sqrt(Math.max(impedanceOhm ** 2 - r ** 2, 0));
  const next = { ...object };
  if (object.topology === "parallel") {
    const admittanceTarget = 1 / impedanceOhm;
    const conductance = 1 / r;
    switch (object.type) {
      case "RL": {
        if (xl <= r) {
          const inductiveAdmittance = Math.sqrt(Math.max(admittanceTarget ** 2 - conductance ** 2, 0));
          next.l = Math.max(1e-18, 1 / (omega * Math.max(inductiveAdmittance, 1e-15)));
        } else {
          const nextConductance = Math.sqrt(Math.max(admittanceTarget ** 2 - (1 / xl) ** 2, 0));
          next.r = Math.max(1e-15, 1 / Math.max(nextConductance, 1e-15));
        }
        return next;
      }
      case "RC": {
        if (r <= xc) {
          const nextConductance = Math.sqrt(Math.max(admittanceTarget ** 2 - (omega * c) ** 2, 0));
          next.r = Math.max(1e-15, 1 / Math.max(nextConductance, 1e-15));
        } else {
          const capacitiveAdmittance = Math.sqrt(Math.max(admittanceTarget ** 2 - conductance ** 2, 0));
          next.c = Math.max(1e-18, capacitiveAdmittance / omega);
        }
        return next;
      }
      case "LC": {
        if (xl < xc) next.l = Math.max(1e-18, 1 / (omega * (omega * c + admittanceTarget)));
        else next.c = Math.max(1e-18, (1 / xl + admittanceTarget) / omega);
        return next;
      }
      default: return next;
    }
  }
  switch (object.type) {
    case "R": next.r = impedanceOhm; break;
    case "L": next.l = impedanceOhm / omega; break;
    case "C": next.c = 1 / (omega * impedanceOhm); break;
    case "RL": {
      if (xl <= r) next.r = Math.max(1e-15, Math.sqrt(Math.max(impedanceOhm ** 2 - xl ** 2, 0)));
      else next.l = Math.max(1e-18, reactiveTarget / omega);
      break;
    }
    case "RC": {
      if (xc >= r) next.c = Math.max(1e-18, 1 / (omega * Math.max(reactiveTarget, 1e-15)));
      else next.r = Math.max(1e-15, Math.sqrt(Math.max(impedanceOhm ** 2 - xc ** 2, 0)));
      break;
    }
    case "LC": {
      if (xl < xc) next.c = Math.max(1e-18, 1 / (omega * (xl + impedanceOhm)));
      else next.l = Math.max(1e-18, (xc + impedanceOhm) / omega);
      break;
    }
    case "RLC": {
      const reactance = xl - xc;
      const resonance = 1 / (2 * Math.PI * Math.sqrt(l * c));
      const nearResonance = frequencyHz >= resonance * (1 - RESONANCE_DRAG_MARGIN)
        && frequencyHz <= resonance * (1 + RESONANCE_DRAG_MARGIN);
      if (nearResonance || Math.abs(reactance) <= r) next.r = Math.max(1e-15, Math.sqrt(Math.max(impedanceOhm ** 2 - reactance ** 2, 0)));
      else if (reactance < 0) next.c = Math.max(1e-18, 1 / (omega * (xl + reactiveTarget)));
      else next.l = Math.max(1e-18, (xc + reactiveTarget) / omega);
      break;
    }
  }
  return next;
}
