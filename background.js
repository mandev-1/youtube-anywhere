// Manifest V3 service worker.
// Jeden skutečný <video> z YouTube, Kicku, Twitche nebo Instagramu -> nativní Picture-in-Picture.
// Žádné kopírování streamu ani druhé audio v jiné záložce.

// Podporované weby: musí odpovídat host_permissions a content_scripts v manifestu.
const VIDEO_SITE_PATTERNS = [
  "https://www.youtube.com/*",
  "https://m.youtube.com/*",
  "https://kick.com/*",
  "https://www.kick.com/*",
  "https://www.twitch.tv/*",
  "https://m.twitch.tv/*",
  "https://twitch.tv/*",
  "https://www.instagram.com/*",
  "https://instagram.com/*"
];
const VIDEO_SITE_URL = /^https:\/\/(?:(?:www\.|m\.)youtube\.com|(?:www\.)?kick\.com|(?:(?:www|m)\.)?twitch\.tv|(?:www\.)?instagram\.com)\//i;
const PLACEMENT_MARGIN = 16;
const PIP_SIZE = { width: 360, height: 220 };
const SEEK_STEP = 10;
const VOLUME_STEP = 0.1;
const BADGE_FLASH_MS = 1500;
const AUDIO_MENU_ID = "audio-panel";

// Je-li PiP okno dostupné přes chrome.windows, zkusíme jej posunout vlevo dolů.
let placement = null;
let activePipTabId = null;

chrome.action.onClicked.addListener((clickedTab) => {
  // Bez await v handleru – Chrome může předat uživatelské gesto do executeScript.
  void toggleFromAction(clickedTab);
});

chrome.runtime.onInstalled.addListener(() => {
  // Pravé kliknutí na ikonu rozšíření: panel Zvuk.
  chrome.contextMenus.create({
    id: AUDIO_MENU_ID,
    title: "Zvuk: hlasitost, zesílení a ekvalizér",
    contexts: ["action"]
  }, () => void chrome.runtime.lastError);
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === AUDIO_MENU_ID) openAudioPanel(tab);
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === "audio_panel") {
    // sidePanel.open musí běžet hned v obsluze zkratky, jinak Chrome ztratí gesto uživatele.
    openAudioPanel(tab);
  } else if (command === "volume_up" || command === "volume_down") {
    void stepVolume(command === "volume_up" ? VOLUME_STEP : -VOLUME_STEP);
  } else if (command === "next_video" || command === "prev_video") {
    void sendToVideoTab({ type: "navigate-reel", direction: command === "next_video" ? 1 : -1 });
  } else if (command === "play_pause") {
    // Obslouží media-controls.js; přetáčí jen tam, kde to kanál dovoluje.
    void sendToVideoTab({ type: "media-control", action: "toggle" });
  } else if (command === "seek_backward" || command === "seek_forward") {
    void sendToVideoTab({
      type: "media-control",
      action: "seek",
      offset: command === "seek_forward" ? SEEK_STEP : -SEEK_STEP
    });
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Panel Zvuk: požadavek pro kartu s videem, odpověď i s tím, o kterou kartu jde.
  // Jen ze stránek rozšíření, ne z content scriptů na webech.
  if (message?.type === "audio-request" && sender?.url?.startsWith(chrome.runtime.getURL(""))) {
    void sendToVideoTab({ ...message.request, type: "audio" }).then(({ tab, response }) => {
      sendResponse({
        tab: tab ? { id: tab.id, title: tab.title, favIconUrl: tab.favIconUrl, host: hostOf(tab.url) } : null,
        state: response ?? null
      });
    });
    return true;
  }

  // autopip.js hlásí každé otevření/zavření PiP (i automatické a přes křížek).
  if (message?.type !== "pip-state") return;
  if (message.state === "opened") {
    if (sender?.tab?.id != null) {
      activePipTabId = sender.tab.id;
    }
    void showStatus("ON", "YouTube Mini běží. Kliknutím ho vypneš.");
  } else {
    if (sender?.tab?.id != null && sender.tab.id === activePipTabId) {
      activePipTabId = null;
    }
    void showStatus("OFF", "YouTube Mini vypnuto.");
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  if (tabId === activePipTabId) {
    activePipTabId = null;
  }
});

