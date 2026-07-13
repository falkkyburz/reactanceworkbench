import { useEffect, useMemo, useRef, useState } from "react";
import { formatEngineering } from "./engineering";
import { impedance, phaseDegrees, resonanceFrequency, updateFromDrag, updateResonanceFromDrag, type ChartRange, type CircuitObject, type FrequencyUnit } from "./model";

const WIDTH = 1200;
const HEIGHT = 760;
const MARGIN = { top: 12, right: 82, bottom: 58, left: 82 };
const PLOT_W = WIDTH - MARGIN.left - MARGIN.right;
const PLOT_H = HEIGHT - MARGIN.top - MARGIN.bottom;
const log = Math.log10;
const xFor = (f: number, range: ChartRange) => MARGIN.left + ((log(f) - log(range.fMin)) / (log(range.fMax) - log(range.fMin))) * PLOT_W;
const yFor = (z: number, range: ChartRange) => MARGIN.top + (1 - (log(z) - log(range.zMin)) / (log(range.zMax) - log(range.zMin))) * PLOT_H;
const fFor = (x: number, range: ChartRange) => 10 ** (log(range.fMin) + ((x - MARGIN.left) / PLOT_W) * (log(range.fMax) - log(range.fMin)));
const zFor = (y: number, range: ChartRange) => 10 ** (log(range.zMax) - ((y - MARGIN.top) / PLOT_H) * (log(range.zMax) - log(range.zMin)));
const yForPhase = (phase: number) => MARGIN.top + ((180 - phase) / 360) * PLOT_H;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

