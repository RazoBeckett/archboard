---
name: code-quality
description: Production-grade code quality rules for this React 19 + TypeScript + Vite+ + Oxlint/Oxfmt codebase (Archboard). Use this skill whenever you write, edit, review, refactor, split, or move any .ts or .tsx file; add a component, hook, Zustand store slice, schema, or utility; change tsconfig, vite.config.ts, or package.json scripts; or when the user mentions code quality, clean code, readable code, lint, format, strict types, `any`, file structure, folder structure, refactor, tech debt, or "production ready" — even if they do not name this skill. Read it BEFORE writing code, not after, and run its verification gate BEFORE reporting any task as done.
---

# Code Quality

This skill defines what "production-grade" means in this repository. The goal is code that a new teammate can read top to bottom, change safely, and trust the compiler and linter to protect.

Each rule below has a short reason. If a rule ever seems wrong for a specific case, follow the reason, not the letter, and say so in your final message.

## 0. The verification gate (run before you say "done")

Run these from the repo root, in this order, and do not report completion unless all pass:

```bash
npm run check        # Vite+: Cloudflare Oxlint + Oxfmt, read-only
npm run typecheck    # must type-check EVERY tsconfig project, not just the root
npm run test         # Vite+ bundled Vitest
npm run build        # MCP viewer + tsc -b + vp build
```

Why this order: the cheapest, fastest signal comes first, and `build` is the final proof that production output works.

If a script does not exist or does not do what its name says (for example, `tsc --noEmit` against a solution-style root `tsconfig.json` that has `"files": []` checks nothing), fix the script first. A gate that cannot fail is not a gate. Verify by introducing a deliberate type error, confirming the command fails, then reverting it.

Never "fix" a failure by weakening config, adding `// @ts-ignore`, `// @ts-expect-error` without a reason, `oxlint-disable` without a reason, or `as any`. Fix the code.

## 1. Type safety

The compiler is the first reviewer. Keep it fully informed.

- **No `any`. Ever.** Not in parameters, returns, catch clauses, event handlers, third-party glue, or tests. Oxlint's `typescript/no-explicit-any` is set to `error`.
  - Truly unknown data → `unknown`, then narrow with a type guard or a zod schema.
  - Generic helpers → real type parameters with constraints (`<T extends Record<string, unknown>>`).
  - Library types that look hard → import them (`Node`, `Edge`, `NodeProps`, `Connection` from `@xyflow/react`) instead of casting.
- **Avoid `as` casts and `!` non-null assertions.** Each one is a place where you told the compiler to stop checking. Allowed only for (a) `as const`, (b) a narrowing the compiler provably cannot express, with a one-line comment saying why it is safe.
- **Parse at the boundary, trust inside.** Everything that enters the app from outside is `unknown` until validated: `localStorage`, imported JSON files, URL params, `fetch` responses, MCP/API request bodies, `postMessage`. Validate with zod (already a dependency) and derive the TypeScript type from the schema with `z.infer` so the schema and the type cannot drift.
- **Model states, not booleans.** Prefer discriminated unions (`{ status: 'idle' } | { status: 'loading' } | { status: 'error'; error: AppError }`) over several booleans that can contradict each other. Use an exhaustive `switch` with a `never` check so adding a variant breaks the build where it must be handled.
- **Use `type` for unions and aliases, `interface` for object shapes that may be extended.** Be consistent within a file.
- **Type-only imports use `import type`** (enforced by `verbatimModuleSyntax` and Oxlint `typescript/consistent-type-imports`). It keeps runtime bundles honest.
- **Prefer `readonly` and `as const`** for constant tables and configuration, so they cannot be mutated by accident.
- **Public functions declare explicit return types** when the return is non-obvious or exported across a module boundary. Let inference handle trivial local functions.
- **No enums.** Use `as const` objects or string-literal unions; they tree-shake and play well with `isolatedModules`.

