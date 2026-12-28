import { memo, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { TEAMS, loadSettings, applySettingsToDocument, THEME_KEY, getThemeMode, resolveTheme, applyThemeMode, sitePath, isStandalonePWA, isAndroid } from "./data.js";

const unique = (items) => [...new Set((items || []).filter(Boolean))];

const deliveryList = (value = []) => {
  if (Array.isArray(value)) return value.filter(Boolean);
  if (!value || typeof value !== "object") return [];
  const entries = Object.entries(value).filter(([, delivery]) => delivery != null);
  if (entries.length > 1 && entries.every(([key]) => /^\d+$/.test(key))) {
    entries.sort(([a], [b]) => Number(a) - Number(b));
  }
  return entries.map(([, delivery]) => delivery);
};

export function HalftoneField() {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d", { alpha: true });
    let width = 0, height = 0, dpr = 1, gap = 28, raf = 0, running = false;
    let rgb = "245,238,223";
    // Trail of recent pointer positions; dots are pulled toward the trail,
    // strongest at the head, so the grid visibly follows the cursor/finger.
    const trail = [];
    const trailPool = Array.from({ length: 18 }, () => ({ x: 0, y: 0, life: 0 }));
    let dots = [];
    let scrolling = false, scrollTimer = 0;
    const head = { x: -1000, y: -1000, tx: -1000, ty: -1000, active: false, strength: 0 };
    const reduced = () => {
      const root = document.documentElement;
      return root.dataset.reduceMotion === "1" || root.dataset.fastApp === "1"
        || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    };
    const getRGB = () => getComputedStyle(document.documentElement).getPropertyValue("--halftone-rgb").trim() || rgb;
    const paint = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      const radius = gap * 4.2;
      for (let di = 0; di < dots.length; di += 1) {
        const { x, y } = dots[di];
        {
          let pullX = 0, pullY = 0, glow = 0;
          if (head.strength > 0.01 && trail.length) {
            // Weighted average toward the trail (never summed), capped small,
            // so the grid leans after the cursor instead of collapsing into it.
            let weightSum = 0, avgX = 0, avgY = 0;
            for (let i = 0; i < trail.length; i += 1) {
              const t = trail[i];
              const dx = t.x - x, dy = t.y - y;
              const dist = Math.hypot(dx, dy) || 1;
              const fall = Math.max(0, 1 - dist / radius);
              if (!fall) continue;
              const w = fall * fall * t.life;
              avgX += (dx / dist) * w; avgY += (dy / dist) * w; weightSum += w;
              glow = Math.max(glow, w);
            }
            if (weightSum > 0) {
              const lean = Math.min(1, weightSum) * head.strength;
              pullX = (avgX / weightSum) * lean * gap * 0.16;
              pullY = (avgY / weightSum) * lean * gap * 0.16;
              glow *= head.strength;
            }
          }
          ctx.beginPath();
          ctx.fillStyle = `rgba(${rgb},${(0.16 + glow * 0.28).toFixed(3)})`;
          ctx.arc(x + pullX, y + pullY, 1.15 + glow * 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };
    const resize = () => {
      width = window.innerWidth; height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, width < 700 ? 1.5 : 2);
      gap = Math.max(24, Math.min(34, Math.round(width / 42)));
      dots = [];
      for (let y = gap * .55; y < height + gap; y += gap) for (let x = gap * .55; x < width + gap; x += gap) dots.push({ x, y });
      canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`; canvas.style.height = `${height}px`;
      rgb = getRGB(); paint();
    };
    const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; running = false; };
    const tick = () => {
      if (document.hidden || document.body.dataset.modalOpen === "1") { stop(); return; }
      if (scrolling) { raf = requestAnimationFrame(tick); return; }
      head.x += (head.tx - head.x) * 0.18;
      head.y += (head.ty - head.y) * 0.18;
      head.strength += ((head.active ? 1 : 0) - head.strength) * 0.08;
      const slot = trailPool[trail.length < 18 ? trail.length : 17];
      slot.x = head.x; slot.y = head.y; slot.life = 1;
      trail.unshift(slot);
      if (trail.length > 18) trail.pop();
      trail.forEach((t, i) => { t.life = Math.max(0, 1 - i / 18) * (head.active ? 1 : head.strength); });
      paint();
      if (head.active || head.strength > 0.02) raf = requestAnimationFrame(tick);
      else { trail.length = 0; paint(); stop(); }
    };
    const start = () => { if (!running && !reduced()) { running = true; raf = requestAnimationFrame(tick); } };
    const scorerRoute = /scorer/i.test(window.location.pathname);
    const move = (event) => {
      if (scorerRoute || document.body.dataset.modalOpen === "1" || reduced()) return;
      head.tx = event.clientX; head.ty = event.clientY;
      if (!head.active) { head.x = head.tx; head.y = head.ty; }
      head.active = true; start();
    };
    const leave = () => { head.active = false; start(); };
    const observer = new MutationObserver(() => { rgb = getRGB(); paint(); });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-accent", "data-reduce-motion", "data-fast-app", "data-reduce-background"] });
    const onVis = () => { if (document.hidden) stop(); else paint(); };
    const onScrollFreeze = () => {
      scrolling = true;
      if (scrollTimer) window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => { scrolling = false; paint(); }, 140);
    };
    resize();
    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("scroll", onScrollFreeze, { passive: true });
    window.addEventListener("pointerdown", move, { passive: true });
    document.addEventListener("pointerleave", leave, { passive: true });
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stop(); observer.disconnect();
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("scroll", onScrollFreeze);
      if (scrollTimer) window.clearTimeout(scrollTimer);
      window.removeEventListener("pointerdown", move);
      document.removeEventListener("pointerleave", leave);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);
  return <canvas ref={canvasRef} className="halftone-field" aria-hidden="true" />;
}

const POW_WORDS = ["POW!", "BAM!", "ZING!", "WHACK!", "BONK!", "SMACK!"];
const POW_SELECTOR = [
  ".comic-button", ".run-key", ".tool-button", ".central-scorecard-button",
  ".expand-button", ".back-button", ".undo-button", ".player-pick",
  ".dismissed-option", ".modal-close-button", ".analysis-tabs button",
  ".text-reset", ".light-mode-button", ".dark-mode-button", ".small-control",
].join(",");
const SPARK_SELECTOR = [".nav-link", ".team-badge", ".match-card", ".programme-half"].join(",");

function sparkSvg() {
  return `<svg viewBox="0 0 100 100"><path d="M50 2 L61 38 L96 30 L67 54 L88 88 L50 66 L12 88 L33 54 L4 30 L39 38 Z"/></svg>`;
}

let clickAudioContext = null;
let clickAudioResumePromise = null;

function scheduleClickTune(ctx) {
  if (!ctx) return;
  const now = ctx.currentTime + 0.006;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, now);
  master.gain.exponentialRampToValueAtTime(0.28, now + 0.006);
  master.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
  master.connect(ctx.destination);

  [
    { frequency: 560, start: 0, duration: 0.095 },
    { frequency: 840, start: 0.042, duration: 0.12 },
  ].forEach(({ frequency, start, duration }) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const at = now + start;
    osc.type = "triangle";
    osc.frequency.setValueAtTime(frequency, at);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.9, at + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(at);
    osc.stop(at + duration + 0.015);
  });

  window.setTimeout(() => {
    try { master.disconnect(); } catch {}
  }, 260);
}

function playClickTune() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    clickAudioContext ||= new AudioContextClass();
    const ctx = clickAudioContext;
    const scheduleWhenReady = () => {
      if (ctx.state === "running") scheduleClickTune(ctx);
    };
    if (ctx.state === "suspended") {
      void ctx.resume().then(scheduleWhenReady).catch(() => {});
      return;
    }
    scheduleWhenReady();
  } catch {}
}

function usePressFX() {
  useEffect(() => {
    let layer = document.querySelector(".pow-layer");
    if (!layer) {
      layer = document.createElement("div");
      layer.className = "pow-layer";
      document.body.appendChild(layer);
    }

    let cachedSettings = loadSettings();
    const refreshSettings = (event) => { cachedSettings = event?.detail || loadSettings(); };
    window.addEventListener("glt-settings-updated", refreshSettings);
    window.addEventListener("storage", refreshSettings);
    const settingsNow = () => cachedSettings;
    const pointerStarts = new Map();
    const cancelledPointers = new Set();

    const spawn = (x, y, target) => {
      if (settingsNow().reduceMotion) return;
      if (target.closest(".match-experience-page")) return;
      const isPow = target.closest(POW_SELECTOR);
      const isSpark = !isPow && target.closest(SPARK_SELECTOR);
      if (!isPow && !isSpark) return;

      const el = document.createElement("div");
      const rot = `${(Math.random() * 22 - 11).toFixed(1)}deg`;

      if (isPow) {
        el.className = "pow-burst";
        el.textContent = POW_WORDS[Math.floor(Math.random() * POW_WORDS.length)];
        el.style.setProperty("--pow-rot", rot);
        el.style.setProperty("--pow-size", `${16 + Math.round(Math.random() * 8)}px`);
      } else {
        el.className = "pow-spark";
        el.innerHTML = sparkSvg();
        el.style.setProperty("--pow-rot", rot);
      }

      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      layer.appendChild(el);
      el.addEventListener("animationend", () => el.remove(), { once: true });
      window.setTimeout(() => el.remove(), 900);
    };

    const onPointerDown = (event) => {
      if (event.button !== undefined && event.button !== 0) return;
      if (event.isPrimary === false) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest("button:disabled")) return;

      pointerStarts.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
        target
      });
      cancelledPointers.delete(event.pointerId);

      const s = settingsNow();
      const isInteractive = target.closest("button, a, select, input, textarea, .run-key, .player-pick, .dismissed-option");
      if (s.soundEffects && isInteractive) playClickTune();
      if (
        s.clickVibration &&
        navigator.vibrate &&
        (event.pointerType === "touch" || !event.pointerType)
      ) {
        if (isInteractive) navigator.vibrate(12);
      }
    };

    const onPointerMove = (event) => {
      const start = pointerStarts.get(event.pointerId);
      if (!start || cancelledPointers.has(event.pointerId)) return;
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 16) {
        cancelledPointers.add(event.pointerId);
      }
    };

    const onPointerUp = (event) => {
      const start = pointerStarts.get(event.pointerId);
      pointerStarts.delete(event.pointerId);

      if (event.isPrimary === false || !start || cancelledPointers.has(event.pointerId)) {
        cancelledPointers.delete(event.pointerId);
        return;
      }

      cancelledPointers.delete(event.pointerId);
      // Only a tap gets a POW/spark. A finger that moved to scroll is ignored.
      spawn(event.clientX, event.clientY, start.target);
    };

    const onPointerCancel = (event) => {
      pointerStarts.delete(event.pointerId);
      cancelledPointers.delete(event.pointerId);
    };

    document.addEventListener("pointerdown", onPointerDown, { passive: true });
    document.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("pointerup", onPointerUp, { passive: true });
    document.addEventListener("pointercancel", onPointerCancel, { passive: true });

    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerup", onPointerUp);
      document.removeEventListener("pointercancel", onPointerCancel);
      window.removeEventListener("glt-settings-updated", refreshSettings);
      window.removeEventListener("storage", refreshSettings);
    };
  }, []);
}
function useConnectivityStatus() {
  useEffect(() => {
    let active = true;
    let firebaseUnsubscribe = () => {};
    let offlineTimer = 0;

    // The banner describes the device's internet connection, not Firebase's
    // realtime socket. A Firebase websocket can reconnect independently while
    // the browser is online, so it must never trigger the public offline banner.
    const markOnline = () => {
      if (!active) return;
      if (offlineTimer) window.clearTimeout(offlineTimer);
      offlineTimer = 0;
      document.documentElement.dataset.offline = "0";
    };

    const markOffline = () => {
      if (!active || offlineTimer || document.documentElement.dataset.offline === "1") return;
      // Ignore brief radio handovers and startup/network transitions.
      offlineTimer = window.setTimeout(() => {
        offlineTimer = 0;
        if (active && navigator.onLine === false) {
          document.documentElement.dataset.offline = "1";
        }
      }, 2000);
    };

    const onBrowserOnline = () => markOnline();
    const onBrowserOffline = () => markOffline();

    if (navigator.onLine === false) markOffline();
    else markOnline();
    window.addEventListener("online", onBrowserOnline);
    window.addEventListener("offline", onBrowserOffline);

    // Firebase connectivity remains useful for resuming queued writes, but is
    // deliberately independent from the browser's internet-status banner.
    const idle = window.requestIdleCallback ? window.requestIdleCallback.bind(window) : (fn) => window.setTimeout(fn, 1200);
    void new Promise((resolve) => idle(resolve)).then(() => Promise.all([import("./firebase.js"), import("./store.js")])).then(([{ watchFirebaseConnection }, { flushPendingWrites }]) =>
      watchFirebaseConnection((connected) => {
        if (connected) void flushPendingWrites();
      })
    ).then((unsubscribe) => {
      if (!active) unsubscribe?.();
      else if (typeof unsubscribe === "function") firebaseUnsubscribe = unsubscribe;
    }).catch((error) => {
      console.warn("Firebase reconnect monitor could not be started.", error);
    });

    return () => {
      active = false;
      if (offlineTimer) window.clearTimeout(offlineTimer);
      firebaseUnsubscribe?.();
      window.removeEventListener("online", onBrowserOnline);
      window.removeEventListener("offline", onBrowserOffline);
      delete document.documentElement.dataset.offline;
    };
  }, []);
}


function useDeviceNotifications() {
  const [settings, setSettings] = useState(() => loadSettings());

  useEffect(() => {
    const onSettings = (event) => setSettings(event.detail || loadSettings());
    const onStorage = () => setSettings(loadSettings());
    window.addEventListener("glt-settings-updated", onSettings);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("glt-settings-updated", onSettings);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  useEffect(() => {
    if (!isStandalonePWA() || !isAndroid() || !settings.notifications || typeof Notification === "undefined" || Notification.permission !== "granted") return undefined;
    let active = true;
    let unsubscribeMatches = () => {};
    let unsubscribeNotifications = () => {};
    const STARTED_KEY = "glt_notified_match_starts_v2";
    const CUSTOM_KEY = "glt_seen_push_notifications_v1";
    const readSet = (key) => {
      try { return new Set(JSON.parse(localStorage.getItem(key) || "[]")); } catch { return new Set(); }
    };
    const saveSet = (key, set) => {
      try { localStorage.setItem(key, JSON.stringify([...set].slice(-200))); } catch {}
    };
    const show = async (title, body, tag = "glc-notification") => {
      try {
        const registration = await navigator.serviceWorker?.ready;
        if (!registration?.showNotification) return;
        await registration.showNotification(title, {
          body,
          icon: sitePath("/assets/glc27-favicon.png"),
          badge: sitePath("/assets/glc27-favicon.png"),
          tag,
          renotify: true,
          data: { matchId: "" }
        });
      } catch {}
    };

    let seededStarts = false, seededCustom = false;
    void import("./firebase.js").then(({ subscribeFirebaseMatches }) => subscribeFirebaseMatches((matches) => {
      if (!active) return;
      const seen = readSet(STARTED_KEY);
      if (!seededStarts) { seededStarts = true;
        for (const [id, match] of Object.entries(matches || {})) if (match?.status && match.status !== "upcoming") seen.add(id);
        saveSet(STARTED_KEY, seen); return;
      }
      for (const [id, match] of Object.entries(matches || {})) {
        const started = match?.status && match.status !== "upcoming" && (match?.status === "live" || match?.status === "innings2" || match?.status === "completed" || Array.isArray(match?.innings) && match.innings.length);
        if (!started || seen.has(id)) continue;
        seen.add(id);
        void show("GLC27 — Match started", `${match?.label || id} • ${match?.t1 || "A"} vs ${match?.t2 || "B"}`, `glc-started-${id}`);
      }
      saveSet(STARTED_KEY, seen);
    })).then((unsubscribe) => { if (active && typeof unsubscribe === "function") unsubscribeMatches = unsubscribe; });

    void import("./firebase.js").then(({ subscribeFirebaseNotifications }) => subscribeFirebaseNotifications((notifications) => {
      if (!active) return;
      const seen = readSet(CUSTOM_KEY);
      if (!seededCustom) { seededCustom = true;
        for (const note of Object.values(notifications || {}).filter(Boolean)) seen.add(String(note.id || `${note.createdAt}:${note.title}`));
        saveSet(CUSTOM_KEY, seen); return;
      }
      const entries = Object.values(notifications || {}).filter(Boolean).sort((a,b) => Number(a.createdAt || 0) - Number(b.createdAt || 0));
      for (const note of entries) {
        const id = String(note.id || `${note.createdAt}:${note.title}`);
        if (seen.has(id)) continue;
        seen.add(id);
        void show(String(note.title || "GLC27"), String(note.body || ""), `glc-push-${id}`);
      }
      saveSet(CUSTOM_KEY, seen);
    })).then((unsubscribe) => { if (active && typeof unsubscribe === "function") unsubscribeNotifications = unsubscribe; });

    return () => { active = false; unsubscribeMatches?.(); unsubscribeNotifications?.(); };
  }, [settings.notifications]);
}

export function SiteFrame({ children, active = "" }) {
  const [resolvedTheme, setResolvedTheme] = useState(() => resolveTheme());
  const toggleTheme = () => {
    const next = resolvedTheme === "dark" ? "light" : "dark";
    try { localStorage.setItem(THEME_KEY, next); } catch {}
    setResolvedTheme(applyThemeMode(next));
  };
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const onSystemChange = () => { if (getThemeMode() === "system") setResolvedTheme(applyThemeMode("system")); };
    const onStorage = (event) => { if (event.key === THEME_KEY) setResolvedTheme(applyThemeMode(getThemeMode())); };
    const onThemeChanged = (event) => { if (event.detail?.resolved) setResolvedTheme(event.detail.resolved); };
    media.addEventListener?.("change", onSystemChange);
    window.addEventListener("storage", onStorage);
    window.addEventListener("glt-theme-changed", onThemeChanged);
    return () => { media.removeEventListener?.("change", onSystemChange); window.removeEventListener("storage", onStorage); window.removeEventListener("glt-theme-changed", onThemeChanged); };
  }, []);
  useEffect(() => {
    if (import.meta.env.PROD && "serviceWorker" in navigator) {
      void navigator.serviceWorker.register(sitePath("/sw.js"), {
        scope: sitePath("/"),
        updateViaCache: "none"
      }).then((registration) => {
        void registration.update();
        if (registration.waiting) {
          registration.waiting.postMessage({ type: "SKIP_WAITING" });
        }
      }).catch((error) => {
        console.warn("PWA service worker registration failed.", error);
      });
    }
    const syncBrowserThemeColor = () => {
      const settings = loadSettings();
      applySettingsToDocument(settings);
      const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
      const fallback = getComputedStyle(document.documentElement).getPropertyValue("--surface").trim() || "#211d17";
      let meta = document.querySelector('meta[name="theme-color"]');
      if (!meta) {
        meta = document.createElement("meta");
        meta.name = "theme-color";
        document.head.appendChild(meta);
      }
      const chromeColor = settings.disableThemedChrome ? fallback : (accent || fallback);
      meta.content = chromeColor;
      meta.setAttribute("data-glt-theme-color", "1");
      let navMeta = document.querySelector('meta[name="msapplication-navbutton-color"]');
      if (!navMeta) { navMeta = document.createElement("meta"); navMeta.name = "msapplication-navbutton-color"; document.head.appendChild(navMeta); }
      navMeta.content = chromeColor;
      let appleMeta = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
      if (!appleMeta) { appleMeta = document.createElement("meta"); appleMeta.name = "apple-mobile-web-app-status-bar-style"; document.head.appendChild(appleMeta); }
      appleMeta.content = settings.disableThemedChrome ? "default" : "black-translucent";
    };
    setResolvedTheme(applyThemeMode(getThemeMode()));
    syncBrowserThemeColor();
    const syncManifest = () => {
      try {
        const settings = loadSettings();
        const theme = ["yellow","peach","mint","sky","lavender","rose","cobalt","scarlet","teal"].includes(settings.themeColor) ? settings.themeColor : "yellow";
        const manifest = document.querySelector('link[rel="manifest"]');
        if (manifest) manifest.href = sitePath(`/manifest-${theme}.webmanifest`);
      } catch {}
    };
    const onSettings = () => { syncBrowserThemeColor(); syncManifest(); };
    window.addEventListener("glt-settings-updated", onSettings);
    window.addEventListener("storage", onSettings);
    syncManifest();
    const browserThemeObserver = new MutationObserver(syncBrowserThemeColor);
    browserThemeObserver.observe(document.documentElement, { attributes:true, attributeFilter:["data-theme"] });
    return () => {
      window.removeEventListener("glt-settings-updated", onSettings);
      window.removeEventListener("storage", onSettings);
      browserThemeObserver.disconnect();
    };
  }, []);
  useEffect(() => {
    const settings = loadSettings();
    if (isStandalonePWA() && settings.autoOpenLastMatch && location.pathname.endsWith("/")) {
      const last = localStorage.getItem("glt_last_match_id");
      if (last) window.location.replace(sitePath(`/match?match=${encodeURIComponent(last)}`));
    }
  }, []);
  useEffect(() => {
    if (!loadSettings().confirmLeaveScorer || !location.pathname.includes("scorer")) return undefined;
    const handler = (event) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);
  useEffect(() => {
    let wakeLock = null;
    const request = async () => {
      if (!loadSettings().keepAwake || !isStandalonePWA() || !navigator.wakeLock?.request) return;
      try { wakeLock = await navigator.wakeLock.request("screen"); } catch {}
    };
    void request();
    const onVisibility = () => { if (document.visibilityState === "visible") void request(); };
    const onSettings = () => { if (loadSettings().keepAwake) void request(); else { void wakeLock?.release?.(); wakeLock = null; } };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("glt-settings-updated", onSettings);
    return () => { document.removeEventListener("visibilitychange", onVisibility); window.removeEventListener("glt-settings-updated", onSettings); void wakeLock?.release?.(); };
  }, []);
  useEffect(() => { document.querySelector(".nav-link.active")?.scrollIntoView({ block: "nearest", inline: "center" }); }, []);
  usePressFX();
  useDeviceNotifications();
  useConnectivityStatus();
  useEffect(() => {
    let frame = 0;
    let headings = [];
    const update = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const topbar = document.querySelector(".topbar");
        const top = (topbar?.getBoundingClientRect().bottom || 58) + 10;
        headings.forEach((heading) => {
          const rect = heading.getBoundingClientRect();
          heading.classList.toggle("is-condensed", rect.top <= top && rect.bottom > top + 8);
        });
      });
    };
    const collect = () => { headings = [...document.querySelectorAll(".match-experience-page .panel-heading[data-anchor-heading]")]; update(); };
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", collect, { passive: true });
    const timer = window.setTimeout(collect, 0);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", collect);
      window.clearTimeout(timer);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);
  return <div className="site-shell">
    <HalftoneField />
    <div className="network-status" role="status" aria-live="polite">Offline. Live scores may pause.</div>
    <div className="ambient ambient-a" /><div className="ambient ambient-b" /><div className="ambient ambient-c" /><div className="grain" />
    <div className="topbar-blur" aria-hidden="true" />
    <header className="topbar">
      <a className="brand-lockup" href={sitePath("/")} aria-label="Gala Luxuria Cup 2027 home"><img className="brand-crest" src={sitePath("/assets/glc27-crest-96.png")} alt="" width="54" height="57" decoding="async" /><span className="brand-copy"><b>Gala Luxuria Cup</b><small>2027</small></span></a>
      <nav aria-label="Primary navigation">
        <a className={`nav-link nav-home ${active === "home" ? "active" : ""}`} href={sitePath("/")} aria-current={active === "home" ? "page" : undefined}>Home</a>
        <a className={`nav-link nav-glc27 ${active === "glc27" ? "active" : ""}`} href={sitePath("/glc27")} aria-current={active === "glc27" ? "page" : undefined}>GLC27</a>
        <a className={`nav-link nav-questionnaire ${active === "questionnaire" ? "active" : ""}`} href={sitePath("/questionnaire")} aria-current={active === "questionnaire" ? "page" : undefined}>Registration</a>
        {isStandalonePWA() ? <a className={`nav-link nav-app ${active === "app" ? "active" : ""}`} href={sitePath("/app")} aria-current={active === "app" ? "page" : undefined}>App</a> : null}
        <a className={`nav-link nav-settings ${active === "settings" ? "active" : ""}`} href={sitePath("/settings")} aria-current={active === "settings" ? "page" : undefined}>Settings</a>
        <a className={`nav-link nav-about ${active === "about" ? "active" : ""}`} href={sitePath("/about")} aria-current={active === "about" ? "page" : undefined}>About</a>
      </nav>
      <div className="topbar-actions"><button type="button" className="theme-quick-toggle" onClick={toggleTheme} aria-label={resolvedTheme === "dark" ? "Switch to light mode" : "Switch to dark mode"} title={resolvedTheme === "dark" ? "Light mode" : "Dark mode"}><span aria-hidden="true">{resolvedTheme === "dark" ? "☀" : "☾"}</span></button></div>
    </header>
    {children}
    <BackToTop />
  </div>;
}

function BackToTop() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    let frame = 0; let shown = false;
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const next = window.scrollY > 700;
        if (next !== shown) { shown = next; setShow(next); }
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); if (frame) window.cancelAnimationFrame(frame); };
  }, []);
  if (!show) return null;
  return <button type="button" className="back-to-top" aria-label="Back to top" onClick={() => window.scrollTo({ top: 0, behavior: document.documentElement.dataset.reduceMotion === "1" || document.documentElement.dataset.fastApp === "1" ? "auto" : "smooth" })}>↑ Top</button>;
}

export function ComicTitle({ as: Tag = "h1", children, className = "" }) {
  return <Tag className={`comic-title ${className}`}>{children}</Tag>;
}

export function Modal({ children, onClose, origin = null, className = "", ariaLabel = "Dialog", morphName = "" }) {
  const [closing, setClosing] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const closingRef = useRef(false);
  const closeTimerRef = useRef(null);
  const shellRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const requestClose = () => {
    if (!onCloseRef.current || closingRef.current) return; // mandatory modal: no-op, never invisible trap
    closingRef.current = true;
    if (document.documentElement.dataset.reduceMotion === "1" || document.documentElement.dataset.fastApp === "1") { onCloseRef.current?.(); return; }
    setClosing(true);
    closeTimerRef.current = window.setTimeout(() => onCloseRef.current?.(), 110);
  };
  useEffect(() => {
    const token = {};
    modalStack.push(token);
    const previouslyFocused = document.activeElement;
    const shell = shellRef.current;
    const focusables = () => [...(shell?.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])') || [])].filter((el) => el.offsetParent !== null || el === document.activeElement);
    const first = shell?.querySelector(".modal-close-button, .close-button") || focusables()[0];
    first?.focus?.({ preventScroll: true });
    const onKeyDown = (event) => {
      if (modalStack.at(-1) !== token) return; // only topmost modal reacts
      if (event.key === "Escape") { event.stopPropagation(); requestClose(); }
      if (event.key === "Tab") {
        const items = focusables();
        if (!items.length) return;
        const firstEl = items[0], lastEl = items[items.length - 1];
        if (event.shiftKey && document.activeElement === firstEl) { event.preventDefault(); lastEl.focus(); }
        else if (!event.shiftKey && document.activeElement === lastEl) { event.preventDefault(); firstEl.focus(); }
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    const count = Number(document.body.dataset.modalCount || 0) + 1;
    document.body.dataset.modalCount = String(count);
    document.body.dataset.modalOpen = "1";
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      window.clearTimeout(closeTimerRef.current);
      const idx = modalStack.indexOf(token);
      if (idx >= 0) modalStack.splice(idx, 1);
      const next = Math.max(0, Number(document.body.dataset.modalCount || 1) - 1);
      document.body.dataset.modalCount = String(next);
      if (!next) { delete document.body.dataset.modalOpen; document.body.style.overflow = prevOverflow; }
      previouslyFocused?.focus?.({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return undefined;
    let last = false;
    const update = (event) => {
      const node = event?.target && event.target instanceof Element ? event.target : shell;
      const next = node.scrollTop > 4;
      if (next !== last) { last = next; setScrolled(next); }
    };
    shell.addEventListener("scroll", update, { passive: true, capture: true });
    return () => shell.removeEventListener("scroll", update, true);
  }, []);
  const style = origin ? { "--origin-x": `${origin.x}px`, "--origin-y": `${origin.y}px` } : undefined;
  const modal = <div className={`modal-backdrop ${closing ? "is-closing" : ""}`} onClick={requestClose} style={style} role="presentation">
    <div ref={shellRef} className={`modal-shell ${className} ${closing ? "is-closing" : ""} ${scrolled ? "is-scrolled" : ""}`} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={ariaLabel} style={style}>{children}</div>
  </div>;
  return typeof document === "undefined" ? modal : createPortal(modal, document.body);
}

/** Opens a modal by morphing the clicked trigger element into the modal shell
 * (matching view-transition-name on both), so the card visually zooms into
 * becoming the popup instead of just appearing. Falls back to a plain open
 * on browsers without View Transitions or when the user prefers less motion. */
export function morphOpen(event, vtName, openFn) {
  // Open immediately. The old implementation combined the View Transitions API
  // with the newly mounted modal, which could leave the trigger painted above the
  // expanded card while the transition settled. The modal now owns its own short
  // CSS entry animation, with reduced-motion falling back to an instant open.
  void event;
  void vtName;
  openFn();
}
