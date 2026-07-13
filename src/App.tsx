import { useEffect, useRef, useState } from "react";
import { Chart } from "./Chart";
import { Sidebar } from "./Sidebar";
import { createCustomObject, createObject, PARAMS, TYPE_COLORS, type ChartRange, type CircuitNode, type CircuitObject, type FrequencyUnit, type ObjectType, type Topology } from "./model";

const STORAGE_KEY = "reactance-workbench-v1";

const starterObjects: CircuitObject[] = [
  { id: "starter-rlc", name: "RLC", type: "RLC", topology: "series", r: 100, l: 1e-3, c: 1e-6, color: TYPE_COLORS.RLC, visible: true },
];

const defaultRange: ChartRange = { fMin: 10, fMax: 1e9, zMin: 1e-3, zMax: 1e7 };

function freshStarterObjects(): CircuitObject[] {
  return starterObjects.map((object) => ({ ...object }));
}

function normalizeObject(object: CircuitObject): CircuitObject {
  return { ...object, topology: object.topology === "parallel" ? "parallel" : "series" };
}

function loadObjects(): CircuitObject[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return freshStarterObjects();
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) ? parsed.map(normalizeObject) : freshStarterObjects();
  } catch { return freshStarterObjects(); }
}

function validImport(value: unknown): value is CircuitObject[] {
  if (!Array.isArray(value)) return false;
  return value.every((item) => {
    if (!item || typeof item !== "object") return false;
    const object = item as CircuitObject;
    if (!PARAMS[object.type] || typeof object.id !== "string" || typeof object.name !== "string") return false;
    if (object.type === "custom") return validCircuitNode(object.circuit);
    return PARAMS[object.type].every((parameter) => typeof object[parameter] === "number" && object[parameter]! > 0);
  });
}

function validCircuitNode(value: unknown): value is CircuitNode {
  if (!value || typeof value !== "object") return false;
  const node = value as CircuitNode;
  if (typeof node.id !== "string") return false;
  if (node.kind === "component") return ["R", "L", "C"].includes(node.component) && typeof node.value === "number" && node.value > 0;
  return node.kind === "group" && (node.topology === "series" || node.topology === "parallel") && Array.isArray(node.children) && node.children.length > 0 && node.children.every(validCircuitNode);
}

export default function App() {
  const [objects, setObjects] = useState<CircuitObject[]>(loadObjects);
  const [selectedId, setSelectedId] = useState<string | null>(objects[0]?.id ?? null);
  const [range, setRange] = useState<ChartRange>(defaultRange);
  const [frequencyUnit, setFrequencyUnit] = useState<FrequencyUnit>("hz");
  const [showResonanceGuide, setShowResonanceGuide] = useState(true);
  const [showPhaseResponse, setShowPhaseResponse] = useState(true);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => localStorage.setItem(STORAGE_KEY, JSON.stringify(objects)), [objects]);
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if ((event.key === "Delete" || event.key === "Backspace") && selectedId && !(event.target instanceof HTMLInputElement)) {
        setObjects((current) => current.filter((object) => object.id !== selectedId));
        setSelectedId(null);
      }
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [selectedId]);

  const addObject = (type: ObjectType, topology: Topology) => {
    const count = objects.filter((object) => object.type === type && object.topology === topology).length + 1;
    const object = type === "custom" ? createCustomObject(count) : createObject(type, count, topology);
    setObjects((current) => [...current, object]);
    setSelectedId(object.id);
  };
  const updateObject = (next: CircuitObject) => setObjects((current) => current.map((object) => object.id === next.id ? next : object));
  const deleteObject = (id: string) => {
    setObjects((current) => current.filter((object) => object.id !== id));
    if (selectedId === id) setSelectedId(null);
  };
  const resetWorkspace = () => {
    const next = freshStarterObjects();
    setObjects(next);
    setSelectedId(next[0].id);
    setRange(defaultRange);
    setFrequencyUnit("hz");
    setShowResonanceGuide(true);
    setShowPhaseResponse(true);
  };
  const exportJson = () => {
    const blob = new Blob([JSON.stringify(objects, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "reactance-workbench.json";
    anchor.click();
    URL.revokeObjectURL(url);
  };
  const importJson = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!validImport(parsed)) throw new Error("Invalid workspace");
      const imported = parsed.map(normalizeObject);
      setObjects(imported);
      setSelectedId(imported[0]?.id ?? null);
    } catch { window.alert("This file is not a valid Reactance Workbench export."); }
    event.target.value = "";
  };

  return (
    <main className="app">
      <Sidebar
        objects={objects}
        selectedId={selectedId}
        onAdd={addObject}
        onSelect={setSelectedId}
        onUpdate={updateObject}
        onDelete={deleteObject}
        onClear={() => { setObjects([]); setSelectedId(null); }}
        onExport={exportJson}
        onImport={() => fileInput.current?.click()}
        onReset={resetWorkspace}
        range={range}
        onRangeChange={setRange}
        frequencyUnit={frequencyUnit}
        onFrequencyUnitChange={setFrequencyUnit}
        showResonanceGuide={showResonanceGuide}
        onShowResonanceGuideChange={setShowResonanceGuide}
        showPhaseResponse={showPhaseResponse}
        onShowPhaseResponseChange={setShowPhaseResponse}
      />
      <section className="workspace">
        <div className="sr-only">
          <h2>Interactive reactance and RLC impedance chart</h2>
          <p>Plot resistance, inductance and capacitance across frequency, analyze series RL, RC, LC and RLC circuits, and measure resonance and quality factor.</p>
        </div>
        <Chart objects={objects} selectedId={selectedId} onSelect={setSelectedId} onUpdate={updateObject} range={range} frequencyUnit={frequencyUnit} showResonanceGuide={showResonanceGuide} showPhaseResponse={showPhaseResponse} />
      </section>
      <input ref={fileInput} hidden type="file" accept="application/json,.json" onChange={importJson} />
    </main>
  );
}
