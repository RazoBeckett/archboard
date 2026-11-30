# Visual layout

## Reading order and hierarchy

- Pick one dominant direction: left-to-right for interactions and system boundaries; top-to-bottom for ordered steps or layered dependencies.
- Place the entry point first and the outcome last. Align peers on a grid; use consistent gaps and node sizing for comparable elements.
- Nest components only when containment or ownership is real. Give containers a clear title and enough padding; keep their children inside their bounds.
- Make the primary path visually strongest. De-emphasize supporting detail; split a view when labels or connections crowd the primary story.

## Visual grammar

- Assign shape to role (for example, actor, process, store, decision) and color to one stable category. Repeat the mapping consistently.
- Use line style for a distinct relationship such as asynchronous, optional, or external; explain any non-obvious encoding in a compact legend.
- Keep contrast high, backgrounds quiet, and the palette small. Never make color the only way to distinguish meaning.
- Use one arrow convention consistently. Put direction on the line, not in prose elsewhere.

## Relationships and labels

- Label meaningful edges with an action, payload, protocol, or cardinality. Prefer `validates credentials` over a vague `uses`.
- Show source and destination explicitly; use arrowheads for direction and two-way arrows only for genuinely bidirectional exchange.
- Place labels close to their edge with enough clear space. For ERDs, show cardinality at the endpoints and identify PK/FK roles.
- Route edges through whitespace; prefer straight or orthogonal paths. Reposition nodes to remove crossings and overlaps before adding bends or manual waypoints.

## Polish pass

1. Trace the main path from entry to outcome; every hop must be unambiguous.
2. Check that labels fit without clipping and remain readable at the intended viewing size.
3. Check that no node, label, boundary, or arrow overlaps another; reduce crossings by rearranging groups.
4. Check that hierarchy, alignment, spacing, contrast, and visual encodings are consistent.
5. Render or preview the final artifact in its target tool; inspect the actual output, not only source markup.
