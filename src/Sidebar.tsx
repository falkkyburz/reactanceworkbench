import { useEffect, useState } from "react";
import { formatEngineering, parseEngineering, UNITS } from "./engineering";
import { circuitLabel, createCircuitNode, cutoffFrequency, PARAMS, qualityFactor, resonanceFrequency, updateQualityFactor, type ChartRange, type CircuitNode, type CircuitObject, type ComponentType, type FrequencyUnit, type ObjectType, type ParameterKey, type Topology } from "./model";

const ADD_OPTIONS: { type: ObjectType; topology: Topology }[] = [
  ...(["R", "L", "C", "RL", "RC", "LC", "RLC"] as ObjectType[]).map((type) => ({ type, topology: "series" as const })),
  { type: "RC", topology: "parallel" },
  { type: "RL", topology: "parallel" },
  { type: "LC", topology: "parallel" },
  { type: "custom", topology: "series" },
];

type Props = {
  objects: CircuitObject[];
  selectedId: string | null;
  onAdd: (type: ObjectType, topology: Topology) => void;
  onSelect: (id: string) => void;
  onUpdate: (object: CircuitObject) => void;
  onDelete: (id: string) => void;
  onClear: () => void;
  onExport: () => void;
  onImport: () => void;
  onReset: () => void;
  range: ChartRange;
  onRangeChange: (range: ChartRange) => void;
  frequencyUnit: FrequencyUnit;
  onFrequencyUnitChange: (unit: FrequencyUnit) => void;
  showResonanceGuide: boolean;
  onShowResonanceGuideChange: (show: boolean) => void;
  showPhaseResponse: boolean;
  onShowPhaseResponseChange: (show: boolean) => void;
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
  const cutoff = selected ? cutoffFrequency(selected) : null;
  const q = selected ? qualityFactor(selected) : null;
  return (
    <aside className="sidebar">
      <header className="brand">
        <div><h1>Reactance Workbench</h1></div>
      </header>
      <div className="sidebar-content">
      <section className="add-section">
        <div className="section-title"><span>Add Object</span><span>{props.objects.length} Active</span></div>
        <div className="add-grid">
          {ADD_OPTIONS.map(({ type, topology }) => <button key={`${topology}-${type}`} className={`add-button type-${type.toLowerCase()}`} onClick={() => props.onAdd(type, topology)}>{circuitLabel(type, topology)}</button>)}
        </div>
      </section>
      <RangeEditor range={props.range} onChange={props.onRangeChange} frequencyUnit={props.frequencyUnit} onFrequencyUnitChange={props.onFrequencyUnitChange} showResonanceGuide={props.showResonanceGuide} onShowResonanceGuideChange={props.onShowResonanceGuideChange} showPhaseResponse={props.showPhaseResponse} onShowPhaseResponseChange={props.onShowPhaseResponseChange} />
      <section className="objects-section">
        <div className="section-title"><span>Objects</span>{props.objects.length > 0 && <button className="text-button" onClick={props.onClear}>Clear</button>}</div>
        <div className="object-list">
          {props.objects.length === 0 && <div className="empty-state"><div>＋</div><p>No Circuit Objects Yet</p></div>}
          {props.objects.map((object) => (
            <div key={object.id} role="button" tabIndex={0} className={`object-row ${props.selectedId === object.id ? "active" : ""}`} onClick={() => props.onSelect(object.id)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); props.onSelect(object.id); } }}>
              <i style={{ background: object.color }} />
              <span className="object-type" aria-label={object.type === "custom" ? "Custom circuit" : undefined}>{object.type === "custom" ? "" : circuitLabel(object.type, object.topology)}</span>
              <span className="object-info"><strong>{object.name}</strong><small>{PARAMS[object.type].map((p) => formatEngineering(object[p]!, UNITS[p], 3)).join(" · ")}</small></span>
              <button className={`object-toggle ${object.visible ? "on" : ""}`} role="switch" aria-checked={object.visible} aria-label={`${object.visible ? "Disable" : "Enable"} ${object.name}`} title={`${object.visible ? "Disable" : "Enable"} ${object.name}`} onClick={(event) => { event.stopPropagation(); props.onUpdate({ ...object, visible: !object.visible }); }}><span className="object-switch-track"><span className="object-switch-thumb" /></span></button>
              <button className="delete" aria-label={`Delete ${object.name}`} title={`Delete ${object.name}`} onClick={(event) => { event.stopPropagation(); props.onDelete(object.id); }}>×</button>
            </div>
          ))}
        </div>
      </section>
      {selected && (
        <section className="editor">
          <div className="section-title"><span>Edit Selection</span><span className="selection-type" style={{ color: selected.color }}>{circuitLabel(selected.type, selected.topology)}</span></div>
          <label className="field"><span>Name</span><input value={selected.name} onChange={(e) => props.onUpdate({ ...selected, name: e.target.value })} /></label>
          {PARAMS[selected.type].map((parameter) => <ParameterField key={`${selected.id}-${parameter}`} object={selected} parameter={parameter} onUpdate={props.onUpdate} />)}
          {selected.type === "custom" && selected.circuit && <CircuitTreeEditor object={selected} onUpdate={props.onUpdate} />}
          {q !== null && <QualityField object={selected} value={q} onUpdate={props.onUpdate} />}
          {resonance && <label className="field resonance-field"><span>Resonance</span><input readOnly aria-readonly="true" aria-label={`Resonance In ${props.frequencyUnit === "hz" ? "Hz" : "Radians Per Second"}`} value={props.frequencyUnit === "hz" ? formatEngineering(resonance, "Hz") : formatEngineering(2 * Math.PI * resonance, "rad/s")} /></label>}
          {cutoff && <label className="field resonance-field"><span>Cutoff Frequency</span><input readOnly aria-readonly="true" aria-label={`Cutoff Frequency In ${props.frequencyUnit === "hz" ? "Hz" : "Radians Per Second"}`} value={props.frequencyUnit === "hz" ? formatEngineering(cutoff, "Hz") : formatEngineering(2 * Math.PI * cutoff, "rad/s")} /></label>}
          <label className="color-field"><span>Curve Color</span><input type="color" value={selected.color} onChange={(e) => props.onUpdate({ ...selected, color: e.target.value })} /></label>
        </section>
      )}
      </div>
      <footer className="sidebar-footer">
        <button onClick={props.onImport}>Import Json</button><button onClick={props.onExport}>Export Json</button><button onClick={props.onReset}>Reset</button>
        <a className="repo-link" href="https://github.com/falkkyburz/reactanceworkbench" target="_blank" rel="noreferrer" aria-label="Reactance Workbench on GitHub">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 .7A11.5 11.5 0 0 0 8.36 23.1c.58.1.79-.25.79-.56v-2.23c-3.22.7-3.9-1.37-3.9-1.37-.52-1.34-1.29-1.7-1.29-1.7-1.05-.72.08-.7.08-.7 1.17.08 1.78 1.2 1.78 1.2 1.04 1.78 2.72 1.27 3.38.97.1-.75.4-1.27.74-1.56-2.57-.29-5.28-1.28-5.28-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.16 1.18a10.9 10.9 0 0 1 5.76 0c2.2-1.49 3.16-1.18 3.16-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.71 5.39-5.29 5.68.42.36.79 1.06.79 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .7Z" /></svg>
          GitHub Repository
        </a>
      </footer>
    </aside>
  );
}

