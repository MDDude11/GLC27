import { useEffect, useState } from "react";
import { ComicTitle, SiteFrame } from "./components.jsx";
import { THEME_KEY, getThemeMode, applyThemeMode, loadSettings, saveSettings, applySettingsToDocument } from "./data.js";
import AdminPanel from "./admin-panel.jsx";

function Toggle({ label, checked, onChange }) {
  return <button type="button" role="switch" aria-checked={checked} className={`settings-switch ${checked ? "is-on" : ""}`} onClick={() => onChange(!checked)}>
    <span className="settings-switch-track"><span className="settings-switch-thumb" /></span>
    <span className="settings-switch-label">{label}</span>
  </button>;
}

export default function SettingsPage() {
  const [themeMode, setThemeMode] = useState(() => getThemeMode());
  const [settings, setSettings] = useState(() => loadSettings());
  const [adminAccessOpen, setAdminAccessOpen] = useState(false);
  const chooseThemeMode = (mode) => {
    setThemeMode(mode);
    try { localStorage.setItem(THEME_KEY, mode); } catch {}
    applyThemeMode(mode);
  };

  const updateSetting = (key, value) => {
    setSettings((current) => {
      const next = { ...current, [key]: value };
      saveSettings(next);
      applySettingsToDocument(next);
      return next;
    });
  };

  const supportsVibration = typeof navigator !== "undefined" && "vibrate" in navigator;

  useEffect(() => { applySettingsToDocument(settings); }, []);

  // Keep the picker in sync when the theme changes elsewhere: topbar
  // quick toggle (same tab, custom event), another tab (storage), or
  // the device theme while in System mode (media query).
  useEffect(() => {
    const sync = () => setThemeMode(getThemeMode());
    const onStorage = (event) => { if (event.key === THEME_KEY) sync(); };
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const onSystemChange = () => { if (getThemeMode() === "system") { applyThemeMode("system"); sync(); } };
    sync();
    window.addEventListener("glt-theme-changed", sync);
    window.addEventListener("storage", onStorage);
    media.addEventListener?.("change", onSystemChange);
    return () => {
      window.removeEventListener("glt-theme-changed", sync);
      window.removeEventListener("storage", onStorage);
      media.removeEventListener?.("change", onSystemChange);
    };
  }, []);

  return <SiteFrame active="settings">
    <main className="section-wrap page-section utility-page">
      <div className="page-heading"><div><p className="eyebrow">GLC27 / SETTINGS</p><ComicTitle>Set your <i>look.</i></ComicTitle></div></div>
      <section className="settings-grid">
        <article className="comic-panel paper-panel settings-card">
          <span className="panel-kicker">APPEARANCE</span>
          <ComicTitle as="h2" className="settings-card-title">Theme</ComicTitle>
          <p>Choose the light or dark presentation for the website, or follow your device automatically.</p>
          <div className="theme-mode-options" role="group" aria-label="Theme mode">
            {[["dark", "☾ Dark"], ["light", "☀ Light"], ["system", "◐ System"]].map(([mode, label]) => (
              <button key={mode} type="button" className={`theme-mode-option ${themeMode === mode ? "selected" : ""}`} aria-pressed={themeMode === mode} onClick={() => chooseThemeMode(mode)}>{label}</button>
            ))}
          </div>
          <small className="settings-footnote">Saved on this device and applied across the whole site. The ☀/☾ button in the top bar flips dark/light anytime.</small>

          <div className="theme-color-picker">
            <div className="theme-color-heading">
              <span>Comic colour</span>
              <b>{({ yellow: "Lemon", peach: "Peach", mint: "Mint", sky: "Sky", lavender: "Lavender", rose: "Rose", cobalt: "Cobalt", scarlet: "Scarlet", teal: "Teal" }[settings.themeColor]) || "Lemon"}</b>
            </div>
            <div className="theme-color-options" role="group" aria-label="Choose comic colour">
              {[
                ["yellow", "Lemon", "#efff3f"],
                ["peach", "Peach", "#ffc6a5"],
                ["mint", "Mint", "#b8e8c8"],
                ["sky", "Sky", "#b8dcff"],
                ["lavender", "Lavender", "#d7c2ff"],
                ["rose", "Rose", "#ffbfd0"],
                ["cobalt", "Cobalt", "#4f7cff"],
                ["scarlet", "Scarlet", "#ff4d5f"],
                ["teal", "Teal", "#00c2a8"]
              ].map(([key, name, color]) => (
                <button
                  key={key}
                  type="button"
                  className={`theme-swatch ${settings.themeColor === key ? "selected" : ""}`}
                  style={{ "--swatch": color }}
                  aria-label={`Use ${name} theme colour`}
                  aria-pressed={settings.themeColor === key}
                  onClick={() => updateSetting("themeColor", key)}
                ><span />{name}</button>
              ))}
            </div>
          </div>
        </article>

        <article className="comic-panel paper-panel settings-card">
          <span className="panel-kicker">TEXT SIZE</span>
          <ComicTitle as="h2" className="settings-card-title">Text size</ComicTitle>
          <p>Scale site text smoothly for easier reading. There are no preset size steps.</p>
          <label className="text-size-control">
            <span className="text-size-range-label"><b>Smaller</b><b>{Math.round((Number(settings.textSize) || 1) * 100)}%</b><b>Larger</b></span>
            <input className="theme-range" type="range" min="0.8" max="1.3" step="any" value={Number(settings.textSize) || 1} onChange={(e) => updateSetting("textSize", Number(e.target.value))} aria-label="Text size" />
          </label>
          <small className="settings-footnote">Adjusts continuously across the site.</small>
        </article>

        <article className="comic-panel paper-panel settings-card">
          <span className="panel-kicker">LAYOUT</span>
          <ComicTitle as="h2" className="settings-card-title">Compact mode</ComicTitle>
          <p>Tighten panel padding and spacing to fit more on screen at once.</p>
          <Toggle label={settings.compactMode ? "Compact mode on" : "Compact mode off"} checked={settings.compactMode} onChange={(v) => updateSetting("compactMode", v)} />
          <small className="settings-footnote">Handy on smaller laptop screens.</small>
        </article>

        <article className="comic-panel paper-panel settings-card">
          <span className="panel-kicker">MOTION</span>
          <ComicTitle as="h2" className="settings-card-title">Reduce motion</ComicTitle>
          <p>Turn off the pow-burst effects, morph animations, and page transitions.</p>
          <Toggle label={settings.reduceMotion ? "Reduce motion on" : "Reduce motion off"} checked={settings.reduceMotion} onChange={(v) => updateSetting("reduceMotion", v)} />
          <small className="settings-footnote">Also honours your device's reduced-motion setting automatically.</small>
        </article>

        <article className="comic-panel paper-panel settings-card">
          <span className="panel-kicker">FEEDBACK</span>
          <ComicTitle as="h2" className="settings-card-title">Sound effects</ComicTitle>
          <p>Play a short comic-style click cue when you use the interface.</p>
          <Toggle label={settings.soundEffects ? "Sound effects on" : "Sound effects off"} checked={settings.soundEffects} onChange={(v) => updateSetting("soundEffects", v)} />
          <small className="settings-footnote">Muted automatically if your device is on silent.</small>
        </article>

        <article className="comic-panel paper-panel settings-card">
          <span className="panel-kicker">MOBILE ONLY</span>
          <ComicTitle as="h2" className="settings-card-title">Click vibration</ComicTitle>
          <p>Add a tiny haptic buzz when tapping buttons and scoring controls.</p>
          <Toggle label={settings.clickVibration ? "Vibration on" : "Vibration off"} checked={settings.clickVibration} onChange={(v) => updateSetting("clickVibration", v)} />
          <small className="settings-footnote">{supportsVibration ? "Supported on this device." : "Your current device or browser doesn't support vibration."}</small>
        </article>
      </section>
      <section className="settings-admin-section">
        <details className="settings-admin-access" open={adminAccessOpen} onToggle={(event) => setAdminAccessOpen(event.currentTarget.open)}>
          <summary>Administrator access</summary>
          {adminAccessOpen ? <AdminPanel /> : null}
        </details>
      </section>
    </main>
  </SiteFrame>;
}
