import { describe, expect, it } from "vitest";
import { formatEngineering, parseEngineering } from "./engineering";
import { impedance, qualityFactor, updateQualityFactor } from "./model";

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
    expect(impedance({ id: "1", name: "L", type: "L", color: "", visible: true, l: 1e-3 }, 1000))
      .toBeCloseTo(2 * Math.PI);
  });
  it("keeps series RLC quality factor synchronized through R", () => {
    const rlc = { id: "2", name: "RLC", type: "RLC" as const, color: "", visible: true, r: 10, l: 1e-3, c: 1e-6 };
    expect(qualityFactor(rlc)).toBeCloseTo(Math.sqrt(1000) / 10);
    expect(qualityFactor(updateQualityFactor(rlc, 10))).toBeCloseTo(10);
    expect(impedance(rlc, 1 / (2 * Math.PI * Math.sqrt(1e-9)))).toBeCloseTo(10);
  });
});
