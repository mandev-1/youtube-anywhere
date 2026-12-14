---
type: fix
scope: zvuk
commit: neztlumit video s drm při zesílení nebo ekvalizéru
---

### Panel Zvuk: hlasitost až 300 %, zesílení a ekvalizér

- **Co je jinak:** Nový postranní panel **Zvuk** otevřeš pravým kliknutím na ikonu rozšíření nebo zkratkou. Najdeš v něm posuvník hlasitosti 0–300 % se ztlumením a rychlou volbou 50 / 100 / 150 / 200 % a pětipásmový ekvalizér s předvolbami *Basy*, *Řeč*, *Výšky* a *Méně basů*. Nad 100 % zvuk zesiluje rozšíření a omezovač hlídá, aby nepraskal. Nové zkratky *Zesílit o 10 %* a *Ztlumit o 10 %* fungují odkudkoli v Chromu a ikona na chvíli ukáže novou hlasitost.
- **Proč:** PiP okno Chromu má jen tlačítko *Ztlumit*. Hlasitost tak nešlo nastavit na nic mezi a tichá videa nešlo zesílit.
- **Co tím získáš:** Hlasitost, zesílení i ekvalizér nastavíš bez přepínání na kartu s videem. Panel zůstane otevřený i na jiných záložkách vedle plovoucího okna.

<!-- tech -->
New content script `audio-controls.js` (all video sites) answers `{type: "audio"}` messages (`get`, `set` with `level`/`eq`/`muted`, `step` with `delta`). Level ≤ 1 only sets `video.volume`. Level > 1 and non-flat EQ go through Web Audio: `MediaElementSource → 5 × BiquadFilter → Gain → DynamicsCompressor` (the compressor works as a limiter only while something can clip). The chain is connected lazily and only once the `AudioContext` is `running`: a source connected to a suspended context would silence the video. Without user activation the request is kept and applied on the page's next `pointerdown`/`keydown`. Cross-origin sources that are not CORS-enabled are refused, because their audio would come out as silence; `blob:`/MSE are fine. Videos with `mediaKeys` (EME/DRM, e.g. purchased YouTube movies) are refused too, since Chrome feeds protected audio to Web Audio as silence. Gain and EQ are per tab and get applied to every newly playing video. A video that is already connected stays connected, since `createMediaElementSource` can't be undone. The side panel (`audio-panel.html/js/css`, `side_panel.default_path`) talks through `background.js` (`audio-request`), so it targets the same tab as the shortcuts. `sendToVideoTab` now returns `{tab, response}`. The content script broadcasts `audio-state` on `volumechange`/`play`, so the panel follows the site's own slider and the PiP mute button. New permissions are `sidePanel` and `contextMenus` (no install warnings). New commands `volume_up`, `volume_down` and `audio_panel` have no default keys.
