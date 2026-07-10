import { useEffect, useState } from "react";
import { formatEngineering, parseEngineering, UNITS } from "./engineering";
import { PARAMS, qualityFactor, resonanceFrequency, updateQualityFactor, type ChartRange, type CircuitObject, type FrequencyUnit, type ObjectType, type ParameterKey } from "./model";

const TYPES: ObjectType[] = ["R", "L", "C", "RL", "RC", "LC", "RLC"];

type Props = {
  objects: CircuitObject[];
  selectedId: string | null;
  onAdd: (type: ObjectType) => void;
  onSelect: (id: string) => void;
  onUpdate: (object: CircuitObject) => void;
  onDelete: (id: string) => void;
  onClear: () => void;
  onExport: () => void;
  onImport: () => void;
  range: ChartRange;
  onRangeChange: (range: ChartRange) => void;
  frequencyUnit: FrequencyUnit;
  onFrequencyUnitChange: (unit: FrequencyUnit) => void;
};

function ParameterField({ object, parameter, onUpdate }: { object: CircuitObject; parameter: ParameterKey; onUpdate: (object: CircuitObject) => void }) {
  const value = object[parameter]!;
  const [text, setText] = useState(formatEngineering(value, UNITS[parameter]));
  const [invalid, setInvalid] = useState(false);
  useEffect(() => setText(formatEngineering(value, UNITS[parameter])), [value, parameter]);
  const commit = () => {
    const parsed = parseEngineering(text);
    if (parsed === null) { setInvalid(true); return; }
    setInvalid(false);
    onUpdate({ ...object, [parameter]: parsed });
    setText(formatEngineering(parsed, UNITS[parameter]));
  };
  return (
    <label className="field">
      <span>{parameter.toUpperCase()} <small>{parameter === "r" ? "Resistance" : parameter === "l" ? "Inductance" : "Capacitance"}</small></span>
      <input className={invalid ? "invalid" : ""} value={text} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
    </label>
  );
}

export function Sidebar(props: Props) {
  const selected = props.objects.find((object) => object.id === props.selectedId) ?? null;
  const resonance = selected ? resonanceFrequency(selected) : null;
  const q = selected ? qualityFactor(selected) : null;
  return (
    <aside className="sidebar">
      <header className="brand">
        <div className="brand-mark"><span /><span /><span /></div>
        <div><h1>Reactance</h1><p>Workbench</p></div>
      </header>
      <section className="add-section">
        <div className="section-title"><span>Add object</span><span>{props.objects.length} ACTIVE</span></div>
        <div className="add-grid">
          {TYPES.map((type) => <button key={type} className={`add-button type-${type.toLowerCase()}`} onClick={() => props.onAdd(type)}><b>＋</b>{type}</button>)}
        </div>
      </section>
      <RangeEditor range={props.range} onChange={props.onRangeChange} frequencyUnit={props.frequencyUnit} onFrequencyUnitChange={props.onFrequencyUnitChange} />
      <section className="objects-section">
        <div className="section-title"><span>Objects</span>{props.objects.length > 0 && <button className="text-button" onClick={props.onClear}>Clear</button>}</div>
        <div className="object-list">
          {props.objects.length === 0 && <div className="empty-state"><div>＋</div><p>No circuit objects yet</p><span>Add one above to begin plotting.</span></div>}
          {props.objects.map((object) => (
            <div key={object.id} role="button" tabIndex={0} className={`object-row ${props.selectedId === object.id ? "active" : ""}`} onClick={() => props.onSelect(object.id)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); props.onSelect(object.id); } }}>
              <i style={{ background: object.color }} />
              <span className="object-type">{object.type}</span>
              <span className="object-info"><strong>{object.name}</strong><small>{PARAMS[object.type].map((p) => formatEngineering(object[p]!, UNITS[p], 3)).join(" · ")}</small></span>
              <button className={`object-toggle ${object.visible ? "on" : ""}`} role="switch" aria-checked={object.visible} aria-label={`${object.visible ? "Disable" : "Enable"} ${object.name}`} title={`${object.visible ? "Disable" : "Enable"} ${object.name}`} onClick={(event) => { event.stopPropagation(); props.onUpdate({ ...object, visible: !object.visible }); }}><span className="object-switch-track"><span className="object-switch-thumb" /></span></button>
              <button className="delete" aria-label={`Delete ${object.name}`} title={`Delete ${object.name}`} onClick={(event) => { event.stopPropagation(); props.onDelete(object.id); }}>×</button>
            </div>
          ))}
        </div>
      </section>
      {selected && (
        <section className="editor">
          <div className="section-title"><span>Edit selection</span><span className="selection-type" style={{ color: selected.color }}>{selected.type}</span></div>
          <label className="field"><span>NAME</span><input value={selected.name} onChange={(e) => props.onUpdate({ ...selected, name: e.target.value })} /></label>
          {PARAMS[selected.type].map((parameter) => <ParameterField key={`${selected.id}-${parameter}`} object={selected} parameter={parameter} onUpdate={props.onUpdate} />)}
          {q !== null && <QualityField object={selected} value={q} onUpdate={props.onUpdate} />}
          {resonance && <div className="resonance-card"><span>RESONANCE</span><strong>{formatEngineering(resonance, "Hz")}</strong><small>{formatEngineering(2 * Math.PI * resonance, "rad/s")}</small></div>}
          <label className="color-field"><span>CURVE COLOR</span><input type="color" value={selected.color} onChange={(e) => props.onUpdate({ ...selected, color: e.target.value })} /></label>
        </section>
      )}
      <footer className="sidebar-footer"><button onClick={props.onImport}>Import JSON</button><button onClick={props.onExport}>Export JSON</button></footer>
    </aside>
  );
}

