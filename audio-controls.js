// Hlasitost, zesílení nad 100 % a ekvalizér pro video v kartě (panel Zvuk a zkratky).
// - Do 100 % mění jen hlasitost samotného videa, takže funguje všude a s ničím nekoliduje.
// - Zesílení nad 100 % a ekvalizér jdou přes Web Audio: video -> 5 pásem EQ -> zesílení -> omezovač.
//   Řetězec se zapojí, až ho uživatel poprvé potřebuje, a pak už u videa zůstane
//   (createMediaElementSource nejde vrátit). Na výchozích hodnotách zvuk nemění.
// - Chrome pustí Web Audio až poté, co uživatel na stránku aspoň jednou klikl. Do té doby
//   zesílení ani EQ nezapojujeme, jinak by video úplně ztichlo.
(() => {
  const MAX_LEVEL = 3;
  const EQ_BANDS = [
    { frequency: 60, type: "lowshelf" },
    { frequency: 250, type: "peaking" },
    { frequency: 1000, type: "peaking" },
    { frequency: 4000, type: "peaking" },
    { frequency: 12000, type: "highshelf" }
  ];
  const EQ_LIMIT = 12;
  const RESUME_TIMEOUT_MS = 400;
  const BROADCAST_EVERY_MS = 150;

  const NOTICE_ACTIVATION = "Chrome pustí zesílení a ekvalizér až po kliknutí do stránky s videem. Klikni jednou na video, nastavení se pak zapne samo.";
  const NOTICE_CROSS_ORIGIN = "U tohohle videa zesílení ani ekvalizér nejdou: web ho posílá z cizí domény a Chrome by ho úplně ztlumil. Hlasitost do 100 % funguje.";
  const NOTICE_PROTECTED = "Tohle video je chráněné (DRM), Chrome jeho zvuk rozšíření nepustí. Zesílení ani ekvalizér na něj nejdou, hlasitost do 100 % funguje.";
  const NOTICE_TAKEN = "Tenhle web si zvuk videa zpracovává sám, zesílení ani ekvalizér na něj nejdou. Hlasitost do 100 % funguje.";

  // Nastavení karty: platí pro všechna videa v ní (i další reel nebo video na YouTube).
  let gainLevel = 1;
  let eq = EQ_BANDS.map(() => 0);
  let ctx = null;
  let chain = null;
  const tapped = new WeakSet();
  // Požadavek, který čeká na první kliknutí do stránky.
  let pending = null;
  let lastBroadcast = 0;
  let broadcastTimer = null;

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type !== "audio") return;
    handle(message)
      .then(sendResponse, (error) => {
        console.debug("YouTube Mini: zvuk se nepodařilo nastavit:", error);
        sendResponse(snapshot(targetVideo(), null));
      });
    return true;
  });

  // Nově spuštěné video (další reel, Shorts, reklama) dostane stejné zesílení a EQ.
  document.addEventListener("play", (event) => {
    const video = event.target;
    if (!(video instanceof HTMLVideoElement)) return;
    if (needsProcessing() && !tapped.has(video)) void tap(video);
    scheduleBroadcast();
  }, true);
  document.addEventListener("volumechange", (event) => {
    if (event.target === targetVideo()) scheduleBroadcast();
  }, true);

  async function handle(message) {
    const video = targetVideo();
    if (!video) return snapshot(null, null);

    if (message.action === "get") return snapshot(video, pending ? NOTICE_ACTIVATION : null);

    let level = null;
    if (message.action === "step") {
      const delta = Number(message.delta) || 0;
      level = Math.round((currentLevel(video) + delta) * 10) / 10;
    } else if (message.action === "set" && message.level != null) {
      level = Number(message.level);
    }
    const nextEq = Array.isArray(message.eq) ? sanitizeEq(message.eq) : null;
    const muted = typeof message.muted === "boolean" ? message.muted : null;

    const notice = await apply(video, { level, eq: nextEq, muted });
    return snapshot(video, notice);
  }

  async function apply(video, { level, eq: nextEq, muted }) {
    if (muted != null) video.muted = muted;

    let volume = null;
    let wantGain = gainLevel;
    if (level != null && Number.isFinite(level)) {
      const clamped = clamp(level, 0, MAX_LEVEL);
      volume = Math.min(clamped, 1);
      wantGain = Math.max(clamped, 1);
      // Posunutí hlasitosti nahoru zruší ztlumení, jako u běžného přehrávače.
      if (muted == null && clamped > 0 && video.muted) video.muted = false;
    }
    const wantEq = nextEq || eq;

    let notice = null;
    if (wantGain > 1 || !isFlat(wantEq)) {
      notice = await tap(video);
      if (notice) {
        if (notice === NOTICE_ACTIVATION) {
          pending = { level, eq: nextEq };
          waitForActivation();
        }
        // Bez Web Audio jde jen hlasitost do 100 %.
        if (volume != null) video.volume = volume;
        return notice;
      }
    }

    pending = null;
    if (volume != null) video.volume = volume;
    gainLevel = wantGain;
    eq = wantEq;
    updateChain();
    return null;
  }

  // Zapojí video do řetězce. Vrací null, nebo důvod, proč to nejde.
  async function tap(video) {
    if (tapped.has(video)) return null;
    // Zvuk z videa s DRM (EME) dává Chrome do Web Audio jen jako ticho.
    if (video.mediaKeys) return NOTICE_PROTECTED;
    if (!canTap(video)) return NOTICE_CROSS_ORIGIN;

    if (!ctx) {
      ctx = new AudioContext();
      chain = buildChain(ctx);
      ctx.addEventListener("statechange", () => {
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
      });
    }
    if (ctx.state !== "running") {
      await Promise.race([
        ctx.resume().catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, RESUME_TIMEOUT_MS))
      ]);
    }
    // Spuštěný kontext je podmínka: video zapojené do pozastaveného by ztichlo.
    if (ctx.state !== "running") return NOTICE_ACTIVATION;
    if (tapped.has(video)) return null;

    try {
      ctx.createMediaElementSource(video).connect(chain.input);
    } catch (error) {
      console.debug("YouTube Mini: video nejde zapojit do Web Audio:", error);
      return NOTICE_TAKEN;
    }
    tapped.add(video);
    return null;
  }

  function buildChain(audio) {
    const filters = EQ_BANDS.map(({ frequency, type }) => {
      const filter = audio.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = frequency;
      if (type === "peaking") filter.Q.value = 1;
      filter.gain.value = 0;
      return filter;
    });
    const gain = audio.createGain();
    const limiter = audio.createDynamicsCompressor();
    filters.reduce((previous, next) => previous.connect(next));
    filters[filters.length - 1].connect(gain).connect(limiter).connect(audio.destination);
    const chainNodes = { input: filters[0], filters, gain, limiter };
    setLimiter(chainNodes.limiter, false);
    return chainNodes;
  }

  function updateChain() {
    if (!chain) return;
    const now = ctx.currentTime;
    chain.filters.forEach((filter, index) => filter.gain.setTargetAtTime(eq[index], now, 0.02));
    chain.gain.gain.setTargetAtTime(gainLevel, now, 0.02);
    // Omezovač zasahuje jen tehdy, když může zvuk přetéct: zesílení nebo zvednuté pásmo.
    setLimiter(chain.limiter, gainLevel > 1 || eq.some((value) => value > 0));
  }

  function setLimiter(limiter, on) {
    limiter.threshold.value = on ? -1 : 0;
    limiter.knee.value = 0;
    limiter.ratio.value = on ? 20 : 1;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.25;
  }

  function waitForActivation() {
    if (waitForActivation.armed) return;
    waitForActivation.armed = true;
    const onActivation = () => {
      waitForActivation.armed = false;
      window.removeEventListener("pointerdown", onActivation, true);
      window.removeEventListener("keydown", onActivation, true);
      const request = pending;
      const video = targetVideo();
      if (!request || !video) return;
      void apply(video, request).then(scheduleBroadcast);
    };
    window.addEventListener("pointerdown", onActivation, true);
    window.addEventListener("keydown", onActivation, true);
  }

  // Web Audio smí číst jen zvuk ze stejného původu, jinak ho Chrome nahradí tichem.
  function canTap(video) {
    if (video.srcObject) return true;
    const src = video.currentSrc || video.src;
    if (!src) return false;
    if (/^(blob|data):/i.test(src)) return true;
    if (video.crossOrigin != null) return true;
    try {
      return new URL(src, location.href).origin === location.origin;
    } catch {
      return false;
    }
  }

  function needsProcessing() {
    return gainLevel > 1 || !isFlat(eq);
  }

  function currentLevel(video) {
    return video.volume * (tapped.has(video) ? gainLevel : 1);
  }

  function snapshot(video, notice) {
    if (!video) {
      return { available: false, maxLevel: MAX_LEVEL, eq: [...eq], bands: EQ_BANDS.map((b) => b.frequency) };
    }
    return {
      available: true,
      level: currentLevel(video),
      muted: video.muted,
      eq: [...eq],
      bands: EQ_BANDS.map((b) => b.frequency),
      eqLimit: EQ_LIMIT,
      maxLevel: MAX_LEVEL,
      processing: tapped.has(video),
      notice
    };
  }

  function scheduleBroadcast() {
    clearTimeout(broadcastTimer);
    const wait = Math.max(0, BROADCAST_EVERY_MS - (Date.now() - lastBroadcast));
    broadcastTimer = setTimeout(() => {
      lastBroadcast = Date.now();
      try {
        chrome.runtime.sendMessage({
          type: "audio-state",
          state: snapshot(targetVideo(), pending ? NOTICE_ACTIVATION : null)
        }).catch(() => {});
      } catch {
        // Rozšíření bylo znovu načteno a tahle stránka ještě ne.
      }
    }, wait);
  }

  function sanitizeEq(values) {
    return EQ_BANDS.map((_, index) => {
      const value = Number(values[index]);
      return Number.isFinite(value) ? clamp(Math.round(value), -EQ_LIMIT, EQ_LIMIT) : 0;
    });
  }

  function isFlat(values) {
    return values.every((value) => value === 0);
  }

  // Video v PiP, jinak největší video na stránce (hrající má přednost).
  function targetVideo() {
    const pip = document.pictureInPictureElement;
    if (pip instanceof HTMLVideoElement) return pip;
    let best = null;
    let bestScore = 0;
    for (const video of document.querySelectorAll("video")) {
      if (video.readyState < HTMLMediaElement.HAVE_METADATA) continue;
      const rect = video.getBoundingClientRect();
      const score = rect.width * rect.height * (video.paused ? 1 : 4);
      if (score > bestScore) {
        best = video;
        bestScore = score;
      }
    }
    return best;
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }
})();
