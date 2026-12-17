import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";

// Phones load only the player app; the dashboard (QR code, upload) is a separate chunk.
const PlayerApp = lazy(() => import("./player/PlayerApp.jsx"));
const HostApp = lazy(() => import("./host/HostApp.jsx"));

const path = window.location.pathname.replace(/\/+$/, "");
const isHost = path === "/host" || path.startsWith("/host/");
const App = isHost ? HostApp : PlayerApp;

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Suspense fallback={null}>
      <App />
    </Suspense>
  </StrictMode>,
);