function RangeEditor({ range, onChange, frequencyUnit, onFrequencyUnitChange }: { range: ChartRange; onChange: (range: ChartRange) => void; frequencyUnit: FrequencyUnit; onFrequencyUnitChange: (unit: FrequencyUnit) => void }) {
  const fields: { rangeKey: keyof ChartRange; label: string; unit: string }[] = [
    { rangeKey: "fMin", label: "X MIN", unit: frequencyUnit === "hz" ? "Hz" : "rad/s" }, { rangeKey: "fMax", label: "X MAX", unit: frequencyUnit === "hz" ? "Hz" : "rad/s" },
    { rangeKey: "zMin", label: "Y MIN", unit: "Ω" }, { rangeKey: "zMax", label: "Y MAX", unit: "Ω" },
  ];
  return <details className="settings-section">
    <summary><span>Settings</span><i /></summary>
    <div className="settings-content">
      <div className="setting-row"><span>FREQUENCY UNIT</span><div className="unit-toggle"><button className={frequencyUnit === "hz" ? "active" : ""} onClick={() => onFrequencyUnitChange("hz")}>Hz</button><button className={frequencyUnit === "rad" ? "active" : ""} onClick={() => onFrequencyUnitChange("rad")}>rad/s</button></div></div>
      <div className="section-title range-title"><span>Axis range</span><span>LOG SCALE</span></div>
      <div className="range-grid">{fields.map((field) => <RangeField key={field.rangeKey} {...field} range={range} onChange={onChange} frequencyUnit={frequencyUnit} />)}</div>
    </div>
  </details>;
}

function RangeField({ rangeKey, label, unit, range, onChange, frequencyUnit }: { rangeKey: keyof ChartRange; label: string; unit: string; range: ChartRange; onChange: (range: ChartRange) => void; frequencyUnit: FrequencyUnit }) {
  const isFrequency = rangeKey === "fMin" || rangeKey === "fMax";
  const displayValue = isFrequency && frequencyUnit === "rad" ? range[rangeKey] * 2 * Math.PI : range[rangeKey];
  const [text, setText] = useState(formatEngineering(displayValue, unit));
  const [invalid, setInvalid] = useState(false);
  useEffect(() => setText(formatEngineering(isFrequency && frequencyUnit === "rad" ? range[rangeKey] * 2 * Math.PI : range[rangeKey], unit)), [range, rangeKey, unit, frequencyUnit, isFrequency]);
  const commit = () => {
    const value = parseEngineering(text);
    const internalValue = value !== null && isFrequency && frequencyUnit === "rad" ? value / (2 * Math.PI) : value;
    const next = { ...range, [rangeKey]: internalValue } as ChartRange;
    const valid = value !== null && next.fMin < next.fMax && next.zMin < next.zMax;
    if (!valid) { setInvalid(true); return; }
    setInvalid(false); onChange(next); setText(formatEngineering(value, unit));
  };
  return <label className="range-field"><span>{label}</span><input className={invalid ? "invalid" : ""} value={text} onChange={(event) => setText(event.target.value)} onBlur={commit} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} /></label>;
}

function QualityField({ object, value, onUpdate }: { object: CircuitObject; value: number; onUpdate: (object: CircuitObject) => void }) {
  const [text, setText] = useState(String(Number(value.toPrecision(5))));
  const [invalid, setInvalid] = useState(false);
  useEffect(() => setText(String(Number(value.toPrecision(5)))), [value]);
  const commit = () => {
    const parsed = Number(text);
    if (!Number.isFinite(parsed) || parsed <= 0) { setInvalid(true); return; }
    setInvalid(false);
    onUpdate(updateQualityFactor(object, parsed));
  };
  return <label className="field"><span>Q <small>Quality factor · adjusts R</small></span><input className={invalid ? "invalid" : ""} value={text} onChange={(event) => setText(event.target.value)} onBlur={commit} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} /></label>;
}
