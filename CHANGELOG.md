# Changelog

## Unreleased

- Recognize unresolved imports from Vite (`[vite]: Rollup failed to resolve import`) and esbuild (`✘ [ERROR] Could not resolve`) as `js-module`, locate them and webpack's `Module not found` at esbuild's location line or webpack's `ERROR in` header, and report other esbuild errors, including Vite's esbuild transform, as `esbuild-error`. Columns are 1-based, and Vite's repeat after `error during build:` is not counted again (#28).
- Report each pytest failure from the short test summary, located at the last traceback frame of its FAILURES section (default and `--tb=short`), without duplicating it as a generic test failure (#11).

## 0.1.0

- Group and compare omitted paths privately using the original logs. Distinct files at the same line remain separate.
- Add opt-in `--json-version 2` previews to `doctor` and `fix` with an append delta and the hash of the original file. Existing commands keep their snapshot format. Applying a preview verifies the exact allowed edit and original bytes.

- Restrict log, manifest and file handling. Keep ignore-file contents out of version 2 previews and append each Actions summary once.
- Remove raw evidence from reports. Root sanitizedLog is empty. Web and companion exports use report-local IDs, line references, a null generatedAt and a truncation indicator.
- Keep local workbench history, preferences and the session fallback in memory. Account cookies and explicit server sync remain separate.
- Pin Actions, isolate publication jobs and refresh existing web dependencies, including Vite and Zod.
