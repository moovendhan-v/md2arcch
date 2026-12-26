import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { useUi } from "@/stores/ui";
import { Panel } from "./panel";
import type { FromPanel } from "./protocol";
import { isDark } from "./theme";

declare function acquireVsCodeApi(): { postMessage(message: unknown): void };
const vscode = acquireVsCodeApi();
const tell = (message: FromPanel) => vscode.postMessage(message);

/** In the colours of the editor, also when they are changed. */
function App() {
  const [dark, setDark] = useState(isDark);
  useEffect(() => {
    const watch = new MutationObserver(() => setDark(isDark()));
    watch.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    return () => watch.disconnect();
  }, []);
  useEffect(() => { document.documentElement.classList.toggle("dark", dark); }, [dark]);
  return <Panel dark={dark} tell={tell} />;
}

// Missing where a browser keeps nothing; then the voice is chosen each time.
void (useUi.persist as typeof useUi.persist | undefined)?.rehydrate();
createRoot(document.getElementById("root")!).render(<App />);
