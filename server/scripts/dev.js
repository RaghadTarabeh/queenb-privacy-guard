import { watch } from "node:fs";
import { fork } from "node:child_process";

// Watch source only. Loading native libraries or OCR data must never restart a scan.
let child;
let debounce;
function start() {
  child = fork("src/index.js");
  child.once("exit", (code, signal) => {
    child = undefined;
    if (watcherClosed) return;
    if (restart) {
      restart = false;
      start();
    } else {
      console.error("Server exited", signal ?? code, "- waiting for a source edit");
    }
  });
}

let restart = false;
let watcherClosed = false;
const watcher = watch("src", { recursive: true }, (_, file) => {
  if (!file?.endsWith(".js") || file.split(/[\\/]/).includes("node_modules")) return;
  clearTimeout(debounce);
  debounce = setTimeout(() => {
    if (!child) return start();
    restart = true;
    child.kill();
  }, 250);
});
function stop() {
  watcherClosed = true;
  clearTimeout(debounce);
  watcher.close();
  child?.kill();
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
start();
