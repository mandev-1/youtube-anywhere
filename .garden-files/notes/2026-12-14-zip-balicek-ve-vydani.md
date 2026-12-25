---
type: ci
scope: release
commit: přidat na začátek vydání odkaz na balíček rozšíření a dvojjazyčný návod
---

### Stáhni Floatwave přímo z úvodu vydání

- **Co je jinak:** V úvodu vydání je přímý odkaz na ZIP s rozšířením, krátký popis a návod k instalaci anglicky i česky.
- **Proč:** Mezi přílohami GitHub nabízí také zdrojové archivy, které se snadno spletou s instalačním balíčkem.
- **Co tím získáš:** Stáhneš jen soubory potřebné pro Chrome. Po rozbalení stačí vybrat složku s manifestem.

<!-- tech -->
The release workflow packages runtime files from the tag, stamps the manifest version and prepends a managed download section while preserving release notes. A workflow update on main also refreshes the latest stable release without replacing an existing ZIP.