function updateNode(root: CircuitNode, id: string, update: (node: CircuitNode) => CircuitNode): CircuitNode {
  if (root.id === id) return update(root);
  return root.kind === "group" ? { ...root, children: root.children.map((child) => updateNode(child, id, update)) } : root;
}

function removeNode(root: CircuitNode, id: string): CircuitNode {
  if (root.kind !== "group") return root;
  const containsTarget = root.children.some((child) => child.id === id);
  if (containsTarget) return root.children.length > 1 ? { ...root, children: root.children.filter((child) => child.id !== id) } : root;
  return { ...root, children: root.children.map((child) => removeNode(child, id)) };
}

function moveNode(root: CircuitNode, id: string, direction: -1 | 1): CircuitNode {
  if (root.kind !== "group") return root;
  const index = root.children.findIndex((child) => child.id === id);
  if (index >= 0) {
    const target = index + direction;
    if (target < 0 || target >= root.children.length) return root;
    const children = [...root.children];
    [children[index], children[target]] = [children[target], children[index]];
    return { ...root, children };
  }
  return { ...root, children: root.children.map((child) => moveNode(child, id, direction)) };
}

function CircuitTreeEditor({ object, onUpdate }: { object: CircuitObject; onUpdate: (object: CircuitObject) => void }) {
  const circuit = object.circuit!;
  const change = (next: CircuitNode) => onUpdate({ ...object, circuit: next });
  return <div className="circuit-editor">
    <div className="circuit-editor-title"><span>Circuit structure</span><small>Nested two-terminal groups</small></div>
    <CircuitNodeEditor node={circuit} root onChange={(id, fn) => change(updateNode(circuit, id, fn))} onRemove={(id) => change(removeNode(circuit, id))} onMove={(id, direction) => change(moveNode(circuit, id, direction))} />
    <p className="circuit-note">Custom curves can be selected, but are not draggable.</p>
  </div>;
}

