# Floatwave

English by default · [Čeština](#čeština) · [Privacy / Soukromí](PRIVACY.md)

Float a video from YouTube, Kick, Twitch or Instagram above your other tabs using Chrome’s native Picture-in-Picture player. Chrome 116 or later. No build step.

1. Extract the extension ZIP from [Releases](https://github.com/mandev-1/youtube-anywhere/releases/latest). Open chrome://extensions, enable Developer mode and choose Load unpacked. Select the folder containing manifest.json.
2. Reload open video tabs, start playback and click the toolbar icon or press Alt+Shift+P. Chrome decides window placement. Automatic PiP depends on browser permissions.
3. Right-click the icon and choose Audio for volume, boost and five-band EQ. Click the video first. Protected or cross-origin media can limit audio controls.
4. Use Alt+Shift+Down / Up to navigate supported feeds. Configure additional playback shortcuts at chrome://extensions/shortcuts.

[Store listing](store/listing.md) · [Submission and test instructions](store/submission.md)

## Čeština

Minimalistická Chrome extension (Manifest V3, vanilla JavaScript, **bez npm a bez buildu**).
Přesouvá **původní** video z **YouTube**, **Kicku** (např. `kick.com/xqc`), **Twitche** (např. `twitch.tv/shroud`) nebo **Instagramu (Reels)** do nativního Picture-in-Picture okna, které je vidět při procházení jiných stránek i aplikací. Nevzniká další přehrávač a zvuk se neduplikuje.

## Instalace

1. Z [nejnovějšího vydání (Releases)](https://github.com/mandev-1/youtube-anywhere/releases/latest) stáhni `youtube-anywhere-v….zip` a rozbal ho.
2. Do adresního řádku Chromu napiš `chrome://extensions`.
3. Aktivuj **Režim pro vývojáře / Developer mode**.
4. Klikni **Načíst rozbalené / Load unpacked**.
5. Vyber složku s rozšířením, ve které leží `manifest.json`.

## Použití

1. Otevři video na **youtube.com**, stream nebo VOD na **kick.com** či **twitch.tv** nebo Reels na **instagram.com** a spusť ho.
2. Klikni na ikonu rozšíření v liště (nebo stiskni **Alt+Shift+P**).
3. Video se zobrazí v plovoucím PiP okně; přepni na jakýkoliv web.
4. Dalším kliknutím na ikonu ho můžeš vypnout; funguje i zavírací tlačítko v PiP.

### Pauza a přetáčení (Kick, Twitch)

- **Pauza:** V PiP okně je tlačítko pauzy i u živého vysílání na Kicku a Twitchi (Chrome ho u živého vysílání jinak skrývá).
- **Přetáčení:** Když kanál přetáčení dovoluje – VOD, nebo živé vysílání, ve kterém se dá vrátit zpět (aspoň o 2 minuty) – ukáže novější Chrome v PiP tlačítka ±10 s a posuvník. U živého vysílání bez možnosti vrátit se zpět (na Twitchi běžné) tlačítka nejsou.
- **Klávesové zkratky:** *Pozastavit / pustit*, *Přetočit o 10 s zpět* a *Přetočit o 10 s dopředu* fungují na všech podporovaných webech, i když jsi v jiné záložce. Chrome dovoluje rozšíření předvyplnit jen 4 zkratky, takže si je nastav v `chrome://extensions/shortcuts`. Pauzu ovládá i klávesa ⏯ na klávesnici.

### Zvuk: hlasitost až 300 % a ekvalizér

Nativní PiP okno Chromu má jen tlačítko *Ztlumit*, posuvník do něj přidat nejde. Hlasitost proto nastavíš v postranním panelu **Zvuk**, který zůstane otevřený i na ostatních záložkách:

- **Otevření:** pravým tlačítkem na ikonu rozšíření → *Zvuk: hlasitost, zesílení a ekvalizér*, nebo zkratkou *Otevřít panel Zvuk* (nastav v `chrome://extensions/shortcuts`). Najdeš ho i v nabídce postranních panelů Chromu.
- **Hlasitost 0–300 %:** do 100 % mění hlasitost videa, nad 100 % zvuk zesiluje rozšíření. Omezovač hlídá, aby nepraskal. Je tu i ztlumení a rychlá volba 50 / 100 / 150 / 200 %.
- **Ekvalizér:** pět pásem (60 Hz – 12 kHz, ±12 dB) a předvolby *Basy*, *Řeč*, *Výšky* a *Méně basů*. Dvojklik na pásmo ho vrátí na 0.
- **Zkratky:** *Zesílit o 10 %* a *Ztlumit o 10 %* fungují odkudkoli v Chromu, ikona rozšíření na chvíli ukáže novou hlasitost. Nastav je v `chrome://extensions/shortcuts`.
- Panel ovládá stejnou kartu jako ostatní zkratky: tu s PiP, jinak aktivní, jinak tu, která hraje. Nahoře vidíš, o kterou jde.
- Zesílení a ekvalizér platí pro celou kartu (i další video nebo reel) do jejího zavření.
- Chrome pustí zesílení a ekvalizér až poté, co na stránku s videem aspoň jednou klikneš. Panel na to upozorní a nastavení se zapne samo po prvním kliknutí. U videí z cizí domény (některé reely na Instagramu) a u videí chráněných DRM (koupené nebo půjčené filmy) funguje jen hlasitost do 100 %.

### Kick VOD po výpadku pokračuje, kde bylo

Když se při sledování VOD na Kicku přehrávač kvůli výpadku spojení nebo chybě načte znovu, začal by od začátku. Rozšíření si průběžně pamatuje pozici a video vrátí tam, kde bylo – i když stránku obnovíš (ve stejné kartě). Dokoukané video začne příště od začátku a odkaz s časem (`?t=…`) má přednost.

### Podpora pro Reels a Shorts (scrollování)

Při sledování Instagram Reels nebo YouTube Shorts v plovoucím okně můžeš snadno přecházet mezi videi:

1. **Přímo v PiP okně:** Kliknutím na tlačítka pro další/předchozí stopu (ikony ⏭ a ⏮) přímo v ovládání plovoucího okna.
2. **Klávesovou zkratkou:** Stiskni **Alt+Shift+Down** pro další reel nebo **Alt+Shift+Up** pro předchozí reel odkudkoliv v Chromu.
3. **Scrollováním na stránce:** Pokud scrolluješ kolečkem myši, touchpadem nebo šipkami přímo na záložce s Reels či Shorts, plovoucí PiP okno se automaticky plynule přepne na právě zobrazený reel.
4. **Přehrávání na pozadí:** Instagram běžně videa při přepnutí karty pozastavuje – rozšíření toto chování eliminuje, takže Reels hrají nerušeně dál i v PiP.

### Automaticky při přepnutí záložky

Když na YouTube, Kicku, Twitchi nebo Instagramu hraje video a přepneš na jinou záložku, video se samo otevře v PiP. Po návratu na kartu s videem se PiP zase zavře. PiP zapnuté ručně ikonou nebo zkratkou zůstane otevřené.

- Funguje v novějším Chromu (přibližně 134+), který podporuje automatické PiP přes Media Session API. Ve starším zůstává jen ruční ovládání.
- Chrome se může poprvé zeptat, jestli automatický obraz v obraze pro daný web povolit. Nastavení najdeš v *Nastavení stránek → Další oprávnění → Automatický obraz v obraze*.
- Video musí hrát se zvukem. Kick i Instagram spouští videa občas ztlumené, takže je nejdřív odtlum. Aby se PiP samo zapínalo, je potřeba karty otevřené před instalací nebo aktualizací rozšíření jednou obnovit.

Zkusit lze i kliknutí z jiné stránky – rozšíření vyhledá otevřenou kartu s videem. Některé verze Chromu ale vyžadují zahájení PiP přímo z karty s videem kvůli ochraně uživatelského gesta.

## Umístění vlevo dole

Rozšíření se pokusí okno umístit **vlevo dole v rámci aktuálního okna Chromu**, přibližně na velikost 360 × 220 px. V závislosti na systému/Chromu nemusí být nativní video PiP zpřístupněné pro programové přesouvání. **Když se otevře jinde, přetáhni ho myší vlevo dolů** – stále zůstane navrchu všech webů.

## Důležitá omezení

- Jde o samostatné nativní okno PiP, **nikoliv DOM overlay uvnitř každé stránky**. To je záměrně: přesunutí jediného přehrávaného videa mezi stránkami by jinak nebylo možné bez složitého streamování nebo duplicitního přehrávače.
- Na stránkách `chrome://`, Chrome Web Store a podobných chráněných webech nelze injektovat skripty, ale **nativní PiP okno nad nimi vidět je**.
- Zdrojová karta s videem musí zůstat otevřená. Když ji zavřeš nebo na ní přejdeš jinam, PiP se ukončí.
- Automatické spuštění mimo přepnutí záložky není možné; Chrome PiP jinak chrání požadavkem uživatelského gesta.

## Struktura

```text
youtube-mini-left/
├── manifest.json       # MV3 manifest + oprávnění + klávesové zkratky
├── background.js       # toolbar, správa záložek, zkratky, pozice PiP, panel Zvuk
├── pip.js              # skutečný video element -> PiP
├── autopip.js          # automatické PiP a ovládání Reels / Shorts v PiP
├── media-controls.js   # pauza a přetáčení v PiP (Kick, Twitch) a zkratky pro ně
├── audio-controls.js   # hlasitost, zesílení a ekvalizér v kartě s videem (Web Audio)
├── audio-panel.html    # postranní panel Zvuk (+ audio-panel.js, audio-panel.css)
├── kick-vod.js         # Kick VOD po výpadku pokračuje, kde bylo
├── instagram-fix.js    # běh Instagramu na pozadí ve světě stránky (MAIN world)
├── assets/             # ikony
└── README.md
```

## Úpravy

- `PIP_SIZE` v `background.js`: požadovaná šířka/výška.
- `PLACEMENT_MARGIN`: odstup od levého a spodního okraje.
- `MAX_LEVEL` a `EQ_BANDS` v `audio-controls.js`: nejvyšší zesílení a pásma ekvalizéru; předvolby jsou v `PRESETS` v `audio-panel.js`.
- `score()` v `pip.js` a `scoreVideo()` v `autopip.js`: algoritmus výběru nejvhodnějšího videa.

Rozšíření neodesílá data na server ani nevyžaduje žádné externí knihovny.
