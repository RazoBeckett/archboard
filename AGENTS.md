- If your TS code looks like python dev wrote it, it is bad TS Code.
- Avoid one-line functions that are just casting wrappers.
- Never touch production, live database, or daily-driver build/preview channels unless explicitly told to. When a task is adjacent to any of them, name what you're about to touch before touching it.
- Inferred types over annotations. any is the enemy.
- If a rule here fights the task in front of you, say so loudly and get a human sign-off before breaking it.
- Security is important, but should not be over-indexed on, especially for dev mode/maintainer-only features.

## Release versioning

Use the release format `beta_YYYY.MM.DD.vNN` for Archboard releases.

- `beta` identifies the release channel.
- `YYYY.MM.DD` is the release date.
- `vNN` is a zero-padded release sequence for that date, starting at `v01`.
- Store the canonical release string in `src/version.ts`.
- Display the current release on the unauthenticated `/` screen in the bottom-right corner.
- Create a matching Git tag when publishing a release, for example `beta_2026.12.04.v01`.
