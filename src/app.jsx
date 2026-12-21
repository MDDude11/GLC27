import { useEffect, useState } from "react";
import { ComicTitle, SiteFrame } from "./components.jsx";
import { isAndroid, isIOS, isStandalonePWA, loadSettings, saveSettings, applySettingsToDocument, sitePath } from "./data.js";

function Toggle({ label, checked, onChange, disabled = false, subtext = "" }) {
  return <div className={`app-setting ${disabled ? "is-disabled" : ""}`}>
    <button type="button" role="switch" aria-checked={checked} aria-disabled={disabled} disabled={disabled} className={`settings-switch ${checked ? "is-on" : ""}`} onClick={() => onChange(!checked)}>
      <span className="settings-switch-track"><span className="settings-switch-thumb" /></span><span className="settings-switch-label">{label}</span>
    </button>
    {subtext && <small className="app-setting-subtext">{subtext}</small>}
  </div>;
}

export default function AppPage() {
  const standalone = isStandalonePWA();
  const ios = isIOS();
  const android = isAndroid();
  const [settings, setSettings] = useState(() => loadSettings());
  const supportedNotification = standalone && !ios && typeof window !== "undefined" && "Notification" in window;

  const update = (key, value) => {
    const next = { ...loadSettings(), [key]: value };
    setSettings(next);
    saveSettings(next);
    applySettingsToDocument(next);
    if (key === "fullScreen") {
      if (value && document.documentElement.requestFullscreen) void document.documentElement.requestFullscreen().catch(() => {});
      if (!value && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    }
  };
  useEffect(() => {
    const onFs = () => { if (!document.fullscreenElement && loadSettings().fullScreen) update("fullScreen", false); };
    document.addEventListener("fullscreenchange", onFs);
    const sync = () => setSettings(loadSettings());
    window.addEventListener("storage", sync);
    return () => { document.removeEventListener("fullscreenchange", onFs); window.removeEventListener("storage", sync); };
  }, []);
  const [notice, setNotice] = useState("");

  const toggleNotifications = async (value) => {
    if (!value) {
      update("notifications", false);
      update("pinLiveScores", false);
      try {
        const registration = await navigator.serviceWorker?.ready;
        registration?.active?.postMessage({ type: "LIVE_SCORE_CLEAR_ALL" });
      } catch {}
      return;
    }
    if (!supportedNotification) return;
    const permission = await Notification.requestPermission();
    const granted = permission === "granted";
    update("notifications", granted);
    if (!granted) { update("pinLiveScores", false); setNotice("Notifications are blocked for this app. Allow them in your phone settings, then try again."); }
  };


  return <SiteFrame active="app">
    <main className="section-wrap page-section utility-page app-page">
      <div className="page-heading"><div><ComicTitle>App <i>settings.</i></ComicTitle><p className="app-version-line">Your device, your call. <b>v23.9.10</b></p>{notice && <p role="status">{notice}</p>}</div></div>
      {!standalone && <section className="app-install-note comic-panel paper-panel"><ComicTitle as="h2">Install it first.</ComicTitle><p>Fullscreen, notifications and pinned live scores need the installed app.{ios ? " On iPhone: Share → Add to Home Screen." : ""}</p><a className="comic-button primary" href={sitePath("/")}>Back home <span aria-hidden="true">↗</span></a></section>}
      <section className="app-settings-grid">
        <article className="comic-panel paper-panel settings-card"><ComicTitle as="h2">Status bar + scrollbar</ComicTitle><p>GLC colours up top, custom scrollbar.</p><Toggle label="Plain status bar & scrollbar" checked={settings.disableThemedChrome} onChange={(v) => update("disableThemedChrome", v)} disabled={ios} subtext={ios ? "Not on iOS." : "Both switch off together."} /></article>
        <article className="comic-panel paper-panel settings-card"><ComicTitle as="h2">Make it faster</ComicTitle><p>Kills the fancy effects. Snappier, plainer.</p><Toggle label="Make it faster" checked={settings.makeAppFaster} onChange={(v) => update("makeAppFaster", v)} subtext="For older phones that chug." /></article>
        <article className="comic-panel paper-panel settings-card"><ComicTitle as="h2">Fullscreen</ComicTitle><p>Use the whole screen.</p><Toggle label="Fullscreen" checked={settings.fullScreen} onChange={(v) => update("fullScreen", v)} disabled={ios} subtext={ios ? "Not on iOS." : "Depends on your browser."} /></article>
        <article className="comic-panel paper-panel settings-card"><ComicTitle as="h2">Notifications</ComicTitle><p>Match alerts, even off this page.</p><Toggle label="Notifications" checked={settings.notifications} onChange={toggleNotifications} disabled={!supportedNotification} subtext={ios ? "Android only for now." : !standalone ? "Install the app first." : "Your device controls permission."} /></article>
        <article className="comic-panel paper-panel settings-card"><ComicTitle as="h2">Keep screen awake</ComicTitle><p>No dimming mid-match.</p><Toggle label="Keep screen awake" checked={settings.keepAwake} onChange={(v) => update("keepAwake", v)} disabled={ios} subtext={ios ? "Not on iOS." : "Where wake lock is supported."} /></article>
        <article className="comic-panel paper-panel settings-card"><ComicTitle as="h2">Calmer background</ComicTitle><p>Same look, less going on behind it.</p><Toggle label="Reduce background effects" checked={settings.reduceBackground} onChange={(v) => update("reduceBackground", v)} /></article>
        <article className="comic-panel paper-panel settings-card"><ComicTitle as="h2">Last match</ComicTitle><p>Reopen straight into the last match you watched.</p><Toggle label="Auto-open last match" checked={settings.autoOpenLastMatch} onChange={(v) => update("autoOpenLastMatch", v)} /></article>
        <article className="comic-panel paper-panel settings-card"><ComicTitle as="h2">Scorer exit check</ComicTitle><p>Warn me before leaving a live scorer page.</p><Toggle label="Confirm before leaving scorer" checked={settings.confirmLeaveScorer} onChange={(v) => update("confirmLeaveScorer", v)} /></article>
        <article className="comic-panel paper-panel settings-card"><ComicTitle as="h2">Pin live scores</ComicTitle><p>Adds the pin button to match pages.</p><Toggle label="Pin live scores" checked={settings.pinLiveScores} onChange={(v) => update("pinLiveScores", v)} disabled={!standalone || !android || !settings.notifications} subtext={ios ? "Android only." : !standalone ? "Android only · install the app first." : !settings.notifications ? "Android only · turn notifications on first." : "Android only."} /></article>
      </section>
    </main>
  </SiteFrame>;
}
