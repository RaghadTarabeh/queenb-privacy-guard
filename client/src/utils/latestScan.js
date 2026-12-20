// Only the newest scan may update the screen.
// Choosing another photo cancels the older request, and a late reply from it is ignored,
// so one photo's findings and blur areas are never shown on another photo.
export function latestScan() {
  let current = 0;
  let controller;
  return function start() {
    controller?.abort();
    controller = new AbortController();
    const id = ++current;
    return { signal: controller.signal, isCurrent: () => id === current };
  };
}
