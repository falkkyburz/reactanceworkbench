# Reactance Workbench agent guide

## Project purpose

Reactance Workbench is a fully client-side interactive log-log impedance chart. Users create, edit, drag, hide, and delete ideal R, L, C, series RL, RC, LC, and RLC objects. The application includes two optional measurement cursors, configurable frequency/impedance ranges, Hz and rad/s axis modes, light/dark themes, local persistence, and JSON import/export.

## Technology and layout

- Vite, React, and strict TypeScript.
- SVG chart rendered directly by React; logarithmic transforms and circuit equations are local code rather than a charting dependency.
- No backend, router, or external state library.
- `src/App.tsx`: application state, persistence, import/export, and layout.
- `src/Sidebar.tsx`: object controls, Settings, range inputs, engineering-value fields, and RLC Q editing.
- `src/Chart.tsx`: SVG grid, logarithmic scales, curves, dotted asymptotes, dragging, resonance markers, and measurement cursors.
- `src/model.ts`: object types, defaults, circuit equations, resonance, Q, and drag updates.
- `src/engineering.ts`: engineering-prefix parsing and formatting.
- `src/styles.css`: responsive layout plus automatic `prefers-color-scheme` light/dark palettes.
- `index.html`: SEO metadata, structured data, and non-JavaScript fallback.
- `.github/workflows/deploy-pages.yml`: tests, builds, and deploys `dist/` to GitHub Pages on pushes to `main`.

## Electrical conventions

- Combined objects are series circuits.
- `omega = 2 * pi * f`.
- `RL: |Z| = hypot(R, omega L)`.
- `RC: |Z| = hypot(R, 1/(omega C))`.
- `LC: |Z| = |omega L - 1/(omega C)|`.
- `RLC: |Z| = hypot(R, omega L - 1/(omega C))`.
- Series RLC quality factor is dependent: `Q = sqrt(L/C) / R`. Editing Q adjusts R; editing R/L/C recalculates Q.
- LC zero impedance cannot be plotted on a logarithmic axis, so its path is split around resonance.
- Combined objects have dotted straight-line guides based on the dominant ideal term.
- Internal frequency values are always Hz. rad/s mode converts UI values and creates angular-frequency decade ticks.

## Interaction conventions

- Curve dragging modifies electrical parameters rather than storing screen coordinates.
- R, L, and C drag directly. Combined-curve dragging currently adjusts R for RL/RC/RLC and L for LC.
- Cursor A and B start disabled, retain their last location, and are independently enabled with switches.
- Cursor coordinates report f, omega, equivalent R, L, and C at their chart point.
- Object and cursor switches use accessible `role="switch"` semantics.
- State is stored under `reactance-workbench-v1` in `localStorage`.

## Commands

```sh
npm install
npm run dev
npm test
npm run build
```

Run both tests and the production build after behavior, math, TypeScript, or styling changes. Do not commit `node_modules/` or `dist/`.

## GitHub Pages

The Vite base is relative (`./`), allowing both `https://USER.github.io/REPO/` and a later custom domain. In GitHub, select **Settings -> Pages -> Source: GitHub Actions**. Pushes to `main` then deploy automatically. The repository must remain public for GitHub Pages on GitHub Free.

## Current follow-ups

- Add a real 1200x630 social preview image and absolute Open Graph image URL after the final public domain is known.
- Consider persisting chart range, unit mode, and cursor state in a future storage schema version.
- If parallel circuits are added, introduce an explicit series/parallel topology field rather than changing the existing equations.
