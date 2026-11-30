import { createRoot } from "react-dom/client";
import "@cuelock/ui/styles.css";
import "./studio.css";
import { Studio } from "./Studio";

const root = document.getElementById("root");
if (root) createRoot(root).render(<Studio/>);
