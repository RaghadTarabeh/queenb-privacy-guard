import React from "react";
import ReactDOM from "react-dom/client";
import WhatsAppPanel from "./WhatsAppPanel.jsx";
import { LanguageProvider } from "../../context/LanguageContext.jsx";
import { waitForPhoto } from "./photoRequest.js";
import "../../App.css";
import "../../theme.css"; // must stay after App.css
import "./WhatsAppPanel.css";

// Listens before rendering, so the photo can't arrive too early.
waitForPhoto(({ file, port }) => {
  port.postMessage({ action: "ready" });

  ReactDOM.createRoot(document.getElementById("root")).render(
    <React.StrictMode>
      <LanguageProvider>
        <WhatsAppPanel file={file} onChoose={(choice) => port.postMessage(choice)} />
      </LanguageProvider>
    </React.StrictMode>
  );
});
