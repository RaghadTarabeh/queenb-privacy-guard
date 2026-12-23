import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  base: "./", // relative paths so the build also works as a Chrome extension
  server: { port: 5173 },
  // whatsapp.html is the panel that the extension opens inside WhatsApp Web
  build: { rollupOptions: { input: ["index.html", "whatsapp.html"] } },
});
