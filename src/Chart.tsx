import { useEffect, useMemo, useRef, useState } from "react";
import { formatEngineering } from "./engineering";
import { impedance, resonanceFrequency, updateFromDrag, type ChartRange, type CircuitObject, type FrequencyUnit } from "./model";

const WIDTH = 1200;
const HEIGHT = 760;
const MARGIN = { top: 28, right: 28, bottom: 62, left: 82 };
const PLOT_W = WIDTH - MARGIN.left - MARGIN.right;
const PLOT_H = HEIGHT - MARGIN.top - MARGIN.bottom;
const log = Math.log10;
const xFor = (f: number, range: ChartRange) => MARGIN.left + ((log(f) - log(range.fMin)) / (log(range.fMax) - log(range.fMin))) * PLOT_W;
const yFor = (z: number, range: ChartRange) => MARGIN.top + (1 - (log(z) - log(range.zMin)) / (log(range.zMax) - log(range.zMin))) * PLOT_H;
const fFor = (x: number, range: ChartRange) => 10 ** (log(range.fMin) + ((x - MARGIN.left) / PLOT_W) * (log(range.fMax) - log(range.fMin)));
const zFor = (y: number, range: ChartRange) => 10 ** (log(range.zMax) - ((y - MARGIN.top) / PLOT_H) * (log(range.zMax) - log(range.zMin)));
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