function CircuitNodeEditor({ node, root = false, canMoveUp = false, canMoveDown = false, onChange, onRemove, onMove }: { node: CircuitNode; root?: boolean; canMoveUp?: boolean; canMoveDown?: boolean; onChange: (id: string, update: (node: CircuitNode) => CircuitNode) => void; onRemove: (id: string) => void; onMove: (id: string, direction: -1 | 1) => void }) {
  if (node.kind === "component") return <ComponentNodeEditor node={node} canMoveUp={canMoveUp} canMoveDown={canMoveDown} onChange={onChange} onRemove={onRemove} onMove={onMove} />;
  const addComponent = (component: ComponentType) => onChange(node.id, (current) => current.kind === "group" ? { ...current, children: [...current.children, createCircuitNode(component)] } : current);
  const addGroup = () => onChange(node.id, (current) => current.kind === "group" ? { ...current, children: [...current.children, { id: crypto.randomUUID(), kind: "group", topology: current.topology === "series" ? "parallel" : "series", children: [createCircuitNode("R")] }] } : current);
  return <div className="circuit-group">
    <div className="circuit-node-row">
      <select aria-label="Group topology" value={node.topology} onChange={(event) => onChange(node.id, (current) => current.kind === "group" ? { ...current, topology: event.target.value as Topology } : current)}><option value="series">Series</option><option value="parallel">Parallel</option></select>
      {!root && <TreeControls label="group" canMoveUp={canMoveUp} canMoveDown={canMoveDown} onMove={(direction) => onMove(node.id, direction)} onDelete={() => onRemove(node.id)} />}
    </div>
    <div className="circuit-children">{node.children.map((child, index) => <CircuitNodeEditor key={child.id} node={child} canMoveUp={index > 0} canMoveDown={index < node.children.length - 1} onChange={onChange} onRemove={onRemove} onMove={onMove} />)}</div>
    <div className="circuit-add"><button onClick={() => addComponent("R")}>+ R</button><button onClick={() => addComponent("L")}>+ L</button><button onClick={() => addComponent("C")}>+ C</button><button onClick={addGroup}>+ Group</button></div>
  </div>;
}

function ComponentNodeEditor({ node, canMoveUp, canMoveDown, onChange, onRemove, onMove }: { node: Extract<CircuitNode, { kind: "component" }>; canMoveUp: boolean; canMoveDown: boolean; onChange: (id: string, update: (node: CircuitNode) => CircuitNode) => void; onRemove: (id: string) => void; onMove: (id: string, direction: -1 | 1) => void }) {
  const unit = UNITS[node.component.toLowerCase() as ParameterKey];
  const [text, setText] = useState(formatEngineering(node.value, unit));
  const [invalid, setInvalid] = useState(false);
  useEffect(() => setText(formatEngineering(node.value, unit)), [node.value, unit]);
  const commit = () => { const value = parseEngineering(text); if (value === null) { setInvalid(true); return; } setInvalid(false); onChange(node.id, (current) => current.kind === "component" ? { ...current, value } : current); };
  return <div className="circuit-node-row component-node">
    <select aria-label="Component type" value={node.component} onChange={(event) => onChange(node.id, (current) => current.kind === "component" ? { ...current, component: event.target.value as ComponentType } : current)}><option>R</option><option>L</option><option>C</option></select>
    <input className={invalid ? "invalid" : ""} aria-label={`${node.component} value`} value={text} onChange={(event) => setText(event.target.value)} onBlur={commit} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
    <TreeControls label="component" canMoveUp={canMoveUp} canMoveDown={canMoveDown} onMove={(direction) => onMove(node.id, direction)} onDelete={() => onRemove(node.id)} />
  </div>;
}