// Návrat na kartu s videem: automaticky otevřené PiP zavřít.
chrome.tabs.onActivated.addListener(({ tabId }) => {
  void closeAutoPip(tabId);
});

chrome.windows.onFocusChanged.addListener(async (windowId) => {
  if (windowId === chrome.windows.WINDOW_ID_NONE) return;
  const [tab] = await chrome.tabs.query({ active: true, windowId }).catch(() => []);
  if (tab?.id != null) void closeAutoPip(tab.id, tab.url);
});

chrome.windows.onCreated.addListener((newWindow) => {
  if (!placement || Date.now() > placement.expiresAt) return;
  if (!newWindow.alwaysOnTop || newWindow.id == null) return;

  void moveToBottomLeft(newWindow.id, placement.browserWindowId);
  placement = null;
});

// Pošle zprávu kartě s videem: nejdřív té s PiP, pak aktivní, pak té, která hraje.
// Vrací vybranou kartu a odpověď content scriptu (když žádná není, undefined).
async function sendToVideoTab(message) {
  let target = null;
  try {
    if (activePipTabId != null) {
      const tab = await chrome.tabs.get(activePipTabId).catch(() => null);
      if (tab && VIDEO_SITE_URL.test(tab.url || "")) target = tab;
    }

    if (!target) {
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true }).catch(() => []);
      if (activeTab && VIDEO_SITE_URL.test(activeTab.url || "")) target = activeTab;
    }

    if (!target) {
      const candidates = await chrome.tabs.query({ url: VIDEO_SITE_PATTERNS });
      candidates.sort((a, b) =>
        Number(Boolean(b.audible)) - Number(Boolean(a.audible)) ||
        (b.lastAccessed || 0) - (a.lastAccessed || 0)
      );
      target = candidates[0] || null;
    }

    if (target?.id != null) {
      // Karta otevřená před instalací rozšíření content script nemá: odpověď je pak undefined.
      const response = await chrome.tabs.sendMessage(target.id, message).catch(() => undefined);
      return { tab: target, response };
    }
  } catch (error) {
    console.debug("YouTube Mini: příkaz pro kartu s videem se nezdařil:", error);
  }
  return { tab: target, response: undefined };
}

function openAudioPanel(tab) {
  const windowId = tab?.windowId ?? chrome.windows.WINDOW_ID_CURRENT;
  chrome.sidePanel.open({ windowId }).catch((error) => {
    console.debug("YouTube Mini: panel Zvuk se nepodařilo otevřít:", error);
  });
}

// Zkratky Zesílit / Ztlumit: ikona na chvíli ukáže novou hlasitost.
async function stepVolume(delta) {
  const { response } = await sendToVideoTab({ type: "audio", action: "step", delta });
  if (!response?.available) {
    await flashBadge("?", "#bb3f35");
    return;
  }
  const text = response.muted ? "0" : String(Math.round(response.level * 100));
  await flashBadge(text, response.notice ? "#bb3f35" : response.level > 1 ? "#c2651a" : "#283d56");
}

// Krátce ukáže text na ikoně a pak vrátí stav PiP (ON/OFF), který tam byl.
let badgeFlash = null;

