# API rules

- Failure-prone work here uses Effect v4. Follow the Effect section of `../CODING_STANDARDS.md`.
- Existing handlers still use plain async code. Move a handler to Effect when you change it.
- Validate input with `Schema` from `effect`, not `zod`.
- Typed failures are `Data.TaggedError` classes.