function TreeControls({ label, canMoveUp, canMoveDown, onMove, onDelete }: { label: string; canMoveUp: boolean; canMoveDown: boolean; onMove: (direction: -1 | 1) => void; onDelete: () => void }) {
  return <span className="tree-controls">
    <button disabled={!canMoveUp} aria-label={`Move ${label} up`} title="Move up" onClick={() => onMove(-1)}>↑</button>
    <button disabled={!canMoveDown} aria-label={`Move ${label} down`} title="Move down" onClick={() => onMove(1)}>↓</button>
    <button className="tree-delete" aria-label={`Delete ${label}`} title={`Delete ${label}`} onClick={onDelete}>×</button>
  </span>;
}

function RangeEditor({ range, onChange, frequencyUnit, onFrequencyUnitChange, showResonanceGuide, onShowResonanceGuideChange, showPhaseResponse, onShowPhaseResponseChange }: { range: ChartRange; onChange: (range: ChartRange) => void; frequencyUnit: FrequencyUnit; onFrequencyUnitChange: (unit: FrequencyUnit) => void; showResonanceGuide: boolean; onShowResonanceGuideChange: (show: boolean) => void; showPhaseResponse: boolean; onShowPhaseResponseChange: (show: boolean) => void }) {
  const fields: { rangeKey: keyof ChartRange; label: string; unit: string }[] = [
    { rangeKey: "fMin", label: "X Min", unit: frequencyUnit === "hz" ? "Hz" : "rad/s" }, { rangeKey: "fMax", label: "X Max", unit: frequencyUnit === "hz" ? "Hz" : "rad/s" },
    { rangeKey: "zMin", label: "Y Min", unit: "Ω" }, { rangeKey: "zMax", label: "Y Max", unit: "Ω" },
  ];
  return <details className="settings-section">
    <summary><span>Settings</span><i /></summary>
    <div className="settings-content">
      <div className="setting-row"><span>Frequency Unit</span><div className="unit-toggle"><button className={frequencyUnit === "hz" ? "active" : ""} onClick={() => onFrequencyUnitChange("hz")}>Hz</button><button className={frequencyUnit === "rad" ? "active" : ""} onClick={() => onFrequencyUnitChange("rad")}>rad/s</button></div></div>
      <div className="setting-row"><span>Resonance Guide</span><button className={`settings-switch ${showResonanceGuide ? "on" : ""}`} role="switch" aria-checked={showResonanceGuide} aria-label={`${showResonanceGuide ? "Disable" : "Enable"} Resonance Guide`} onClick={() => onShowResonanceGuideChange(!showResonanceGuide)}><span className="object-switch-track"><span className="object-switch-thumb" /></span></button></div>
      <div className="setting-row"><span>Phase Response</span><button className={`settings-switch ${showPhaseResponse ? "on" : ""}`} role="switch" aria-checked={showPhaseResponse} aria-label={`${showPhaseResponse ? "Disable" : "Enable"} Phase Response`} onClick={() => onShowPhaseResponseChange(!showPhaseResponse)}><span className="object-switch-track"><span className="object-switch-thumb" /></span></button></div>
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
  const adjustDecade = (factor: number) => {
    const next = { ...range, [rangeKey]: range[rangeKey] * factor };
    if (next.fMin >= next.fMax || next.zMin >= next.zMax) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    onChange(next);
  };
  return <div className="range-field"><label htmlFor={`range-${rangeKey}`}>{label}</label><span className="range-input-control"><input id={`range-${rangeKey}`} className={invalid ? "invalid" : ""} value={text} onChange={(event) => setText(event.target.value)} onBlur={commit} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} /><span className="range-stepper"><button type="button" aria-label={`Increase ${label} By One Decade`} title="Multiply By 10" onClick={() => adjustDecade(10)}>↑</button><button type="button" aria-label={`Decrease ${label} By One Decade`} title="Divide By 10" onClick={() => adjustDecade(0.1)}>↓</button></span></span></div>;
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
  return <label className="field"><span>Q <small>Quality Factor · Adjusts R</small></span><input className={invalid ? "invalid" : ""} value={text} onChange={(event) => setText(event.target.value)} onBlur={commit} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} /></label>;
}
