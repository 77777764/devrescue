# Changelog

## Unreleased

- The Workbench log box accepts a dropped `.log`, `.txt` or text file, read with the same UTF-8 and 2 MiB checks as Upload, and highlights while a file is dragged over it (#15).
- Extract and group Terraform (`plan` / `apply` / `validate`) box-drawing and plain `Error:` diagnostic blocks by `.tf` file and line without leaking block details (#27).
- Report Rust compiler errors at rustc's `-->` location, including `--error-format=short`, with the error code or denied Clippy lint in the title and an `--explain` step, and Rust panics at the reported file and line. Duplicates at one location are grouped (#9).
- Report C# compiler errors (`File.cs(line,col): error CSxxxx`) with the code in the title, without counting MSBuild's `Build FAILED.` summary twice, and `dotnet test` failures at the first stack frame with a source location (#26).
- TypeScript findings name the tsc code, for example `TypeScript error TS2322`, and lead with a hint for common codes (TS2307, TS2304, TS2552, TS2322, TS2345, TS2339, TS2531, TS2532, TS18047, TS18048, TS7006). A TS2307 line is no longer also reported as `js-module` (#8).
- Report each pytest failure from the short test summary, located at the last traceback frame of its FAILURES section (default and `--tb=short`), without duplicating it as a generic test failure (#11).
- Add `analyze --output <file>` to write the report as UTF-8 to a file, creating missing parent directories, instead of relying on shell redirection. It refuses links, hard-linked files, the input log and, in the Action, paths outside `GITHUB_WORKSPACE` (#14).

## 0.1.0

- Group and compare omitted paths privately using the original logs. Distinct files at the same line remain separate.
- Add opt-in `--json-version 2` previews to `doctor` and `fix` with an append delta and the hash of the original file. Existing commands keep their snapshot format. Applying a preview verifies the exact allowed edit and original bytes.

- Restrict log, manifest and file handling. Keep ignore-file contents out of version 2 previews and append each Actions summary once.
- Remove raw evidence from reports. Root sanitizedLog is empty. Web and companion exports use report-local IDs, line references, a null generatedAt and a truncation indicator.
- Keep local workbench history, preferences and the session fallback in memory. Account cookies and explicit server sync remain separate.
- Pin Actions, isolate publication jobs and refresh existing web dependencies, including Vite and Zod.
