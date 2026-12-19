import { createRoot } from "react-dom/client";
import "./styles.css";
import GLC27Page from "./glc27.jsx";

// Retired public match archive route. Older bookmarks now land on the locked GLC27 hub.
createRoot(document.getElementById("root")).render(<GLC27Page />);
