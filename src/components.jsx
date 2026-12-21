import { memo, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { TEAMS, loadSettings, applySettingsToDocument, THEME_KEY, getThemeMode, resolveTheme, applyThemeMode, sitePath, isStandalonePWA, isAndroid } from "./data.js";
import { watchFirebaseConnection, subscribeFirebaseMatches, subscribeFirebaseNotifications } from "./firebase.js";
import { flushPendingWrites } from "./store.js";
import { computeInnings, fallOfWickets, inningsAnalytics, teamStats, deliveryLabel, deliveryDescription } from "./engine.js";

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
      for (let y = gap * .55; y < height + gap; y += gap) {
        for (let x = gap * .55; x < width + gap; x += gap) {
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
      canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`; canvas.style.height = `${height}px`;
      rgb = getRGB(); paint();
    };
    const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; running = false; };
    const tick = () => {
      if (document.hidden || document.body.dataset.modalOpen === "1") { stop(); return; }
      head.x += (head.tx - head.x) * 0.18;
      head.y += (head.ty - head.y) * 0.18;
      head.strength += ((head.active ? 1 : 0) - head.strength) * 0.08;
      trail.unshift({ x: head.x, y: head.y, life: 1 });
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
    resize();
    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", move, { passive: true });
    document.addEventListener("pointerleave", leave, { passive: true });
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stop(); observer.disconnect();
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", move);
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
function useComicNavigation() {
  useEffect(() => {
    // Native navigation is intentionally used here. The previous View Transition
    // wrapper delayed rapid page switches and made scoring controls feel sticky.
    return undefined;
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
    void watchFirebaseConnection((connected) => {
      if (connected) void flushPendingWrites();
    }).then((unsubscribe) => {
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

    void subscribeFirebaseMatches((matches) => {
      if (!active) return;
      const seen = readSet(STARTED_KEY);
      for (const [id, match] of Object.entries(matches || {})) {
        const started = match?.status && match.status !== "upcoming" && (match?.status === "live" || match?.status === "innings2" || match?.status === "completed" || Array.isArray(match?.innings) && match.innings.length);
        if (!started || seen.has(id)) continue;
        seen.add(id);
        void show("GLC27 — Match started", `${match?.label || id} • ${match?.t1 || "A"} vs ${match?.t2 || "B"}`, `glc-started-${id}`);
      }
      saveSet(STARTED_KEY, seen);
    }).then((unsubscribe) => { if (active && typeof unsubscribe === "function") unsubscribeMatches = unsubscribe; });

    void subscribeFirebaseNotifications((notifications) => {
      if (!active) return;
      const seen = readSet(CUSTOM_KEY);
      const entries = Object.values(notifications || {}).filter(Boolean).sort((a,b) => Number(a.createdAt || 0) - Number(b.createdAt || 0));
      for (const note of entries) {
        const id = String(note.id || `${note.createdAt}:${note.title}`);
        if (seen.has(id)) continue;
        seen.add(id);
        void show(String(note.title || "GLC27"), String(note.body || ""), `glc-push-${id}`);
      }
      saveSet(CUSTOM_KEY, seen);
    }).then((unsubscribe) => { if (active && typeof unsubscribe === "function") unsubscribeNotifications = unsubscribe; });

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
    document.addEventListener("visibilitychange", onVisibility);
    return () => { document.removeEventListener("visibilitychange", onVisibility); void wakeLock?.release?.(); };
  }, []);
  usePressFX();
  useDeviceNotifications();
  useComicNavigation();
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
      <a className="brand-lockup" href={sitePath("/")} aria-label="Gala Luxuria Cup 2027 home"><img className="brand-crest" src={sitePath("/assets/glc27-favicon.png")} alt="" /><span className="brand-copy"><b>Gala Luxuria Cup</b><small>2027</small></span></a>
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
  return <button type="button" className="back-to-top" aria-label="Back to top" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>↑ Top</button>;
}

export function ComicTitle({ as: Tag = "h1", children, className = "" }) {
  return <Tag className={`comic-title ${className}`}>{children}</Tag>;
}

export function WicketCount({ wickets, deliveries, retiredHurt = [], className = "" }) {
  const normalizedDeliveries = deliveryList(deliveries);
  const falls = useMemo(() => fallOfWickets(normalizedDeliveries), [normalizedDeliveries]);
  const [open, setOpen] = useState(false);
  const hurt = unique(retiredHurt);
  if (!falls.length && !hurt.length) return <span className={className}>{wickets}</span>;
  const list = falls.slice().reverse();
  return <span
    className={`wicket-count-wrap ${className}`}
    tabIndex={0}
    aria-label={`${wickets} wickets down. Fall of wickets${hurt.length ? `, ${hurt.join(", ")} retired hurt` : ""}`}
    onMouseEnter={() => setOpen(true)}
    onMouseLeave={() => setOpen(false)}
    onFocus={() => setOpen(true)}
    onBlur={() => setOpen(false)}
  >
    <span className="wicket-count-number">{wickets}</span>
    {hurt.map((name) => <span className="retired-hurt-slot" key={`hurt-${name}`} title={`${name} retired hurt`}><span>H</span><b>{name}</b></span>)}
    {open && <span className="wicket-tip-pop" role="tooltip">
      {hurt.length > 0 && <><span className="wicket-tip-title">RETIRED HURT</span>{hurt.map((name) => <span className="wicket-tip-row" key={`hurt-tip-${name}`}><b>{name}</b><span>H · back after 2 wickets</span></span>)}</>}
      {list.length > 0 && <><span className="wicket-tip-title">FALL OF WICKETS</span>{list.map((f, i) => <span className="wicket-tip-row" key={`fow-${i}-${f.dismissed}`}><b>{f.dismissed}</b><span>{f.wicketType}{f.bowler ? ` · b. ${f.bowler}` : ""}{f.fielder ? ` (${f.fielder})` : ""}</span></span>)}</>}
    </span>}
  </span>;
}

export function TeamBadge({ code, large = false, teams = TEAMS }) {
  const team = teams?.[code] || TEAMS[code];
  if (!team) return null;
  return <div className={`team-badge ${large ? "large" : ""}`} style={{ "--team": team.accent, "--team-paper": team.paper }} role="img" aria-label={team.name}><span aria-hidden="true">{team.code}</span></div>;
}

export function ScoreMini({ state, fixture }) {
  const scores = state.innings.map((inn) => computeInnings(inn.deliveries));
  if (!scores.length) return <span className="score-empty">NO SCORE YET</span>;
  return <>{scores.map((score, index) => <span key={`${fixture.id}-score-${index}`}>{fixture[index === 0 ? "t1" : "t2"]} <b>{score.runs}/{score.wickets}</b> <small>({score.overs}.{score.balls})</small></span>)}</>;
}

function resultClass(d) {
  if (d.retired) return "is-retired";
  if (d.wicket) return "is-wicket";
  if (d.noBall) return "is-no-ball";
  if (d.wide) return "is-wide";
  if (d.runs === 4) return "is-four";
  if (d.runs === 6) return "is-six";
  if (d.runs === 0) return "is-dot";
  return "is-run";
}

export const Commentary = memo(function Commentary({ deliveries, limit = null }) {
  const normalizedDeliveries = deliveryList(deliveries);
  if (!normalizedDeliveries.length) return <div className="empty-state">No balls bowled yet.</div>;
  const reversed = normalizedDeliveries.slice().reverse();
  const shown = limit ? reversed.slice(0, limit) : reversed;
  return <div className="commentary-list">
    {limit && normalizedDeliveries.length > limit && <div className="commentary-truncated-note">Last {limit} of {normalizedDeliveries.length} balls. Expand for the rest.</div>}
    {shown.map((d, index) => <div className={`commentary-row ${resultClass(d)}`} key={`commentary-${index}-${d.striker || "batter"}-${d.bowler || "bowler"}-${d.wicketType || d.retirementType || "run"}`}>
      <span className="ball-mark">{deliveryLabel(d)}</span>
      <div><b>{d.striker || "—"}</b><span>{deliveryDescription(d)}</span></div>
      <small>{d.bowler || "—"}</small>
    </div>)}
  </div>;
});
Commentary.defaultLimit = 6;

export const Scorecard = memo(function Scorecard({ innings = [], superOvers = [], manualAdjustments = null }) {
  const renderStage = (stageInnings, label, keyPrefix, adjustments = {}) => <>
    <div className="scorecard-stage-heading"><span>{label}</span></div>
    {stageInnings.map((inn, inningsIndex) => {
      const adjustment = Number(adjustments?.[inn.battingTeam]) || 0;
      const c = computeInnings(inn.deliveries, { manualAdjustment: adjustment });
      return <div className="scorecard-innings" key={`${keyPrefix}-${inn.battingTeam}-${inningsIndex}`}>
        <div className="scorecard-title"><b>{inn.battingTeam}</b><strong>{c.runs}/{c.wickets}</strong><span>{c.overs}.{c.balls} ov</span></div>
        <div className="scorecard-table">
          <div className="table-head"><span>Batter</span><span>R</span><span>B</span><span>4s</span><span>6s</span></div>
          {Object.entries(c.batters).map(([name, p]) => <div className="table-row" key={`${keyPrefix}-${inn.battingTeam}-bat-${name}`}><span>{name}{p.out || p.retired ? <small> · {p.dismissal}</small> : ""}</span><b>{p.runs}</b><span>{p.balls}</span><span>{p.fours}</span><span>{p.sixes}</span></div>)}
          <div className="table-row extras-row"><span>Extras</span><b>{c.extras?.total || 0}</b><span>{c.extras?.wideRuns ? `wd ${c.extras.wideRuns}` : ""}{c.extras?.wideRuns && c.extras?.noBallRuns ? " · " : ""}{c.extras?.noBallRuns ? `nb ${c.extras.noBallRuns}` : ""}</span><span /><span /></div>
          <div className="table-head bowling-head"><span>Bowler</span><span>OV</span><span>R</span><span>W</span><span>ER</span></div>
          {Object.entries(c.bowlers).map(([name, p]) => <div className="table-row" key={`${keyPrefix}-${inn.battingTeam}-bowl-${name}`}><span>{name}</span><span>{Math.floor(p.balls / 6)}.{p.balls % 6}</span><b>{p.runs}</b><span>{p.wickets}</span><span>{p.balls ? (p.runs / (p.balls / 6)).toFixed(1) : "—"}</span></div>)}
        </div>
      </div>;
    })}
  </>;
  return <div className="scorecard-list">
    {innings.length > 0 && renderStage(innings, "MAIN MATCH", "main", manualAdjustments?.main || {})}
    {superOvers.map((stage, index) => renderStage(stage.innings || [], `SUPER OVER ${index + 1}`, `super-${index + 1}`, manualAdjustments?.superOvers?.[index] || stage?.manualAdjustments || {}))}
  </div>;
});
export const PlayerStats = memo(function PlayerStats({ state, teamCodes, teams = TEAMS, mode = "viewer" }) {
  const groups = useMemo(() => teamCodes.map((code) => ({ code, batting: teamStats(state, code, "batting", teams), bowling: teamStats(state, code, "bowling", teams) })), [state, teamCodes, teams]);
  return <section className={`player-stats-section ${mode === "scorer" ? "scorer-stats-section" : "viewer-stats-section"}`}>
    <div className="panel-heading" data-anchor-heading><div><ComicTitle as="h2">Every player</ComicTitle></div><span className="format-stamp">LIVE</span></div>
    <div className="player-stats-groups">
      {groups.map(({ code, batting, bowling }) => <article className="player-stats-group" key={`stats-group-${code}`}>
        <header><TeamBadge code={code} teams={teams} /><b>{teams?.[code]?.name || code}</b></header>
        <div className="player-stats-grid">
          {(teams?.[code]?.players || TEAMS[code]?.players || []).map((name) => {
            const b = batting[name], bo = bowling[name];
            const sr = b.balls ? ((b.runs / b.balls) * 100).toFixed(2) : "0.00";
            const econ = bo.legalBalls ? (bo.runsConceded / (bo.legalBalls / 6)).toFixed(2) : "0.00";
            const overs = `${Math.floor(bo.legalBalls / 6)}.${bo.legalBalls % 6}`;
            const role = b.dismissed ? (b.retired ? "RETIRED" : "OUT") : state.live.striker === name ? "STRIKER" : state.live.nonStriker === name ? "NON-STRIKER" : state.live.bowler === name ? "BOWLER" : "ACTIVE";
            return <div className="player-stat-card" key={`player-stat-${code}-${name}`}><div className="player-stat-name"><b>{name}</b><span>{role}</span></div><div className="stat-cluster"><div><small>BAT</small><strong>{b.runs}</strong><span>{b.balls} B · SR {sr}</span></div><div><small>BOWL</small><strong>{bo.wickets}</strong><span>{overs} OV · {bo.runsConceded} R · ECON {econ}</span></div></div>{mode === "scorer" && <div className="scorer-extra">{b.fours} × 4 · {b.sixes} × 6 · {bo.wides} WD · {bo.noBalls} NB</div>}</div>;
          })}
        </div>
      </article>)}
    </div>
  </section>;
});

export function Modal({ children, onClose, origin = null, className = "", ariaLabel = "Dialog", morphName = "" }) {
  const [closing, setClosing] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const closingRef = useRef(false);
  const closeTimerRef = useRef(null);
  const shellRef = useRef(null);
  const requestClose = () => {
    if (closingRef.current) return;
    closingRef.current = true;
    if (document.documentElement.dataset.reduceMotion === "1") { onClose?.(); return; }
    setClosing(true);
    closeTimerRef.current = window.setTimeout(() => onClose?.(), 110);
  };
  // Bound once: this only needs to attach the Escape listener and arm the
  // unmount cleanup. Re-running it on every render (e.g. when requestClose
  // triggers a state update) was clearing the pending close timeout before
  // it could fire, so the backdrop/blur would stay mounted after an
  // outside click or Escape until the page was refreshed.
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") requestClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      window.clearTimeout(closeTimerRef.current);
    };
  }, []);
  useEffect(() => {
    const count = Number(document.body.dataset.modalCount || 0) + 1;
    document.body.dataset.modalCount = String(count);
    document.body.dataset.modalOpen = "1";
    return () => {
      const next = Math.max(0, Number(document.body.dataset.modalCount || 1) - 1);
      document.body.dataset.modalCount = String(next);
      if (!next) delete document.body.dataset.modalOpen;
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
  const shellStyle = style;
  const modal = <div className={`modal-backdrop ${closing ? "is-closing" : ""}`} onClick={requestClose} style={style} role="presentation">
    <div ref={shellRef} className={`modal-shell ${className} ${closing ? "is-closing" : ""} ${scrolled ? "is-scrolled" : ""}`} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={ariaLabel} style={shellStyle}>{children}</div>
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

function linePath(points, width, height, padding = 14) {
  if (!points.length) return "";
  const max = Math.max(1, ...points.map((p) => p.y));
  const min = Math.min(0, ...points.map((p) => p.y));
  const xStep = points.length === 1 ? 0 : (width - padding * 2) / (points.length - 1);
  return points.map((p, i) => {
    const x = padding + i * xStep;
    const y = height - padding - ((p.y - min) / Math.max(1, max - min)) * (height - padding * 2);
    return `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(" ");
}

function MiniLine({ points, label, accent = "var(--blue)" }) {
  const path = linePath(points, 520, 220, 20);
  return <div className="analytics-chart"><div className="chart-caption"><span>{label}</span><i /></div><svg viewBox="0 0 520 220" preserveAspectRatio="none" role="img" aria-label={label}><path d="M20 180 H500" className="chart-axis" /><path d={path} className="chart-line" style={{ stroke: accent }} /><circle cx="500" cy="180" r="0" /></svg></div>;
}

function Manhattan({ overRuns }) {
  const max = Math.max(1, ...overRuns);
  return <div className="analytics-chart manhattan-chart" role="img" aria-label={`Runs by over: ${overRuns.join(", ")}`}><div className="chart-caption" aria-hidden="true"><span>MANHATTAN</span><i /></div><div className="bar-row" aria-hidden="true">{overRuns.map((v, i) => <div className="chart-bar-wrap" key={`over-bar-${i}`}><div className="chart-bar" style={{ height: `${Math.max(5, (v / max) * 100)}%` }}><b>{v}</b></div><small>{i + 1}</small></div>)}</div></div>;
}

export function DetailedStatsModal({ innings = [], onClose, origin = null, morphName = "" }) {
  const [analysisIndex, setAnalysisIndex] = useState(Math.max(0, innings.length - 1));
  const inn = innings[analysisIndex];
  const first = innings[0] ? computeInnings(innings[0].deliveries) : null;
  const target = innings.length > 1 && first ? first.runs + 1 : null;
  const analytics = inn ? inningsAnalytics(inn, target) : null;
  const c = analytics?.score;
  const rrPoints = c?.cumulative?.map((p) => ({ y: p.runs })) || [];
  const runRatePoints = c?.overRuns?.map((runs, i) => ({ y: runs / 6, label: i + 1 })) || [];
  return <Modal origin={origin} onClose={onClose} className="detailed-stats-modal" ariaLabel="Match stats" morphName={morphName}>
    <div className="modal-heading"><div><ComicTitle as="h2">Match stats</ComicTitle></div><button type="button" className="modal-close-button close-button" aria-label="Close match stats" onClick={onClose}>Close <span aria-hidden="true">×</span></button></div>
    <div className="modal-scroll-content analysis-scroll">
    {innings.length > 1 && <div className="analysis-tabs">{innings.map((x, i) => <button type="button" key={`analysis-tab-${i}`} className={analysisIndex === i ? "active" : ""} aria-pressed={analysisIndex === i} onClick={() => setAnalysisIndex(i)}>{x.battingTeam} INNINGS</button>)}</div>}
    {analytics && <>
      <div className="headline-metrics"><article><span>CRR</span><strong>{analytics.currentRR.toFixed(2)}</strong><small>runs per over</small></article><article><span>RRR</span><strong>{analytics.requiredRR == null ? "—" : analytics.requiredRR.toFixed(2)}</strong><small>{analytics.requiredRuns == null ? "batting first" : `${analytics.requiredRuns} runs to win`}</small></article><article><span>BALLS LEFT</span><strong>{analytics.ballsLeft}</strong><small>legal balls</small></article></div>
      <section className="analytics-grid-full"><MiniLine points={rrPoints} label="WORM" accent="var(--blue)" /><Manhattan overRuns={c.overRuns || []} /><MiniLine points={runRatePoints} label="RUN RATE BY OVER" accent="var(--purple)" /></section>
      <section className="future-rr-panel"><div className="section-title"><div><h3>What if they keep scoring?</h3></div></div><div className="future-rr-grid">{analytics.futureRates.map((item) => <article key={`future-rr-${item.rate}`}><strong>{item.rate.toFixed(0)}</strong><span>RPO</span><b>{item.projectedRuns}</b><small>{item.chaseFinish == null ? (target == null ? "projected total" : "falls short") : `gets there in ~${item.chaseFinish} balls`}</small></article>)}</div></section>
    </>}
    </div>
  </Modal>;
}

export function ScorecardModal({ innings = [], superOvers = [], onClose, origin = null, morphName = "", manualAdjustments = null }) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [detailsOrigin, setDetailsOrigin] = useState(null);
  return <Modal origin={origin} onClose={onClose} className="scorecard-modal" ariaLabel="Scorecard" morphName={morphName}>
    <div className="modal-heading"><div><ComicTitle as="h2">Scorecard</ComicTitle></div><button type="button" className="modal-close-button close-button" aria-label="Close scorecard" onClick={onClose}>Close <span aria-hidden="true">×</span></button></div>
    <Scorecard innings={innings} superOvers={superOvers} manualAdjustments={manualAdjustments} />
    <button type="button" className="comic-button stats-family modal-details-button" onClick={(e) => morphOpen(e, "detailed-stats-morph", () => { setDetailsOrigin({ x: e.clientX, y: e.clientY }); setDetailsOpen(true); })}>Match stats <span aria-hidden="true">↗</span></button>
    {detailsOpen && <DetailedStatsModal innings={innings} origin={detailsOrigin} onClose={() => setDetailsOpen(false)} morphName="detailed-stats-morph" />}
  </Modal>;
}

export function HandDrawnBat({ className = "" }) {
  return <svg className={`hand-bat ${className}`} viewBox="0 0 260 620" role="img" aria-label="Cricket bat"><path className="sketch-shadow" d="M111 10 C104 24 101 43 105 68 L114 126 C94 151 76 192 69 251 C60 330 66 434 85 541 C89 566 102 586 129 592 C158 598 181 580 186 553 C206 442 210 325 194 252 C187 207 166 160 145 129 L153 67 C156 41 149 20 139 10 Z"/><path className="sketch-bat" d="M111 9 C104 27 101 47 106 72 L114 126 C94 151 77 192 69 251 C60 330 66 434 85 541 C89 566 102 586 129 592 C158 598 181 580 186 553 C206 442 210 325 194 252 C187 207 166 160 145 129 L153 67 C156 41 149 25 139 9 Z"/><path className="bat-edge" d="M115 127 C94 166 79 210 75 266 C69 360 76 470 91 535 C95 552 106 568 126 573"/><path className="bat-grain" d="M105 202 C132 218 151 225 181 216 M91 273 C123 289 154 292 191 278 M88 352 C122 366 157 368 194 352 M89 430 C122 444 157 444 190 429"/><path className="bat-grip" d="M111 13 C107 28 106 45 109 63 L116 118 L144 119 L150 63 C153 42 149 25 139 12 Z"/><path className="grip-line" d="M109 31 L148 39 M108 47 L147 55 M110 63 L145 70 M112 80 L143 87 M114 97 L141 103"/><path className="bat-crease" d="M130 140 L129 550"/></svg>;
}

export function HandDrawnBall({ className = "" }) {
  return <svg className={`hand-ball ${className}`} viewBox="0 0 180 180" role="img" aria-label="Cricket ball"><circle className="ball-shadow" cx="94" cy="98" r="69"/><path className="ball-body" d="M89 26 C126 26 154 50 160 84 C167 120 143 151 108 158 C70 165 34 145 25 112 C16 77 36 42 64 31 C72 28 81 26 89 26 Z"/><path className="ball-seam" d="M43 47 C63 64 71 87 68 109 C65 132 75 148 96 158"/><path className="ball-seam" d="M122 34 C104 55 99 78 105 101 C112 128 124 143 142 149"/><path className="ball-stitch" d="M49 53 L55 48 M57 61 L63 57 M63 70 L69 67 M68 80 L74 78 M69 91 L75 91 M68 103 L74 104 M67 114 L73 117 M70 126 L76 130 M77 137 L82 142 M86 145 L90 151"/></svg>;
}
