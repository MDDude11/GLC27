import { createRoot } from "react-dom/client";
import "./styles.css";
import ViewerPage from "./viewer.jsx";
import GLC27Page from "./glc27.jsx";
import { isInternalMatchId, isAdminSessionActive } from "./admin.js";
const params = new URLSearchParams(window.location.search);
const matchId = params.get("match") || "D1";
const page = isInternalMatchId(matchId) && !isAdminSessionActive() ? <GLC27Page /> : <ViewerPage matchId={matchId} />;
createRoot(document.getElementById("root")).render(page);