type Props = {
  objects: CircuitObject[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onUpdate: (object: CircuitObject) => void;
  range: ChartRange;
  frequencyUnit: FrequencyUnit;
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

const SUPER_DIGITS: Record<string, string> = { "-": "⁻", "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" };
function powerLabel(value: number, unit: string): string {
  const exponent = String(Math.round(log(value))).split("").map((character) => SUPER_DIGITS[character]).join("");
  return `10${exponent} ${unit}`;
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
  const omega = 2 * Math.PI * frequencyHz;
  const r = object.r ?? 0;
  const xl = omega * (object.l ?? 0);
  const xc = object.c ? 1 / (omega * object.c) : 0;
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

export function Chart({ objects, selectedId, onSelect, onUpdate, range, frequencyUnit }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<Cursor | null>(null);
  const [cursors, setCursors] = useState<Record<CursorId, Cursor>>({ A: cursorAt(1e3, 1e3, range), B: cursorAt(1e6, 100, range) });
  const [cursorEnabled, setCursorEnabled] = useState<Record<CursorId, boolean>>({ A: false, B: false });
  const [activeCursor, setActiveCursor] = useState<CursorId>("A");
  const [draggingCursor, setDraggingCursor] = useState<CursorId | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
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

  const point = (event: React.PointerEvent<SVGSVGElement>): Cursor => {
    const rect = svgRef.current!.getBoundingClientRect();
    const x = clamp(((event.clientX - rect.left) / rect.width) * WIDTH, MARGIN.left, MARGIN.left + PLOT_W);
    const y = clamp(((event.clientY - rect.top) / rect.height) * HEIGHT, MARGIN.top, MARGIN.top + PLOT_H);
    return { x, y, f: fFor(x, range), z: zFor(y, range) };
  };

  const pointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const next = point(event);
    setHover(next);
    if (draggingCursor) setCursors((current) => ({ ...current, [draggingCursor]: next }));
    if (dragging) {
      const object = objects.find((candidate) => candidate.id === dragging);
      if (object) onUpdate(updateFromDrag(object, next.f, next.z));
    }
  };

  return (
    <div className="chart-shell">
      <div className="chart-heading">
        <div>
          <span className="eyebrow">LOG–LOG IMPEDANCE MAP</span>
          <h2>Frequency response</h2>
        </div>
        <div className="legend" aria-label="Chart legend">
          <span><i className="legend-r" />R</span>
          <span><i className="legend-l" />L</span>
          <span><i className="legend-c" />C</span>
        </div>
      </div>
      <div className="cursor-selector" aria-label="Measurement cursor selection">
        <span>PLACE CURSOR</span>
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
      <svg
        ref={svgRef}
        className="chart"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label="Interactive reactance chart"
        onPointerMove={pointerMove}
        onPointerLeave={() => { if (!dragging && !draggingCursor) setHover(null); }}
        onPointerDown={(event) => {
          if (!cursorEnabled[activeCursor]) return;
          const next = point(event);
          setCursors((current) => ({ ...current, [activeCursor]: next }));
          setDraggingCursor(activeCursor);
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerUp={(event) => { setDragging(null); setDraggingCursor(null); if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }}
        onPointerCancel={() => { setDragging(null); setDraggingCursor(null); }}
        onClick={(event) => { if (event.target === event.currentTarget) onSelect(null); }}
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
                <path className="hit-path" d={pathFor(object, range)} onPointerDown={(event) => {
                  event.stopPropagation();
                  onSelect(object.id);
                  setDragging(object.id);
                  svgRef.current?.setPointerCapture(event.pointerId);
                }} />
                {selectedPath && <path className="selection-path" d={pathFor(object, range)} stroke={object.color} />}
                <path className="visible-path" d={pathFor(object, range)} stroke={object.color} />
                {resonance && resonance >= range.fMin && resonance <= range.fMax && (
                  <g className="resonance" transform={`translate(${xFor(resonance, range)} 0)`}>
                    <line y1={MARGIN.top} y2={MARGIN.top + PLOT_H} stroke={object.color} />
                    <circle cy={MARGIN.top + PLOT_H - 6} r="5" fill={object.color} />
                  </g>
                )}
              </g>
            );
          })}
          {hover && (
            <g className="crosshair" pointerEvents="none">
              <line x1={hover.x} x2={hover.x} y1={MARGIN.top} y2={MARGIN.top + PLOT_H} />
              <line x1={MARGIN.left} x2={MARGIN.left + PLOT_W} y1={hover.y} y2={hover.y} />
            </g>
          )}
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
        {majorF.map((f) => <text key={`fl${f}`} className="axis-label x-label" x={xFor(f, range)} y={MARGIN.top + PLOT_H + 30} textAnchor="middle">{powerLabel(f * frequencyFactor, frequencyUnit === "rad" ? "rad/s" : "Hz")}</text>)}
        {majorZ.map((z) => <text key={`zl${z}`} className="axis-label" x={MARGIN.left - 14} y={yFor(z, range) + 4} textAnchor="end">{powerLabel(z, "Ω")}</text>)}
        <text className="axis-title" x={MARGIN.left + PLOT_W / 2} y={HEIGHT - 10} textAnchor="middle">{frequencyUnit === "rad" ? "ANGULAR FREQUENCY · RAD/S" : "FREQUENCY · HZ"}</text>
        <text className="axis-title" transform={`translate(18 ${MARGIN.top + PLOT_H / 2}) rotate(-90)`} textAnchor="middle">IMPEDANCE MAGNITUDE</text>
      </svg>
      <div className="cursor-readouts">
        {(["A", "B"] as CursorId[]).map((id) => <CursorReadout key={id} id={id} cursor={cursors[id]} active={activeCursor === id} enabled={cursorEnabled[id]} onSelect={() => setActiveCursor(id)} />)}
      </div>
      <p className="chart-tip">Click to place the active cursor · Drag a cursor or curve to tune it</p>
    </div>
  );
}

function CursorReadout({ id, cursor, active, enabled, onSelect }: { id: CursorId; cursor: Cursor; active: boolean; enabled: boolean; onSelect: () => void }) {
  const omega = 2 * Math.PI * cursor.f;
  return <button className={`cursor-readout cursor-${id.toLowerCase()} ${active ? "active" : ""} ${enabled ? "" : "disabled"}`} onClick={onSelect}>
    <b>{id}</b>
    {enabled ? <>
      <span><small>f</small><strong>{formatEngineering(cursor.f, "Hz")}</strong></span>
      <span><small>ω</small><strong>{formatEngineering(omega, "rad/s")}</strong></span>
      <span><small>R</small><strong>{formatEngineering(cursor.z, "Ω")}</strong></span>
      <span><small>L</small><strong>{formatEngineering(cursor.z / omega, "H")}</strong></span>
      <span><small>C</small><strong>{formatEngineering(1 / (omega * cursor.z), "F")}</strong></span>
    </> : <span className="cursor-off"><small>MEASUREMENT</small><strong>OFF</strong></span>}
  </button>;
}
