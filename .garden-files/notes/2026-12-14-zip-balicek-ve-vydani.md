---
type: ci
scope: release
commit: přikládat ke každému vydání čistý zip rozšíření
---

### Čistý ZIP rozšíření přímo v každém vydání

- **Co je jinak:** Každé vydání na GitHubu má nahoře mezi soubory hotový balíček `youtube-anywhere-v….zip` se samotným rozšířením a správným číslem verze v `manifest.json`.
- **Proč:** Ve vydáních byl jen výchozí archiv zdrojového kódu i s interními složkami repozitáře, takže nebylo na první pohled jasné, co stáhnout.
- **Co tím získáš:** Stáhneš jediný ZIP z nejnovějšího vydání, rozbalíš ho a složku rovnou načteš v `chrome://extensions`.

<!-- tech -->
`.github/workflows/release.yml` packages the tagged tree via `git archive`, strips hidden and agent-only files (`.DS_Store`, `.github`, `.garden-files`, `.handoffs`, `.security`, `AGENTS.md`, `CLAUDE.md`, `assets/manifest.json`), stamps the tag version into `manifest.json`, verifies all manifest-referenced paths exist, and uploads `youtube-anywhere-<tag>.zip` with `gh release upload --clobber`. Runs on `release: [published]`, `workflow_dispatch`, and once on `push` to `main` if the latest release has no `.zip` asset yet (backfilling `v1.0.4`). `.gitattributes` marks non-extension paths `export-ignore` so GitHub's built-in source archives stay clean too, and `.gitignore` ignores `.DS_Store` and `*.zip`.
