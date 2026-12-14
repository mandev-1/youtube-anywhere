// Postranní panel Zvuk: hlasitost 0–300 %, ztlumení a ekvalizér pro kartu s videem.
// Požadavky jdou přes background.js, který vybere stejnou kartu jako klávesové zkratky
// (nejdřív tu s PiP, pak aktivní, pak tu, která hraje). Nastavení drží audio-controls.js v kartě.
const PRESETS = [
  { name: "Vypnuto", eq: [0, 0, 0, 0, 0] },
  { name: "Basy", eq: [6, 3, 0, 0, 1] },
  { name: "Řeč", eq: [-4, -1, 2, 4, 1] },
  { name: "Výšky", eq: [0, 0, 0, 3, 5] },
  { name: "Méně basů", eq: [-8, -3, 0, 0, 0] }
];
const DEFAULT_BANDS = [60, 250, 1000, 4000, 12000];
const EQ_LIMIT = 12;
const REFRESH_DELAY_MS = 150;

const $ = (id) => document.getElementById(id);
const controls = $("controls");
const empty = $("empty");
const sourceIcon = $("source-icon");
const sourceText = $("source-text");
const levelInput = $("level");
const levelValue = $("level-value");
const muteButton = $("mute");
const boostHint = $("boost-hint");
const presetsBox = $("presets");
const presetName = $("preset-name");
const bandsBox = $("bands");
const notice = $("notice");

let tabId = null;
let state = null;
let dragging = null;
let queued = null;
let sending = false;
let refreshTimer = null;
const bandInputs = [];

buildPresets();
buildBands(DEFAULT_BANDS);
wireControls();
wireRefresh();
void refresh();

function buildPresets() {
  for (const preset of PRESETS) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = preset.name;
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => {
      setEqInputs(preset.eq);
      send({ eq: [...preset.eq] });
    });
    presetsBox.append(button);
  }
}

function buildBands(frequencies) {
  bandsBox.replaceChildren();
  bandInputs.length = 0;
  frequencies.forEach((frequency, index) => {
    const row = document.createElement("div");
    row.className = "band";
    const id = `band-${index}`;

    const label = document.createElement("label");
    label.htmlFor = id;
    label.textContent = frequency >= 1000 ? `${frequency / 1000} kHz` : `${frequency} Hz`;

    const input = document.createElement("input");
    input.type = "range";
    input.id = id;
    input.min = String(-EQ_LIMIT);
    input.max = String(EQ_LIMIT);
    input.step = "1";
    input.value = "0";
    input.title = "Dvojklik vrátí na 0 dB";

    const output = document.createElement("output");
    output.htmlFor = id;

    input.addEventListener("input", () => {
      paintBand(input, output);
      send({ eq: currentEq() });
    });
    input.addEventListener("dblclick", () => {
      input.value = "0";
      paintBand(input, output);
      send({ eq: currentEq() });
    });
    trackDragging(input, `band-${index}`);

    row.append(label, input, output);
    bandsBox.append(row);
    bandInputs.push({ input, output });
    paintBand(input, output);
  });
}

function wireControls() {
  levelInput.addEventListener("input", () => {
    paintLevel(Number(levelInput.value), state?.muted);
    send({ level: Number(levelInput.value) / 100 });
  });
  trackDragging(levelInput, "level");

  for (const button of document.querySelectorAll(".quick button")) {
    button.addEventListener("click", () => {
      const value = Number(button.dataset.level);
      levelInput.value = String(value);
      paintLevel(value, false);
      send({ level: value / 100 });
    });
  }

  muteButton.addEventListener("click", () => {
    if (!state) return;
    send({ muted: !state.muted });
  });

  $("reset").addEventListener("click", () => {
    levelInput.value = "100";
    paintLevel(100, state?.muted);
    setEqInputs(PRESETS[0].eq);
    send({ level: 1, eq: [...PRESETS[0].eq] });
  });

  $("shortcuts").addEventListener("click", () => {
    void chrome.tabs.create({ url: "chrome://extensions/shortcuts" });
  });
}

function wireRefresh() {
  chrome.tabs.onActivated.addListener(scheduleRefresh);
  chrome.tabs.onRemoved.addListener(scheduleRefresh);
  chrome.tabs.onUpdated.addListener((_id, change) => {
    if (change.status === "complete" || change.title || change.audible != null) scheduleRefresh();
  });
  chrome.windows.onFocusChanged.addListener(scheduleRefresh);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) scheduleRefresh();
  });

  // Změny přímo v kartě (posuvník webu, tlačítko Ztlumit v PiP, zkratky).
  chrome.runtime.onMessage.addListener((message, sender) => {
    if (message?.type !== "audio-state" || sender?.tab?.id == null) return;
    if (sender.tab.id !== tabId) {
      // Jiná karta: třeba právě začala hrát a je teď ta správná.
      scheduleRefresh();
      return;
    }
    render({ state: message.state });
  });
}

