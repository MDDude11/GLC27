import { createRoot } from "react-dom/client";
import "./styles.css";
import HomePage from "./home.jsx";
import ViewerPage from "./viewer.jsx";
import ScorerPage from "./scorer.jsx";
import SettingsPage from "./settings.jsx";
import AboutPage from "./about.jsx";
import AppPage from "./app.jsx";
import GLC27Page from "./glc27.jsx";
import QuestionnairePage from "./questionnaire.jsx";
import { isInternalMatchId, isAdminSessionActive } from "./admin.js";

const root = createRoot(document.getElementById("root"));
const path = window.location.pathname.replace(/\/+$/, "") || "/";
const base = (import.meta.env?.BASE_URL || "/").replace(/\/$/, "");
const relativePath = base && path === base
  ? "/"
  : (base && path.startsWith(`${base}/`) ? path.slice(base.length) : path);
const params = new URLSearchParams(window.location.search);
const matchId = params.get("match") || "D1";

let element;
switch (relativePath) {
  case "/":
  case "/index":
    element = <HomePage />;
    break;
  case "/programme":
  case "/matches":
  case "/glc27":
    element = <GLC27Page />;
    break;
  case "/questionnaire":
    element = <QuestionnairePage />;
    break;
  case "/match":
    element = isInternalMatchId(matchId) && !isAdminSessionActive() ? <GLC27Page /> : <ViewerPage matchId={matchId} />;
    break;
  case "/scorer":
    element = isInternalMatchId(matchId) && !isAdminSessionActive() ? <GLC27Page /> : <ScorerPage matchId={matchId} superOverIndex={Number(params.get("super")) || 0} />;
    break;
  case "/settings":
    element = <SettingsPage />;
    break;
  case "/about":
    element = <AboutPage />;
    break;
  case "/app":
    element = <AppPage />;
    break;
  default:
    element = <HomePage />;
}

root.render(element);
