import { useEffect, useRef, useState } from "react";
import { Chart } from "./Chart";
import { Sidebar } from "./Sidebar";
import { createObject, PARAMS, TYPE_COLORS, type ChartRange, type CircuitObject, type FrequencyUnit, type ObjectType } from "./model";

const STORAGE_KEY = "reactance-workbench-v1";

const starterObjects: CircuitObject[] = [
  { id: "starter-r", name: "R1", type: "R", r: 100, color: TYPE_COLORS.R, visible: true },
  { id: "starter-l", name: "L1", type: "L", l: 1e-3, color: TYPE_COLORS.L, visible: true },
  { id: "starter-c", name: "C1", type: "C", c: 1e-6, color: TYPE_COLORS.C, visible: true },
];

function loadObjects(): CircuitObject[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return starterObjects;
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) ? parsed : starterObjects;
  } catch { return starterObjects; }
}

function validImport(value: unknown): value is CircuitObject[] {
  if (!Array.isArray(value)) return false;
  return value.every((item) => {
    if (!item || typeof item !== "object") return false;
    const object = item as CircuitObject;
    if (!PARAMS[object.type] || typeof object.id !== "string" || typeof object.name !== "string") return false;
    return PARAMS[object.type].every((parameter) => typeof object[parameter] === "number" && object[parameter]! > 0);
  });
}

export default function App() {
  const [objects, setObjects] = useState<CircuitObject[]>(loadObjects);
  const [selectedId, setSelectedId] = useState<string | null>(objects[0]?.id ?? null);
  const [range, setRange] = useState<ChartRange>({ fMin: 10, fMax: 1e9, zMin: 1e-3, zMax: 1e7 });
  const [frequencyUnit, setFrequencyUnit] = useState<FrequencyUnit>("hz");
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

  const addObject = (type: ObjectType) => {
    const count = objects.filter((object) => object.type === type).length + 1;
    const object = createObject(type, count);
    setObjects((current) => [...current, object]);
    setSelectedId(object.id);
  };
  const updateObject = (next: CircuitObject) => setObjects((current) => current.map((object) => object.id === next.id ? next : object));
  const deleteObject = (id: string) => {
    setObjects((current) => current.filter((object) => object.id !== id));
    if (selectedId === id) setSelectedId(null);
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
      setObjects(parsed);
      setSelectedId(parsed[0]?.id ?? null);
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
        range={range}
        onRangeChange={setRange}
        frequencyUnit={frequencyUnit}
        onFrequencyUnitChange={setFrequencyUnit}
      />
      <section className="workspace">
        <div className="sr-only">
          <h2>Interactive reactance and RLC impedance chart</h2>
          <p>Plot resistance, inductance and capacitance across frequency, analyze series RL, RC, LC and RLC circuits, and measure resonance and quality factor.</p>
        </div>
        <Chart objects={objects} selectedId={selectedId} onSelect={setSelectedId} onUpdate={updateObject} range={range} frequencyUnit={frequencyUnit} />
      </section>
      <input ref={fileInput} hidden type="file" accept="application/json,.json" onChange={importJson} />
    </main>
  );
}
