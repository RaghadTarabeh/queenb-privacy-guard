// Runs in the page's own world, before WhatsApp's scripts.
// WhatsApp may open a file input that was never added to the page. Its events do not reach
// content.js, so such an input is attached (hidden) just before it opens. Nothing else is read.
(() => {
  const ADOPTED = "data-privacy-guard-input";
  const nativeClick = HTMLInputElement.prototype.click;

  HTMLInputElement.prototype.click = function click() {
    if (this.type === "file" && !this.isConnected) {
      document.querySelectorAll(`[${ADOPTED}]`).forEach((input) => input.remove());
      this.setAttribute(ADOPTED, "");
      this.hidden = true;
      document.documentElement.append(this);
    }
    return nativeClick.call(this);
  };
})();
