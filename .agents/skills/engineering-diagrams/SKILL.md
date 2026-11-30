---
name: engineering-diagrams
description: "Build or improve engineering diagrams: choose among architecture, component, data-flow, sequence, deployment, network, ER/data-model, and process/workflow views; plan layout, label relationships, and review rendered output."
---

# Engineering diagrams

Use this skill when creating or revising a diagram that explains software structure, runtime interactions, data, infrastructure, networks, or an operational process.

## Workflow

1. **Frame the view.** Identify the audience, question the diagram must answer, system boundary, and level of detail. Ask a focused question when a missing answer would change the diagram; otherwise state a reasonable scope and proceed. Completion: one sentence names audience, scope, and purpose.
2. **Choose the form.** Select the view whose elements and relationships match that purpose. Load [diagram types](references/diagram-types.md) when choosing or comparing forms. Completion: the chosen form can answer the stated question without mixing unrelated concerns.
3. **Extract facts.** Inspect relevant source, configs, schemas, and existing diagrams. Separate confirmed facts from assumptions; mark unresolved details. Completion: each proposed node and relationship has evidence or is explicitly qualified.
4. **Draft the visual grammar.** Group related elements, establish a reading direction, and assign consistent shapes, colors, boundaries, and line styles. Load [visual layout](references/visual-layout.md) when laying out or polishing a diagram. Completion: repeated visual encodings have one meaning and a small legend explains non-obvious ones.
5. **Build the diagram.** Use the project’s native format when available; otherwise use a recognizable format such as Mermaid. Keep labels concise, name relationships with verbs or payloads, and show direction, ownership, boundaries, and cardinality where relevant. Load [examples](references/examples.md) for compact patterns. Completion: all in-scope elements and relationships are represented and labeled clearly enough to trace.
6. **Render and inspect.** Render in the target tool or preview, then check at fit-to-view and readable zoom. Fix clipped labels, overlaps, crossings, ambiguous arrows, weak contrast, and excessive detail. Completion: the rendered view is legible and its main path can be followed without explanation.
