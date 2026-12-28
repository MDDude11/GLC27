import { Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { isInternalMatchId, isAdminSessionActive } from "./admin.js";
import { SiteFrame, ComicTitle } from "./components.jsx";
import { sitePath } from "./data.js";

const HomePage = lazy(() => import("./home.jsx"));
const ViewerPage = lazy(() => import("./viewer.jsx"));
const ScorerPage = lazy(() => import("./scorer.jsx"));
const SettingsPage = lazy(() => import("./settings.jsx"));
const AboutPage = lazy(() => import("./about.jsx"));
const AppPage = lazy(() => import("./app.jsx"));
const GLC27Page = lazy(() => import("./glc27.jsx"));
const QuestionnairePage = lazy(() => import("./questionnaire.jsx"));

const root = createRoot(document.getElementById("root"));
const path = window.location.pathname.replace(/\/+$/, "") || "/";
const base = (import.meta.env?.BASE_URL || "/").replace(/\/$/, "");
const relativePath = base && path === base ? "/" : (base && path.startsWith(`${base}/`) ? path.slice(base.length) : path);
const params = new URLSearchParams(window.location.search);
const matchId = params.get("match") || "D1";

function NotFound() {
  return <SiteFrame><main className="section-wrap page-section"><section className="future-note comic-panel paper-panel"><span className="panel-kicker">404</span><ComicTitle as="h2">No such page.</ComicTitle><p>That page is not on the books.</p><a className="comic-button primary" href={sitePath("/")}>Back home</a></section></main></SiteFrame>;
}
function OrganisersOnly() {
  return <SiteFrame><main className="section-wrap page-section"><section className="future-note comic-panel paper-panel"><span className="panel-kicker">ORGANISERS ONLY</span><ComicTitle as="h2">This match is private.</ComicTitle><p>Sign in as an organiser to open it.</p><a className="comic-button primary" href={sitePath("/glc27")}>Organiser sign-in</a></section></main></SiteFrame>;
}

let element;
switch (relativePath) {
  case "/":
  case "/index":
    element = <HomePage />; break;
  case "/programme":
  case "/matches":
  case "/glc27":
    element = <GLC27Page />; break;
  case "/questionnaire":
    element = <QuestionnairePage />; break;
  case "/match":
    element = isInternalMatchId(matchId) && !isAdminSessionActive() ? <OrganisersOnly /> : <ViewerPage matchId={matchId} />; break;
  case "/scorer":
    element = isInternalMatchId(matchId) && !isAdminSessionActive() ? <OrganisersOnly /> : <ScorerPage matchId={matchId} superOverIndex={Number(params.get("super")) || 0} />; break;
  case "/settings":
    element = <SettingsPage />; break;
  case "/about":
    element = <AboutPage />; break;
  case "/app":
    element = <AppPage />; break;
  default:
    element = <NotFound />;
}
root.render(<Suspense fallback={<div className="route-shell" aria-busy="true" />}>{element}</Suspense>);
