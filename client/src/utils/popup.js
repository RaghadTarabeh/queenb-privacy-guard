// The same build runs as a website and as a Chrome extension popup.
// Only the popup needs a fixed width, so it is marked with a class.
export function markExtensionPopup(root = document.documentElement, protocol = window.location.protocol) {
  const isPopup = protocol === "chrome-extension:";
  root.classList.toggle("popup", isPopup);
  return isPopup;
}
