import React from "react";
import ReactDOM from "react-dom/client";
import WhatsAppPanel from "./WhatsAppPanel.jsx";
import { LanguageProvider } from "../../context/LanguageContext.jsx";
import { readPhotoRequest } from "./photoRequest.js";
import "../../App.css";
import "../../theme.css"; // must stay after App.css
import "./WhatsAppPanel.css";

// Listens before rendering, so the photo can't arrive too early.
window.addEventListener("message", function onMessage(event) {
  const request = readPhotoRequest(event);
  if (!request) return;
  window.removeEventListener("message", onMessage);
  request.port.postMessage({ action: "ready" });

  ReactDOM.createRoot(document.getElementById("root")).render(
    <React.StrictMode>
      <LanguageProvider>
        <WhatsAppPanel file={request.file} onChoose={(choice) => request.port.postMessage(choice)} />
      </LanguageProvider>
    </React.StrictMode>
  );
});
