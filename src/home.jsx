import { sitePath, isAndroid, isIOS, isStandalonePWA, loadSettings } from "./data.js";
import { useEffect, useState } from "react";
import { SiteFrame } from "./components.jsx";

const LANDING_LINES = [
  { text: "BIGGER", duration: 4000 },
  { text: "BETTER", duration: 4000 },
  { text: "GRANDER", duration: 4000 },
  { text: "MORE EXCITING", duration: 4000 },
  { text: "STEAMING FURY", duration: 10000, hot: true }
];

const INTRO_KEY = "glc27-intro-played";
const INTRO_STRIPES = ["#efff3f", "#438cc5", "#ff211b", "#24945b", "#d7c2ff", "#ffc6a5", "#ffd16a"];

function shouldPlayIntro() {
  try {
    if (window.sessionStorage.getItem(INTRO_KEY)) return false;
    const s = loadSettings();
    if (s.reduceMotion || s.makeAppFaster) return false;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
    window.sessionStorage.setItem(INTRO_KEY, "1");
    return true;
  } catch { return false; }
}

function TrophyCup() {
  return <svg className="glc-intro-cup-svg" viewBox="0 0 220 240" role="img" aria-label="GLC trophy cup">
    <defs>
      <linearGradient id="glc-cup-gold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#ffe98a" /><stop offset=".45" stopColor="#ffd16a" />
        <stop offset=".75" stopColor="#d69a24" /><stop offset="1" stopColor="#a96f0d" />
      </linearGradient>
      <clipPath id="glc-cup-clip"><path d="M55 28 h110 c0 52 -20 88 -55 88 c-35 0 -55 -36 -55 -88 z" /></clipPath>
    </defs>
    <path d="M58 42 C22 42 14 78 34 98 C46 110 62 112 72 104 L66 82 C54 88 42 82 42 66 C42 54 48 48 58 48 z" fill="url(#glc-cup-gold)" stroke="#0a0907" strokeWidth="6" strokeLinejoin="round" />
    <path d="M162 42 C198 42 206 78 186 98 C174 110 158 112 148 104 L154 82 C166 88 178 82 178 66 C178 54 172 48 162 48 z" fill="url(#glc-cup-gold)" stroke="#0a0907" strokeWidth="6" strokeLinejoin="round" />
    <path d="M55 28 h110 c0 52 -20 88 -55 88 c-35 0 -55 -36 -55 -88 z" fill="url(#glc-cup-gold)" stroke="#0a0907" strokeWidth="6" strokeLinejoin="round" />
    <g clipPath="url(#glc-cup-clip)"><rect className="glc-intro-shine" x="-70" y="10" width="42" height="130" fill="#ffffff" opacity=".55" transform="skewX(-18)" /></g>
    <ellipse cx="110" cy="28" rx="55" ry="9" fill="#ffe98a" stroke="#0a0907" strokeWidth="6" />
    <text x="110" y="86" textAnchor="middle" fontFamily="Bangers, sans-serif" fontSize="44" letterSpacing="2" fill="#17140f">GLC</text>
    <path d="M98 116 h24 l5 34 h-34 z" fill="url(#glc-cup-gold)" stroke="#0a0907" strokeWidth="6" strokeLinejoin="round" />
    <rect x="72" y="150" width="76" height="18" rx="3" fill="url(#glc-cup-gold)" stroke="#0a0907" strokeWidth="6" />
    <rect x="60" y="168" width="100" height="26" rx="3" fill="#17140f" stroke="#0a0907" strokeWidth="6" />
    <text x="110" y="188" textAnchor="middle" fontFamily="Bangers, sans-serif" fontSize="19" letterSpacing="3" fill="#efff3f">2027</text>
    <path d="M178 18 l4 11 11 4 -11 4 -4 11 -4 -11 -11 -4 11 -4 z" fill="#fff8ec" stroke="#0a0907" strokeWidth="3" strokeLinejoin="round" />
    <path d="M34 130 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3 z" fill="#fff8ec" stroke="#0a0907" strokeWidth="3" strokeLinejoin="round" />
  </svg>;
}

function GlcIntro({ onDone }) {
  useEffect(() => {
    const timer = window.setTimeout(onDone, 2300);
    const skip = () => onDone();
    window.addEventListener("pointerdown", skip);
    window.addEventListener("keydown", skip);
    return () => { window.clearTimeout(timer); window.removeEventListener("pointerdown", skip); window.removeEventListener("keydown", skip); };
  }, [onDone]);
  return <div className="glc-intro" aria-hidden="true">
    <div className="glc-intro-cup"><TrophyCup /></div>
    <div className="glc-intro-stripes">{INTRO_STRIPES.map((c, i) => <span key={c} style={{ background: c, animationDelay: `${0.95 + i * 0.045}s, ${1.5 + i * 0.045}s` }} />)}</div>
  </div>;
}

export default function HomePage() {
  const [intro, setIntro] = useState(shouldPlayIntro);
  const [lineIndex, setLineIndex] = useState(0);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installed, setInstalled] = useState(() => isStandalonePWA());
  const [justInstalled, setJustInstalled] = useState(false);
  const [installHint, setInstallHint] = useState("");
  const line = LANDING_LINES[lineIndex];

  useEffect(() => {
    const s = loadSettings();
    if (s.reduceMotion || s.makeAppFaster || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    const timer = window.setTimeout(() => {
      setLineIndex((current) => (current + 1) % LANDING_LINES.length);
    }, line.duration);
    return () => window.clearTimeout(timer);
  }, [lineIndex, line.duration]);

  useEffect(() => {
    if (!isAndroid() || isStandalonePWA()) return undefined;
    const onPrompt = (event) => { event.preventDefault(); setInstallPrompt(event); };
    const onInstalled = () => { setInstalled(true); setJustInstalled(true); setInstallPrompt(null); setInstallHint(""); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);

  const install = async () => {
    if (installPrompt) {
      await installPrompt.prompt();
      try { await installPrompt.userChoice; } catch {}
      setInstallPrompt(null);
      return;
    }
    setInstallHint(isIOS() ? "Share → Add to Home Screen." : "Chrome: ⋮ → Install app, or Add to Home screen.");
  };

  return <SiteFrame active="home">
    {intro && <GlcIntro onDone={() => setIntro(false)} />}
    <main className={`landing-page${intro ? " glc-intro-enter" : ""}`}>
      <section className="landing-hero section-wrap">
        <div className="landing-copy">
          <span className="landing-kicker">The Host presents</span>
          <h1 className="landing-title"><span>GALA</span><span>LUXURIA CUP</span><strong>2027</strong></h1>
          <p className={`landing-subtitle landing-carousel${line.hot ? " landing-carousel-hot" : ""}`} key={line.text}>{line.text}</p>
        </div>
        <div className="landing-actions">
          <a className="comic-button enter-website landing-enter" href={sitePath("/glc27")}>Enter GLC27 <span aria-hidden="true">↗</span></a>
          {(isAndroid() || isIOS()) && (!installed || justInstalled) && <button type="button" className="comic-button landing-install" onClick={install} disabled={justInstalled}>{justInstalled ? "Installed ✓" : <>Install app <span aria-hidden="true">↗</span></>}</button>}
          <p className="landing-install-hint" role="status" aria-hidden={!installHint}>{installHint || "\u00A0"}</p>
        </div>
      </section>
    </main>
  </SiteFrame>;
}
