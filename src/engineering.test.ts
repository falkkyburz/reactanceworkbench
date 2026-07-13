import { describe, expect, it } from "vitest";
import { formatEngineering, parseEngineering } from "./engineering";
import { cutoffFrequency, impedance, phaseDegrees, qualityFactor, resonanceFrequency, updateFromDrag, updateQualityFactor, updateResonanceFromDrag, type CircuitObject } from "./model";

describe("engineering values", () => {
  it("parses common prefixes", () => {
    expect(parseEngineering("4.7 kΩ")).toBe(4700);
    expect(parseEngineering("220 nF")).toBeCloseTo(220e-9);
    expect(parseEngineering("10uH")).toBeCloseTo(10e-6);
  });
  it("formats values", () => expect(formatEngineering(0.000001, "F")).toBe("1 µF"));
});

describe("impedance", () => {
  it("calculates inductive reactance", () => {
    expect(impedance({ id: "1", name: "L", type: "L", topology: "series", color: "", visible: true, l: 1e-3 }, 1000))
      .toBeCloseTo(2 * Math.PI);
  });
  it("keeps series RLC quality factor synchronized through R", () => {
    const rlc = { id: "2", name: "RLC", type: "RLC" as const, topology: "series" as const, color: "", visible: true, r: 10, l: 1e-3, c: 1e-6 };
    expect(qualityFactor(rlc)).toBeCloseTo(Math.sqrt(1000) / 10);
    expect(qualityFactor(updateQualityFactor(rlc, 10))).toBeCloseTo(10);
    expect(impedance(rlc, 1 / (2 * Math.PI * Math.sqrt(1e-9)))).toBeCloseTo(10);
  });
  it("drags the parameter that dominates each RLC frequency region", () => {
    const rlc: CircuitObject = { id: "3", name: "RLC", type: "RLC", topology: "series", color: "", visible: true, r: 100, l: 1e-3, c: 1e-6 };
    const lowFrequency = 10;
    const resonance = 1 / (2 * Math.PI * Math.sqrt(rlc.l! * rlc.c!));
    const highFrequency = 1e6;

    const low = updateFromDrag(rlc, lowFrequency, impedance(rlc, lowFrequency) * 2);
    expect(low.c).not.toBe(rlc.c);
    expect(low.r).toBe(rlc.r);
    expect(low.l).toBe(rlc.l);

    const middle = updateFromDrag(rlc, resonance, 250);
    expect(middle.r).toBeCloseTo(250);
    expect(middle.l).toBe(rlc.l);
    expect(middle.c).toBe(rlc.c);

    const high = updateFromDrag(rlc, highFrequency, impedance(rlc, highFrequency) * 2);
    expect(high.l).not.toBe(rlc.l);
    expect(high.r).toBe(rlc.r);
    expect(high.c).toBe(rlc.c);
  });
  it("keeps a resistance drag margin around resonance at extremely high Q", () => {
    const rlc: CircuitObject = { id: "4", name: "RLC", type: "RLC", topology: "series", color: "", visible: true, r: 1e-15, l: 1e-3, c: 1e-6 };
    const resonance = 1 / (2 * Math.PI * Math.sqrt(rlc.l! * rlc.c!));
    const next = updateFromDrag(rlc, resonance * 1.05, 250);

    expect(next.r).toBeGreaterThan(200);
    expect(next.l).toBe(rlc.l);
    expect(next.c).toBe(rlc.c);
  });
  it("moves resonance while preserving curve shape and resistance", () => {
    const rlc: CircuitObject = { id: "5", name: "RLC", type: "RLC", topology: "series", color: "", visible: true, r: 100, l: 1e-3, c: 1e-6 };
    const next = updateResonanceFromDrag(rlc, 10_000);

    expect(resonanceFrequency(next)).toBeCloseTo(10_000);
    expect(next.l! / next.c!).toBeCloseTo(rlc.l! / rlc.c!);
    expect(next.r).toBe(rlc.r);
  });
  it("calculates parallel RC, RL, and resonant LC impedance", () => {
    const frequency = 1000;
    const omega = 2 * Math.PI * frequency;
    const rc: CircuitObject = { id: "6", name: "R|C", type: "RC", topology: "parallel", color: "", visible: true, r: 100, c: 1e-6 };
    const rl: CircuitObject = { id: "7", name: "R|L", type: "RL", topology: "parallel", color: "", visible: true, r: 100, l: 1e-3 };
    const lc: CircuitObject = { id: "8", name: "L|C", type: "LC", topology: "parallel", color: "", visible: true, l: 1e-3, c: 1e-6 };

    expect(impedance(rc, frequency)).toBeCloseTo(1 / Math.hypot(1 / 100, omega * 1e-6));
    expect(impedance(rl, frequency)).toBeCloseTo(1 / Math.hypot(1 / 100, 1 / (omega * 1e-3)));
    expect(impedance(lc, resonanceFrequency(lc)!)).toBeGreaterThan(1e12);
  });
  it("calculates cutoff frequency for series and parallel RL/RC objects", () => {
    const variants: CircuitObject[] = [
      { id: "rls", name: "RL", type: "RL", topology: "series", color: "", visible: true, r: 100, l: 1e-3 },
      { id: "rlp", name: "R|L", type: "RL", topology: "parallel", color: "", visible: true, r: 100, l: 1e-3 },
      { id: "rcs", name: "RC", type: "RC", topology: "series", color: "", visible: true, r: 100, c: 1e-6 },
      { id: "rcp", name: "R|C", type: "RC", topology: "parallel", color: "", visible: true, r: 100, c: 1e-6 },
    ];
    expect(cutoffFrequency(variants[0])).toBeCloseTo(100 / (2 * Math.PI * 1e-3));
    expect(cutoffFrequency(variants[1])).toBeCloseTo(cutoffFrequency(variants[0])!);
    expect(cutoffFrequency(variants[2])).toBeCloseTo(1 / (2 * Math.PI * 100 * 1e-6));
    expect(cutoffFrequency(variants[3])).toBeCloseTo(cutoffFrequency(variants[2])!);
  });
  it("calculates impedance phase for ideal and combined circuits", () => {
    const resistor: CircuitObject = { id: "r", name: "R", type: "R", topology: "series", color: "", visible: true, r: 100 };
    const inductor: CircuitObject = { id: "l", name: "L", type: "L", topology: "series", color: "", visible: true, l: 1e-3 };
    const capacitor: CircuitObject = { id: "c", name: "C", type: "C", topology: "series", color: "", visible: true, c: 1e-6 };
    const seriesRl: CircuitObject = { id: "rl", name: "RL", type: "RL", topology: "series", color: "", visible: true, r: 100, l: 1e-3 };
    const parallelRl = { ...seriesRl, id: "rlp", topology: "parallel" as const };
    expect(phaseDegrees(resistor, 1000)).toBeCloseTo(0);
    expect(phaseDegrees(inductor, 1000)).toBeCloseTo(90);
    expect(phaseDegrees(capacitor, 1000)).toBeCloseTo(-90);
    expect(phaseDegrees(seriesRl, cutoffFrequency(seriesRl)!)).toBeCloseTo(45);
    expect(phaseDegrees(parallelRl, cutoffFrequency(parallelRl)!)).toBeCloseTo(45);
  });
  it("evaluates nested custom series and parallel groups", () => {
    const custom: CircuitObject = {
      id: "custom", name: "Custom", type: "custom", topology: "series", color: "", visible: true,
      circuit: { id: "root", kind: "group", topology: "series", children: [
        { id: "r", kind: "component", component: "R", value: 100 },
        { id: "tank", kind: "group", topology: "parallel", children: [
          { id: "l", kind: "component", component: "L", value: 1e-3 },
          { id: "c", kind: "component", component: "C", value: 1e-6 },
        ] },
      ] },
    };
    const resonance = 1 / (2 * Math.PI * Math.sqrt(1e-9));
    expect(impedance(custom, resonance)).toBeGreaterThan(1e12);
    expect(impedance(custom, 1000)).toBeGreaterThan(100);
  });
});