Required compiler flags (in every browser-facing tsconfig): `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `noUnusedLocals`, `noUnusedParameters`, `verbatimModuleSyntax`, `isolatedModules`, `noUncheckedSideEffectImports`, `moduleDetection: "force"`. For a Vite app, also `module: "esnext"`, `moduleResolution: "bundler"`, `jsx: "react-jsx"`.

## 2. Project structure

`App.tsx` is a composition root, not a place for logic. Target under 60 lines: providers, layout, and the top-level feature components. Nothing else.

Organize by feature first, by kind second:

```
src/
  main.tsx
  app/                 # App.tsx, providers, error boundary, global styles
  features/
    canvas/            # React Flow canvas, node/edge components, canvas hooks
    toolbar/
    inspector/         # property panels, appearance controls
    themes/
    import-export/     # JSON import/export, PNG/SVG export
    persistence/       # localStorage autosave
    <feature>/
      components/
      hooks/
      model/           # types, zod schemas, pure logic for this feature
      <feature>.constants.ts
  components/ui/       # generic, feature-agnostic UI (Button, Modal, Tooltip)
  store/               # Zustand store, slices, selectors
  lib/                 # framework-free pure helpers (geometry, ids, sanitize)
  types/               # cross-feature domain types
  config/              # env access, constants shared across features
