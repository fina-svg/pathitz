# PATHITZ

Cable routing and containment sizing for electrical design offices. It runs locally in the browser, with no account and no server.

## Run it

```bash
npm install
npm run build
npm start          # http://localhost:3000  (landing page; the app is at /app)
```

During development, use `npm run dev`. Run the test suite with `npm test`.

## What's inside

| Area | Location |
| --- | --- |
| Sizing engine (pure TypeScript, no UI) | `lib/engine/` (`geometry.ts`, `sizing.ts`, `rules.ts`, `types.ts`) |
| Single results pipeline for the UI and every export | `lib/compute.ts` |
| Project model, validation, migration, project file | `lib/model.ts` |
| Local storage (IndexedDB) and app state, undo/redo, autosave, backups, audit log | `lib/db.ts`, `lib/store.ts` |
| Starter library (indicative values, flagged unverified) | `lib/data/seed.ts` |
| Import and export: CSV, Excel, PDF, DXF | `lib/io/` |
| FR / EN dictionary | `lib/i18n-dict.ts` |
| App pages | `app/app/` (dashboard, `project`, `library`, `method`, `settings`) |
| Project workspace tabs | `components/project/` |

## Rules the engine follows

- Same inputs and same engine version give the same result. `ENGINE_VERSION` is stored with every archived run.
- Missing data produces an explicit warning and never an invented value. A missing diameter keeps a result at "to verify" at best.
- A check that does not apply (`na`) is reported separately from a check that passed.
- Statuses are `compliant`, `to_verify` or `non_compliant`, always relative to the criteria the user selected.
- Library entries keep their source, date, version and a verified flag.

## Version 1.0 scope

- Only straight sections are sized. Bends, tees and fittings are not.
- Layers are stacked without nesting, which is conservative.
- The starter library is indicative and contains no manufacturer load capacities. Replace it with manufacturer data before any professional use.
- Electrical sizing of conductors (current rating, voltage drop, protection) is out of scope.