type Props = {
  objects: CircuitObject[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onUpdate: (object: CircuitObject) => void;
  range: ChartRange;
  frequencyUnit: FrequencyUnit;
  showResonanceGuide: boolean;
  showPhaseResponse: boolean;
};

type Cursor = { f: number; z: number; x: number; y: number };
type CursorId = "A" | "B";

function cursorAt(f: number, z: number, range: ChartRange): Cursor {
  return { f, z, x: xFor(f, range), y: yFor(z, range) };
}

function ticks(minPower: number, maxPower: number) {
  return Array.from({ length: Math.max(0, maxPower - minPower + 1) }, (_, i) => 10 ** (minPower + i));
}

function minorTicks(minPower: number, maxPower: number) {
  const values: number[] = [];
  for (let power = minPower; power < maxPower; power++) {
    for (let multiplier = 2; multiplier < 10; multiplier++) values.push(multiplier * 10 ** power);
  }
  return values;
}

function PowerLabel({ value, unit }: { value: number; unit: string }) {
  const exponent = Math.round(log(value));
  return <><tspan>10</tspan><tspan className="axis-exponent" dy="-0.55em">{exponent}</tspan><tspan dy="0.55em"> {unit}</tspan></>;
}

function pathFor(object: CircuitObject, range: ChartRange): string {
  const sections: string[] = [];
  let current = "";
  for (let i = 0; i <= 420; i++) {
    const f = 10 ** (log(range.fMin) + (i / 420) * (log(range.fMax) - log(range.fMin)));
    const z = impedance(object, f);
    if (!Number.isFinite(z) || z < range.zMin || z > range.zMax) {
      if (current) sections.push(current);
      current = "";
      continue;
    }
    current += `${current ? "L" : "M"}${xFor(f, range).toFixed(2)},${yFor(z, range).toFixed(2)}`;
  }
  if (current) sections.push(current);
  return sections.join(" ");
}

function idealImpedance(object: CircuitObject, frequencyHz: number): number | null {
  if (object.type === "custom") return null;
  const omega = 2 * Math.PI * frequencyHz;
  const r = object.r ?? 0;
  const xl = omega * (object.l ?? 0);
  const xc = object.c ? 1 / (omega * object.c) : 0;
  if (object.topology === "parallel") {
    switch (object.type) {
      case "RL": return Math.min(r, xl);
      case "RC": return Math.min(r, xc);
      case "LC": return Math.min(xl, xc);
      default: return null;
    }
  }
  switch (object.type) {
    case "RL": return Math.max(r, xl);
    case "RC": return Math.max(r, xc);
    case "LC": return Math.max(xl, xc);
    case "RLC": return Math.max(r, xl, xc);
    default: return null;
  }
}

function idealPathFor(object: CircuitObject, range: ChartRange): string {
  const sections: string[] = [];
  let current = "";
  for (let i = 0; i <= 420; i++) {
    const f = 10 ** (log(range.fMin) + (i / 420) * (log(range.fMax) - log(range.fMin)));
    const z = idealImpedance(object, f);
    if (z === null || z < range.zMin || z > range.zMax) {
      if (current) sections.push(current);
      current = "";
      continue;
    }
    current += `${current ? "L" : "M"}${xFor(f, range).toFixed(2)},${yFor(z, range).toFixed(2)}`;
  }
  if (current) sections.push(current);
  return sections.join(" ");
}

function phasePathFor(object: CircuitObject, range: ChartRange): string {
  const sections: string[] = [];
  let current = "";
  let previousPhase: number | null = null;
  for (let i = 0; i <= 420; i++) {
    const f = 10 ** (log(range.fMin) + (i / 420) * (log(range.fMax) - log(range.fMin)));
    const phase = phaseDegrees(object, f);
    if (!Number.isFinite(phase) || (previousPhase !== null && Math.abs(phase - previousPhase) >= 150)) {
      if (current) sections.push(current);
      current = "";
    }
    if (Number.isFinite(phase)) current += `${current ? "L" : "M"}${xFor(f, range).toFixed(2)},${yForPhase(phase).toFixed(2)}`;
    previousPhase = Number.isFinite(phase) ? phase : null;
  }
  if (current) sections.push(current);
  return sections.join(" ");
}

export function Chart({ objects, selectedId, onSelect, onUpdate, range, frequencyUnit, showResonanceGuide, showPhaseResponse }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [cursors, setCursors] = useState<Record<CursorId, Cursor>>({ A: cursorAt(1e3, 1e3, range), B: cursorAt(1e6, 100, range) });
  const [cursorEnabled, setCursorEnabled] = useState<Record<CursorId, boolean>>({ A: false, B: false });
  const [activeCursor, setActiveCursor] = useState<CursorId>("A");
  const [draggingCursor, setDraggingCursor] = useState<CursorId | null>(null);
  const [dragging, setDragging] = useState<{ object: CircuitObject; frequency: number } | null>(null);
  const [draggingResonance, setDraggingResonance] = useState<string | null>(null);
  const frequencyFactor = frequencyUnit === "rad" ? 2 * Math.PI : 1;
  const majorF = useMemo(() => ticks(Math.ceil(log(range.fMin * frequencyFactor)), Math.floor(log(range.fMax * frequencyFactor))).map((value) => value / frequencyFactor), [range.fMin, range.fMax, frequencyFactor]);
  const majorZ = useMemo(() => ticks(Math.ceil(log(range.zMin)), Math.floor(log(range.zMax))), [range.zMin, range.zMax]);
  const minorF = useMemo(() => minorTicks(Math.floor(log(range.fMin * frequencyFactor)), Math.ceil(log(range.fMax * frequencyFactor))).filter((value) => value > range.fMin * frequencyFactor && value < range.fMax * frequencyFactor).map((value) => value / frequencyFactor), [range.fMin, range.fMax, frequencyFactor]);
  const minorZ = useMemo(() => minorTicks(Math.floor(log(range.zMin)), Math.ceil(log(range.zMax))).filter((value) => value > range.zMin && value < range.zMax), [range.zMin, range.zMax]);
  const selected = objects.find((object) => object.id === selectedId);
  useEffect(() => {
    setCursors((current) => Object.fromEntries(((["A", "B"] as CursorId[]).map((id) => {
      const f = clamp(current[id].f, range.fMin, range.fMax);
      const z = clamp(current[id].z, range.zMin, range.zMax);
      return [id, cursorAt(f, z, range)];
    }))) as Record<CursorId, Cursor>);
  }, [range]);

  const point = (event: React.PointerEvent<SVGElement>): Cursor => {
    const rect = svgRef.current!.getBoundingClientRect();
    const x = clamp(((event.clientX - rect.left) / rect.width) * WIDTH, MARGIN.left, MARGIN.left + PLOT_W);
    const y = clamp(((event.clientY - rect.top) / rect.height) * HEIGHT, MARGIN.top, MARGIN.top + PLOT_H);
    return { x, y, f: fFor(x, range), z: zFor(y, range) };
  };

  const pointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const next = point(event);
    if (draggingCursor) setCursors((current) => ({ ...current, [draggingCursor]: next }));
    if (dragging) {
      onUpdate(updateFromDrag(dragging.object, dragging.frequency, next.z));
    }
    if (draggingResonance) {
      const object = objects.find((candidate) => candidate.id === draggingResonance);
      if (object) onUpdate(updateResonanceFromDrag(object, next.f));
    }
  };

  return (
    <div className="chart-shell">
      <div className="cursor-toolbar">
        <div className="cursor-selector" aria-label="Measurement cursor selection">
          {(["A", "B"] as CursorId[]).map((id) => <div className={`cursor-control ${activeCursor === id ? "active" : ""}`} key={id}>
            <button className="cursor-select" onClick={() => setActiveCursor(id)}><i className={`cursor-${id.toLowerCase()}`} />{id}</button>
            <button
              className={`cursor-toggle ${cursorEnabled[id] ? "on" : ""}`}
              role="switch"
              aria-label={`${cursorEnabled[id] ? "Disable" : "Enable"} cursor ${id}`}
              aria-checked={cursorEnabled[id]}
              title={`${cursorEnabled[id] ? "Disable" : "Enable"} cursor ${id}`}
              onClick={() => setCursorEnabled((current) => ({ ...current, [id]: !current[id] }))}
            ><span className="switch-track"><span className="switch-thumb" /></span></button>
          </div>)}
        </div>
        <div className="cursor-readouts">
          {(["A", "B"] as CursorId[]).map((id) => <CursorReadout key={id} id={id} cursor={cursors[id]} active={activeCursor === id} enabled={cursorEnabled[id]} frequencyUnit={frequencyUnit} onSelect={() => setActiveCursor(id)} />)}
        </div>
      </div>
      <svg
        ref={svgRef}
        className="chart"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        preserveAspectRatio="none"
        role="img"
        aria-label="Interactive reactance chart"
        onPointerMove={pointerMove}
        onPointerDown={(event) => {
          if (!cursorEnabled[activeCursor]) return;
          const next = point(event);
          setCursors((current) => ({ ...current, [activeCursor]: next }));
          setDraggingCursor(activeCursor);
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerUp={(event) => { setDragging(null); setDraggingCursor(null); setDraggingResonance(null); if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }}
        onPointerCancel={() => { setDragging(null); setDraggingCursor(null); setDraggingResonance(null); }}
      >
        <defs>
          <clipPath id="plot-clip"><rect x={MARGIN.left} y={MARGIN.top} width={PLOT_W} height={PLOT_H} rx="4" /></clipPath>
        </defs>
        <rect className="plot-bg" x={MARGIN.left} y={MARGIN.top} width={PLOT_W} height={PLOT_H} rx="4" />
        <g clipPath="url(#plot-clip)">
          {minorF.map((f) => <line key={`mf${f}`} className="grid minor vertical" x1={xFor(f, range)} x2={xFor(f, range)} y1={MARGIN.top} y2={MARGIN.top + PLOT_H} />)}
          {minorZ.map((z) => <line key={`mz${z}`} className="grid minor" x1={MARGIN.left} x2={MARGIN.left + PLOT_W} y1={yFor(z, range)} y2={yFor(z, range)} />)}
          {majorF.map((f) => <line key={`f${f}`} className="grid major vertical" x1={xFor(f, range)} x2={xFor(f, range)} y1={MARGIN.top} y2={MARGIN.top + PLOT_H} />)}
          {majorZ.map((z) => <line key={`z${z}`} className="grid major" x1={MARGIN.left} x2={MARGIN.left + PLOT_W} y1={yFor(z, range)} y2={yFor(z, range)} />)}
          {objects.filter((object) => object.visible).map((object) => {
            const selectedPath = selectedId === object.id;
            const resonance = resonanceFrequency(object);
            const idealPath = idealPathFor(object, range);
            return (
              <g key={object.id} className={`object-path ${selectedPath ? "selected" : ""}`}>
                {idealPath && <path className="ideal-path" d={idealPath} stroke={object.color} />}
                {showResonanceGuide && resonance && resonance >= range.fMin && resonance <= range.fMax && (
                  <g className="resonance" transform={`translate(${xFor(resonance, range)} 0)`} onPointerDown={(event) => {
                    event.stopPropagation();
                    onSelect(object.id);
                    setDraggingResonance(object.id);
                    svgRef.current?.setPointerCapture(event.pointerId);
                  }}>
                    <line className="resonance-hit" y1={MARGIN.top} y2={MARGIN.top + PLOT_H} />
                    <line className="resonance-guide" y1={MARGIN.top} y2={MARGIN.top + PLOT_H} stroke={object.color} />
                  </g>
                )}
                <path className="hit-path" d={pathFor(object, range)} onPointerDown={(event) => {
                  event.stopPropagation();
                  onSelect(object.id);
                  if (object.type !== "custom") {
                    setDragging({ object: { ...object }, frequency: point(event).f });
                    svgRef.current?.setPointerCapture(event.pointerId);
                  }
                }} />
                {selectedPath && <path className="selection-path" d={pathFor(object, range)} stroke={object.color} />}
                <path className="visible-path" d={pathFor(object, range)} stroke={object.color} />
                {showPhaseResponse && <path className="phase-path" d={phasePathFor(object, range)} stroke={object.color} />}
              </g>
            );
          })}
          {(["A", "B"] as CursorId[]).map((id) => {
            const measurement = cursors[id];
            if (!cursorEnabled[id]) return null;
            return <g key={id} className={`measurement-cursor cursor-${id.toLowerCase()} ${activeCursor === id ? "active" : ""}`} onPointerDown={(event) => {
              event.stopPropagation();
              setActiveCursor(id);
              setDraggingCursor(id);
              svgRef.current?.setPointerCapture(event.pointerId);
            }}>
              <line className="cursor-line" x1={measurement.x} x2={measurement.x} y1={MARGIN.top} y2={MARGIN.top + PLOT_H} />
              <line className="cursor-line" x1={MARGIN.left} x2={MARGIN.left + PLOT_W} y1={measurement.y} y2={measurement.y} />
              <circle className="cursor-hit" cx={measurement.x} cy={measurement.y} r="15" />
              <circle className="cursor-point" cx={measurement.x} cy={measurement.y} r="6" />
              <text x={measurement.x + 11} y={measurement.y - 10}>{id}</text>
            </g>;
          })}
        </g>
        {majorF.map((f) => <text key={`fl${f}`} className="axis-label x-label" x={xFor(f, range)} y={MARGIN.top + PLOT_H + 30} textAnchor="middle"><PowerLabel value={f * frequencyFactor} unit={frequencyUnit === "rad" ? "rad/s" : "Hz"} /></text>)}
        {majorZ.map((z) => <text key={`zl${z}`} className="axis-label" x={MARGIN.left - 14} y={yFor(z, range) + 4} textAnchor="end"><PowerLabel value={z} unit="Ω" /></text>)}
        {showPhaseResponse && [-180, -90, 0, 90, 180].map((phase) => <g key={`phase-${phase}`} className="phase-axis"><line x1={MARGIN.left + PLOT_W} x2={MARGIN.left + PLOT_W + 6} y1={yForPhase(phase)} y2={yForPhase(phase)} /><text className="axis-label" x={MARGIN.left + PLOT_W + 11} y={yForPhase(phase) + 4}>{phase}°</text></g>)}
        <text className="axis-title" x={MARGIN.left + PLOT_W / 2} y={HEIGHT - 12} textAnchor="middle">{frequencyUnit === "rad" ? "Angular Frequency · rad/s" : "Frequency · Hz"}</text>
        <text className="axis-title" transform={`translate(18 ${MARGIN.top + PLOT_H / 2}) rotate(-90)`} textAnchor="middle">Impedance Magnitude</text>
        {showPhaseResponse && <text className="axis-title" transform={`translate(${WIDTH - 12} ${MARGIN.top + PLOT_H / 2}) rotate(90)`} textAnchor="middle">Phase · degrees</text>}
      </svg>
      <p className="chart-tip">Click to place the active cursor · Drag a cursor or curve to tune it</p>
    </div>
  );
}

function CursorReadout({ id, cursor, active, enabled, frequencyUnit, onSelect }: { id: CursorId; cursor: Cursor; active: boolean; enabled: boolean; frequencyUnit: FrequencyUnit; onSelect: () => void }) {
  const omega = 2 * Math.PI * cursor.f;
  return <button className={`cursor-readout cursor-${id.toLowerCase()} ${active ? "active" : ""} ${enabled ? "" : "disabled"}`} onClick={onSelect}>
    <b>{id}</b>
    {enabled ? <>
      <span><small>{frequencyUnit === "hz" ? "f =" : "ω ="}</small><strong>{frequencyUnit === "hz" ? formatEngineering(cursor.f, "Hz") : formatEngineering(omega, "rad/s")}</strong></span>
      <span><small>R =</small><strong>{formatEngineering(cursor.z, "Ω")}</strong></span>
      <span><small>L =</small><strong>{formatEngineering(cursor.z / omega, "H")}</strong></span>
      <span><small>C =</small><strong>{formatEngineering(1 / (omega * cursor.z), "F")}</strong></span>
    </> : <span className="cursor-off"><small>Cursor =</small><strong>Off</strong></span>}
  </button>;
}