async function flashBadge(text, color) {
  if (!badgeFlash) {
    const [previousText, previousColor] = await Promise.all([
      chrome.action.getBadgeText({}),
      chrome.action.getBadgeBackgroundColor({})
    ]);
    badgeFlash ??= { text: previousText, color: previousColor, timer: null };
  }
  clearTimeout(badgeFlash.timer);
  await Promise.all([
    chrome.action.setBadgeBackgroundColor({ color }),
    chrome.action.setBadgeText({ text })
  ]);
  badgeFlash.timer = setTimeout(() => {
    const previous = badgeFlash;
    badgeFlash = null;
    void chrome.action.setBadgeBackgroundColor({ color: previous.color });
    void chrome.action.setBadgeText({ text: previous.text });
  }, BADGE_FLASH_MS);
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

async function toggleFromAction(clickedTab) {
  try {
    let target = clickedTab && VIDEO_SITE_URL.test(clickedTab.url || "")
      ? clickedTab
      : null;

    // Kliknutí na ikonu může být i z jiného webu: vyber kartu s videem.
    // Nejdřív preferuj záložku, která vydává zvuk, jinak poslední navštívenou.
    if (!target) {
      const candidates = await chrome.tabs.query({
        url: VIDEO_SITE_PATTERNS
      });
      candidates.sort((a, b) =>
        Number(Boolean(b.audible)) - Number(Boolean(a.audible)) ||
        (b.lastAccessed || 0) - (a.lastAccessed || 0)
      );
      target = candidates[0] || null;
    }

    if (!target?.id) {
      await showStatus("?", "Otevři video na YouTube, Kicku, Twitchi nebo Instagramu a spusť přehrávání.");
      return;
    }

    // Pokud jde o Instagram, pojistíme injektování fixu pro běh na pozadí do MAIN worldu
    if (/instagram\.com/i.test(target.url || "")) {
      await chrome.scripting.executeScript({
        target: { tabId: target.id },
        files: ["instagram-fix.js"],
        world: "MAIN"
      }).catch(() => {});
    }

    // Placement začíná PŘED otevřením PiP: onCreated může přijít ihned.
    placement = {
      browserWindowId: target.windowId,
      expiresAt: Date.now() + 5000
    };

    const executions = await chrome.scripting.executeScript({
      target: { tabId: target.id },
      files: ["pip.js"]
    });

    const result = executions?.[0]?.result;

    if (result?.status === "opened") {
      activePipTabId = target.id;
      await showStatus("ON", "YouTube Mini běží. Kliknutím ho vypneš.");
    } else if (result?.status === "closed") {
      placement = null;
      if (activePipTabId === target.id) activePipTabId = null;
      await showStatus("OFF", "YouTube Mini vypnuto.");
    } else {
      placement = null;
      await showStatus("!", result?.message || "Nepodařilo se zapnout PiP. Zkus kliknout přímo na kartě s videem.");
    }
  } catch (error) {
    placement = null;
    console.error("YouTube Mini:", error);
    await showStatus("!", "PiP se nepodařilo spustit. Otevři video na YouTube, Kicku, Twitchi nebo Instagramu a klikni znovu.");
  }
}

async function closeAutoPip(tabId, knownUrl) {
  try {
    const url = knownUrl ?? (await chrome.tabs.get(tabId)).url;
    if (!VIDEO_SITE_URL.test(url || "")) return;

    // Běží ve stejném izolovaném světě jako pip.js, takže vidí jeho příznak
    // ručně zapnutého PiP. Ruční PiP necháváme otevřené.
    await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        if (!document.pictureInPictureElement || globalThis.__ytMiniManualPip) return;
        return document.exitPictureInPicture().catch(() => {});
      }
    });
  } catch (error) {
    // Karta se načítá, byla zahozena nebo zavřena – není co zavírat.
    console.debug("YouTube Mini: zavření PiP po návratu se nepovedlo:", error);
  }
}

async function moveToBottomLeft(pipWindowId, sourceWindowId) {
  try {
    if (sourceWindowId == null) return;
    const source = await chrome.windows.get(sourceWindowId);
    if (source.left == null || source.top == null || source.height == null) return;

    // U některých systémů a verzí Chromu je změna pozice PiP zakázaná.
    // V tom případě zůstává PiP funkční a uživatel může okno přesunout myší.
    await chrome.windows.update(pipWindowId, {
      width: PIP_SIZE.width,
      height: PIP_SIZE.height,
      left: source.left + PLACEMENT_MARGIN,
      top: source.top + Math.max(0, source.height - PIP_SIZE.height - PLACEMENT_MARGIN)
    });
  } catch (error) {
    console.debug("Automatické umístění PiP není dostupné:", error);
  }
}

async function showStatus(badge, title) {
  const color = badge === "!" ? "#bb3f35" : "#283d56";
  if (badgeFlash) {
    // Ikona právě ukazuje hlasitost: stav PiP se ukáže, až zmizí.
    badgeFlash.text = badge;
    badgeFlash.color = color;
    await chrome.action.setTitle({ title });
    return;
  }
  await Promise.all([
    chrome.action.setBadgeBackgroundColor({ color }),
    chrome.action.setBadgeText({ text: badge }),
    chrome.action.setTitle({ title })
  ]);
}
