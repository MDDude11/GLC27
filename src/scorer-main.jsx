import { createRoot } from "react-dom/client";
import "./styles.css";
import ScorerPage from "./scorer.jsx";
import GLC27Page from "./glc27.jsx";
import { isInternalMatchId, isAdminSessionActive } from "./admin.js";
const params = new URLSearchParams(window.location.search);
const matchId = params.get("match") || "D1";
const page = isInternalMatchId(matchId) && !isAdminSessionActive()
  ? <GLC27Page />
  : <ScorerPage matchId={matchId} superOverIndex={Number(params.get("super")) || 0} />;
createRoot(document.getElementById("root")).render(page);
