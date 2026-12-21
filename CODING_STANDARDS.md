# Coding Standards

## UI

Controls come from `src/components/ui`, and those exports own their look. Pick a `variant` or
`size`; do not restyle one with `className`. If none fits and the look is a generic concept, add a
variant to the component; a look that belongs to one feature stays in that feature's own component,
not in `src/components/ui`. Layout classes (width, flex, margin, position) belong on the parent.

Don't style a raw `<button>`, `<input>`, `<select>`, or `<textarea>` to look like a control a
primitive provides. Raw elements are right when the element isn't that control: semantic rows, tabs,
resize handles, swatches, editor surfaces, anything whose behavior or geometry differs by design.

### Style

Style with Tailwind classes in the component that renders the element.

- Global CSS, in `src/styles/styles.css` or any other stylesheet, is only for what classes on the
  owning component can't express: generated Markdown or imperative DOM, custom elements and shadow
  roots, animations, runtime theme variables, and browser or Electron integration.
- `src/styles/styles.css` is legacy and deletion-only. Do not add rules to it.
- No `style={{ ... }}` or inline `<style>` for static values a class covers. Values computed at
  runtime are fine.
- Theme-only rules use `@variant dark` and `@variant light`, not `.dark` selectors.

### Composition

Compose or extend a component instead of copying its markup and classes. When a call site repeats a
treatment another one already uses, make it a variant or a slot on the shared component.

## Handlers in large components

V8 gives every closure created in one render a single shared scope. A memoized handler keeps the
scope of the render that created it, and that scope holds the other memoized values of that render.
When handlers in one component change at different times, each keeps an older scope that holds older
handlers, and old renders, with their server config and thread data, stay in memory for as long as
the component is mounted. React Compiler's memoized closures do the same.

## React Compiler

The compiler memoizes a component or hook only when it can prove the code follows React's rules.
Anything it can't prove, such as reading a ref during render or calling `setState` from an effect,
makes it skip the whole function without a build error. Lint reports each skip as a `react(...)`
warning with the note "React Compiler skipped optimizing this component or hook".