```

Rules that keep this structure healthy:

- **Dependency direction is one-way:** `app → features → components/ui, store, lib, types`. `lib` and `types` import nothing from `features` or React. A feature must not reach into another feature's internals; if two features need the same thing, move it down to `lib`, `types`, `store`, or `components/ui`.
- **No circular imports.** They cause undefined-at-import-time bugs and make code impossible to reason about.
- **One component per file**, named exports, file name equals the exported name (`PropertyPanel.tsx` exports `PropertyPanel`). Default exports only where a tool requires them (`React.lazy`, config files).
- **Prefer direct imports over barrel (`index.ts`) files.** Barrels hide dependency direction, create cycles, and hurt tree-shaking. A single `index.ts` as a deliberate public API for a feature is acceptable; re-exporting everything is not.
- **Use the `@/` path alias** (`@/features/canvas/...`) for cross-folder imports; use relative imports only within the same feature folder. Configure the alias in both `tsconfig` (`paths`) and `vite.config.ts` (`resolve.alias`).
- **Size budgets (soft limits, break them only with a reason):** file ≤ 250 lines, component ≤ 150 lines, function ≤ 40 lines, ≤ 7 props, nesting ≤ 3 levels. A file that blows the budget is usually doing two jobs; split by job, not by line count.
- **Colocate.** Tests, styles, and types that serve exactly one component live next to it.

## 3. Naming and readability

- Components: `PascalCase`. Hooks: `useCamelCase`. Functions and variables: `camelCase`. Constants: `SCREAMING_SNAKE_CASE` for true module-level constants. Types: `PascalCase`, no `I` prefix. Booleans read as questions: `isOpen`, `hasError`, `canUndo`.
- Files: `PascalCase.tsx` for components; `camelCase.ts` for everything else; `*.test.ts(x)` for tests.
- Functions are verbs (`exportDiagramAsPng`), values are nouns (`selectedNodeIds`). Avoid abbreviations except universal ones (`id`, `url`, `ref`).
- **No magic numbers or strings.** Name them in a constants file (`MIN_NODE_WIDTH`, `AUTOSAVE_DEBOUNCE_MS`, `STORAGE_KEY`). One definition, imported everywhere.
- **Early returns over nested `if`/`else`.** Guard clauses keep the happy path at the left margin.
- **Small pure functions.** If logic does not need React, it should not live in a component: extract it to `lib/` or `features/*/model/` where it can be unit-tested without rendering.
- **Comments explain why, never what.** Delete commented-out code (git remembers). Use `TODO(name): reason` only with a tracked follow-up. Public helpers get a one-line TSDoc when the name alone is not enough.
- **No dead code.** Unused exports, files, dependencies, and CSS are removed, not kept "just in case".
- **No `console.log`.** Use a tiny `logger` in `lib/` if you need diagnostics; `console.warn` and `console.error` are acceptable for genuinely exceptional paths.

## 4. React components (React 19)

Source of truth: the "Rules of React" on react.dev.

- **Components and hooks are pure.** Rendering must not mutate props, state, or module-level variables, and must not perform side effects (network, storage, timers, DOM writes). Side effects belong in event handlers or, as a last resort, effects.
- **Never mutate state or props.** Create new objects/arrays (`{ ...node, data: { ...node.data, label } }`). React and Zustand both rely on reference changes. If you need ergonomic immutable updates for deeply nested data, use `immer` middleware deliberately rather than mutating.
- **Call hooks only at the top level** of components or custom hooks, never in loops, conditions, or nested functions. Oxlint's `react/rules-of-hooks` is `error`.
- **Never call a component as a function**; render it in JSX.
- **Keys are stable ids**, never array indexes, for any list that can reorder or change.
- **Props are typed by an explicit `type XProps`** declared above the component. No `React.FC`. Destructure props in the signature. In React 19, `ref` is a regular prop; do not wrap new components in `forwardRef`.
- **Keep components small and single-purpose.** Split presentational components (render from props) from container logic (hooks, store access). A component that reads the store, handles keyboard shortcuts, and renders forty elements needs to be three things.
- **Define components at module level**, never inside another component (it remounts every render and loses state).
- **Lazy-load heavy, rarely-used UI** (code editor, export dialogs) with `React.lazy` + `Suspense`.
- **Accessibility is part of "done":** interactive elements are real `<button>`/`<a>`, icon-only buttons have `aria-label`, inputs have labels, focus is visible, dialogs trap focus and close on Escape. Oxlint's a11y rules stay on.
- **Wrap `dangerouslySetInnerHTML` in exactly one component** (for example `SanitizedHtml`) that always runs DOMPurify, with a single documented `oxlint-disable-next-line` explaining why it is safe. No other file may call `dangerouslySetInnerHTML`.

## 5. Hooks and effects

Source: "You Might Not Need an Effect" on react.dev. Effects are an escape hatch for synchronizing with external systems (DOM APIs, subscriptions, timers, network), nothing else.

- **Derive, do not sync.** If a value can be computed from props or state during render, compute it during render. Do not copy it into state and update it in an effect.
- **Handle user actions in event handlers**, not in effects that watch state.
- **Reset state with a `key`**, not with an effect that reacts to a prop change.
- **Every effect that subscribes must clean up** (remove listeners, clear timers, abort fetches, disconnect observers).
- **Dependency arrays are honest.** Satisfy Oxlint's `react-hooks/exhaustive-deps`; never silence it. If the rule demands an awkward dependency, the design needs to change (stable callback via store action, `useEffectEvent` if available in your React version, or move logic out of the effect).
- **Do not add `useMemo`/`useCallback`/`memo` by reflex.** Add them when (a) a measured render cost justifies it, or (b) referential stability is required (props to a memoized child, dependency of an effect, React Flow `nodeTypes`). Leave a short comment saying which.
- **Custom hooks** start with `use`, do one job (`useKeyboardShortcuts`, `useAutosave`, `useFitView`), take typed arguments, and return a typed, minimal API.

## 6. State management (Zustand)

Source: "Choosing the State Structure" on react.dev, plus Zustand's TypeScript guide.

- **Keep state minimal and non-redundant.** Store the source of truth only; derive everything else with selectors.
- **Avoid contradictory state.** One `status` union instead of `isLoading` + `isError` + `isDone`.
- **Type the store with the curried form** `create<StoreState>()(...)`, and split it into slices (`createDocumentSlice`, `createSelectionSlice`, `createUiSlice`) each in its own file, composed in `store/index.ts`.
- **Components subscribe to the smallest slice they need.** Use selector functions (`useStore((s) => s.selectedIds)`) and `useShallow` when selecting multiple values. Never `useStore()` with no selector.
- **Actions live in the store, named as events** (`nodesMoved`, `edgeConnected`, `themeChanged`), and contain the logic. Components dispatch; they do not re-implement updates.
- **Transient UI state stays local** (`useState`) unless more than one distant component needs it.
- **Persistence is a separate concern** (`features/persistence`): validate on load with zod, debounce on save, wrap storage in `try/catch` (quota, private mode), and version the schema.

## 7. React Flow (`@xyflow/react`) specifics

- Define custom node and edge data types and a union: `type AppNode = Node<ShapeData, 'shape'> | Node<ContainerData, 'container'>`. Use `NodeProps<AppNode>` inside node components. No `any` data.
- **Declare `nodeTypes` and `edgeTypes` at module scope** (or `useMemo` with an empty dependency array). Re-creating them each render causes remounts and warnings.
- Node/edge components are `memo`-wrapped and receive only the data they render.
- Convert between React Flow objects and Archboard's persisted/exported JSON in one place (`features/import-export/model/`) using zod schemas, so the on-disk format is independent of library internals.
- Keep geometry, snapping, and layout math in pure functions under `lib/` with unit tests.

## 8. Errors, async, and security

- **Never swallow errors.** `catch (error: unknown)`, narrow it, then handle or rethrow. An empty `catch {}` needs a comment explaining why ignoring is correct.
- **Use a typed result or typed error** for expected failures (invalid import file) and show the user a clear message; reserve `throw` for the unexpected.
- **Wrap the app and the canvas in error boundaries** so one bad node does not blank the screen.
- **Async code:** always handle rejection, abort stale requests, and avoid race conditions (ignore results from outdated calls).
- **Sanitize all user-provided HTML** (DOMPurify) at a single choke point. Never interpolate user input into `innerHTML`, `href="javascript:"`, or `eval`-like APIs.
- **Never put secrets in client code.** In Vite, any variable prefixed `VITE_` is bundled into the public JavaScript. Secrets live only in serverless functions (`api/`) and are read from `process.env`.

## 9. Vite and production build

Source: Vite docs "Building for Production" and "Env Variables and Modes".

- **Typed env access in one module** (`config/env.ts`). Declare `ImportMetaEnv` in `src/vite-env.d.ts` (that file must contain no `import` statements or the augmentation silently stops working). Env values are strings: convert and validate them once, with defaults, and fail loudly at startup when a required variable is missing.
- Use `import.meta.env.DEV` / `PROD` for dev-only branches so they are tree-shaken from production.
- **Code-split heavy dependencies** with dynamic `import()` (Monaco, markdown renderers, export tooling). Check the build output for chunks over about 500 kB and justify or split them.
- **Handle stale-chunk errors after deploys:** listen for Vite's `vite:preloadError` event and reload (or notify) so users on an old tab do not get a white screen after a new deployment removes old assets.
- Do not import server-only packages (`sharp`, MCP server SDKs, database clients) from anything under `src/`. Keep browser and server code in separate TypeScript projects.
- Keep `vite.config.ts` minimal and typed; no `any`, no ad-hoc plugins without a comment.

## 10. Tooling and formatting (Vite+)

Vite+ supplies Oxlint, its type-aware backend, Oxfmt, Vite, and Vitest. Use the project-local CLI through the package scripts; use a supported Node runtime from `package.json` and `.node-version`.

- `vite.config.ts` owns the Cloudflare preset, project rules, and formatting settings. Keep the preset's enabled rules as errors and type-aware linting on.
- Keep the separate `tsc -b` gate: it checks every referenced project, including API code. Node tests use `vitest.config.ts` to avoid starting application API middleware.
- Run `npm run lint:fix` for automatic lint fixes and formatting; run `npm run format` for formatting alone. Oxfmt owns import organization and source style.
- A narrowly scoped `oxlint-disable` needs a concrete reason. Existing exceptions preserve browser history/storage synchronization, centralized diagnostics, and the MCP viewer's IIFE startup contract. Fix ordinary violations in code.
- Preserve generated-artifact exclusions and the distinction between source and build output. Validate builds in an isolated output directory when daily-driver output must be preserved.
- Config changes need a reason in the commit message. Loosening a rule to make a file pass is not a reason.

## 11. Refactoring protocol (behavior-preserving)

When restructuring existing code (for example, breaking up a large `App.tsx`):

1. **Pin behavior first.** Before moving logic, add a Vitest test for the pure parts you are about to extract (import/export parsing, geometry, store actions). If it is hard to test, that is a sign it needs extracting.
2. **Move in the safest order:** types and constants → pure functions → store → hooks → leaf components → containers → `App.tsx` last.
3. **One concern per commit,** with the gate (section 0) green after every commit. Conventional commit messages (`refactor(canvas): extract node renderers`).
4. **Move, then change.** Do not rename, restyle, and rewrite logic in the same step as moving it; reviewers (and `git blame`) need to see a move as a move.
5. **No behavior or visual changes** unless asked. If you find a bug during a refactor, note it, and fix it in a separate commit with a test.
6. **Prefer deleting code to adding code.** Reuse existing utilities before writing new ones.

## 12. Definition of done (checklist)

Before reporting a task complete, confirm every line:

- [ ] Gate passes: `check`, `typecheck`, `test`, `build`.
- [ ] Zero `any`, zero unexplained `as` / `!` / `@ts-*` / `oxlint-disable-next-line` in the files you touched.
- [ ] External data is validated (zod) before it reaches typed code.
- [ ] No file exceeds the size budget without a stated reason; `App.tsx` is still a thin composition root.
- [ ] No effect that could be a derivation or an event handler; every subscription cleans up.
- [ ] No new circular imports; dependency direction respected.
- [ ] Interactive UI is keyboard-accessible and labelled.
- [ ] No secrets or server-only code in the client bundle; no new `console.log`.
- [ ] New logic that is pure has a test; behavior is unchanged unless the task said otherwise.
- [ ] Final message lists what changed, what you verified (with command output summary), and anything you deliberately left alone.
