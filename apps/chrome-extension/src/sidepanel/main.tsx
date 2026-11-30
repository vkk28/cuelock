import { createRoot } from "react-dom/client";
import "@cuelock/ui/styles.css";
import "./panel.css";
import { bootstrapSidePanel } from "./firebaseInit";
import { SidePanel } from "./SidePanel";

const root = document.getElementById("root");
if (root) {
  const view = createRoot(root);
  view.render(<p className="boot-message">Opening CueLock…</p>);
  void bootstrapSidePanel().then((session) => view.render(<SidePanel session={session}/>), () =>
    view.render(<p className="boot-message" role="alert">Could not open CueLock. Close the panel and try again.</p>));
}