function scheduleRefresh() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => void refresh(), REFRESH_DELAY_MS);
}

async function refresh() {
  render(await request({ action: "get" }));
}

async function request(payload) {
  try {
    return await chrome.runtime.sendMessage({ type: "audio-request", request: payload });
  } catch (error) {
    console.debug("YouTube Mini: panel Zvuk nedostal odpověď:", error);
    return null;
  }
}

// Posílá jen poslední hodnotu a nečeká na každý krok posuvníku.
function send(change) {
  queued = { ...queued, ...change };
  if (!sending) void flush();
}

async function flush() {
  sending = true;
  let result = null;
  while (queued) {
    const change = queued;
    queued = null;
    result = await request({ action: "set", ...change });
  }
  sending = false;
  if (result) render(result);
}

function render(result) {
  const next = result?.state;
  if (result?.tab) renderSource(result.tab);
  if (result?.tab === null) {
    // Background nenašel žádnou kartu s videem.
    tabId = null;
    sourceIcon.hidden = true;
    sourceText.textContent = "Žádná karta s videem";
  }

  if (!next?.available) {
    state = null;
    controls.hidden = true;
    empty.hidden = false;
    empty.textContent = result?.tab && !next
      ? "Obnov kartu s videem (⌘R / F5). Karty otevřené před instalací nebo aktualizací rozšíření panel nevidí."
      : "Žádné video. Pusť video na YouTube, Kicku, Twitchi nebo Instagramu a panel ho najde sám.";
    return;
  }

  state = next;
  controls.hidden = false;
  controls.setAttribute("aria-disabled", "false");
  empty.hidden = true;

  if (next.bands && next.bands.length !== bandInputs.length) buildBands(next.bands);

  const level = Math.round(next.level * 100);
  if (dragging !== "level") levelInput.value = String(level);
  paintLevel(dragging === "level" ? Number(levelInput.value) : level, next.muted);

  if (!dragging?.startsWith("band-")) setEqInputs(next.eq);
  renderPreset(dragging?.startsWith("band-") ? currentEq() : next.eq);

  notice.hidden = !next.notice;
  notice.textContent = next.notice || "";
}

function renderSource(tab) {
  tabId = tab.id;
  sourceText.textContent = tab.title || tab.host || "Karta s videem";
  sourceText.title = tab.title || "";
  if (tab.favIconUrl) {
    sourceIcon.src = tab.favIconUrl;
    sourceIcon.hidden = false;
  } else {
    sourceIcon.hidden = true;
  }
}

function paintLevel(value, muted) {
  const max = Number(levelInput.max);
  levelInput.style.setProperty("--fill", `${(value / max) * 100}%`);
  levelInput.style.setProperty("--split", `${(100 / max) * 100}%`);
  levelInput.setAttribute("aria-valuetext", `${value} %`);
  const boosted = value > 100;
  levelInput.classList.toggle("boosted", boosted);
  levelValue.classList.toggle("boosted", boosted && !muted);
  levelValue.textContent = muted ? "Ztlumeno" : `${value} %`;
  boostHint.hidden = !boosted;
  muteButton.setAttribute("aria-pressed", String(Boolean(muted)));
  muteButton.title = muted ? "Zapnout zvuk" : "Ztlumit";
  muteButton.setAttribute("aria-label", muteButton.title);
}

function paintBand(input, output) {
  const value = Number(input.value);
  input.style.setProperty("--fill", `${((value + EQ_LIMIT) / (2 * EQ_LIMIT)) * 100}%`);
  output.textContent = `${value > 0 ? "+" : ""}${value} dB`;
  input.setAttribute("aria-valuetext", output.textContent);
}

function setEqInputs(values) {
  bandInputs.forEach(({ input, output }, index) => {
    input.value = String(values?.[index] ?? 0);
    paintBand(input, output);
  });
  renderPreset(values);
}

function renderPreset(values) {
  const match = PRESETS.find((preset) => preset.eq.every((value, index) => value === (values?.[index] ?? 0)));
  presetName.textContent = match ? match.name : "Vlastní";
  [...presetsBox.children].forEach((button) => {
    button.setAttribute("aria-pressed", String(button.textContent === match?.name));
  });
}

function currentEq() {
  return bandInputs.map(({ input }) => Number(input.value));
}

function trackDragging(input, name) {
  input.addEventListener("pointerdown", () => {
    dragging = name;
  });
  const stop = () => {
    if (dragging === name) dragging = null;
  };
  input.addEventListener("pointerup", stop);
  input.addEventListener("pointercancel", stop);
  input.addEventListener("change", stop);
}
