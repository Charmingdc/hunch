import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { LandingPage } from "./components/LandingPage";
import { HunchProvider } from "./state/HunchContext";
import "./styles.css";

const path = window.location.pathname;
const isAppRoute = path === "/app" || path.startsWith("/app/");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {isAppRoute ? (
      <HunchProvider>
        <App />
      </HunchProvider>
    ) : (
      <LandingPage />
    )}
  </StrictMode>
);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* service worker registration is optional */
    });
  });
}
