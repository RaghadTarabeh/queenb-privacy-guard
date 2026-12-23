// Experimental WhatsApp Web integration. Runs only on https://web.whatsapp.com.
// It reacts to one thing: the user choosing a photo in a file input. It never reads the page,
// chats or contacts, never presses Send, and never talks to the server (the panel does).
(() => {
  const PANEL_TIMEOUT_MS = 10000;

  // This file has no access to the app's language setting, so it follows WhatsApp's language.
  const TEXT = {
    en: {
      dir: "ltr",
      close: "Close",
      download: "Download the protected photo",
      handedOver: "The protected photo was handed to WhatsApp. Check WhatsApp's preview before you send. If it didn't open, download the photo and attach it yourself.",
      notReplaced: "WhatsApp closed the attachment, so nothing was attached. Download the protected photo and attach it yourself.",
      several: "Privacy Guard checks one photo at a time. These files were NOT checked.",
      failed: "Privacy Guard couldn't open, so the photo was NOT checked or attached. Refresh this page and try again.",
    },
    he: {
      dir: "rtl",
      close: "סגירה",
      download: "הורדת התמונה המוגנת",
      handedOver: "התמונה המוגנת הועברה ל-WhatsApp. בדקי את התצוגה המקדימה לפני השליחה. אם היא לא נפתחה, הורידי את התמונה וצרפי אותה בעצמך.",
      notReplaced: "WhatsApp סגר את הצירוף, ולכן שום דבר לא צורף. הורידי את התמונה המוגנת וצרפי אותה בעצמך.",
      several: "Privacy Guard בודק תמונה אחת בכל פעם. הקבצים האלה לא נבדקו.",
      failed: "Privacy Guard לא נפתח, ולכן התמונה לא נבדקה ולא צורפה. רענני את הדף ונסי שוב.",
    },
    ar: {
      dir: "rtl",
      close: "إغلاق",
      download: "تنزيل الصورة المحمية",
      handedOver: "سُلّمت الصورة المحمية إلى واتساب. تحققي من المعاينة قبل الإرسال. إذا لم تُفتح، نزّلي الصورة وأرفقيها بنفسك.",
      notReplaced: "أغلق واتساب الإرفاق، فلم يُرفق أي شيء. نزّلي الصورة المحمية وأرفقيها بنفسك.",
      several: "يفحص Privacy Guard صورة واحدة في كل مرة. لم تُفحص هذه الملفات.",
      failed: "تعذّر فتح Privacy Guard، فلم تُفحص الصورة ولم تُرفق. حدّثي الصفحة وحاولي مجددًا.",
    },
  };

  // The input whose next change event is ours and must reach WhatsApp.
  let handingOver = null;
  let closeNotice = null;

  function text() {
    return TEXT[document.documentElement.lang?.slice(0, 2)] ?? TEXT.en;
  }

  function onChange(event) {
    const input = event.composedPath()[0];
    if (input === handingOver || input?.type !== "file" || !input.files?.length) return;

    const files = [...input.files];
    // Documents, audio and videos are not photos: leave them to WhatsApp.
    if (!files.some((file) => file.type.startsWith("image/"))) return;
    if (files.length > 1) {
      showNotice(text().several);
      return;
    }

    // WhatsApp must not see the photo before the user decides.
    event.stopImmediatePropagation();
    input.value = "";
    closeNotice?.();
    review(files[0]).then(
      (choice) => {
        if (choice.action === "original") handOver(input, files[0], false);
        if (choice.action === "protected") handOver(input, choice.file, true);
      },
      () => showNotice(text().failed),
    );
  }

  // Gives WhatsApp exactly one file, as if it had been chosen in the same input.
  function handOver(input, file, isProtected) {
    if (!input.isConnected) {
      showNotice(text().notReplaced, isProtected ? file : null);
      return;
    }
    const transfer = new DataTransfer();
    transfer.items.add(file);
    handingOver = input;
    try {
      input.files = transfer.files;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    } finally {
      handingOver = null;
    }
    // We can't know whether WhatsApp accepted the photo, so the user is asked to look.
    if (isProtected) showNotice(text().handedOver, file);
  }

  // Opens the panel over the page and resolves with the user's choice.
  function review(file) {
    return new Promise((resolve, reject) => {
      // Throws when the extension was reloaded while this page stayed open.
      const url = chrome.runtime.getURL("whatsapp.html");
      const host = document.createElement("div");
      const dialog = document.createElement("dialog");
      const frame = document.createElement("iframe");
      const channel = new MessageChannel();

      const finish = (settle, value) => {
        clearTimeout(timer);
        channel.port1.close();
        host.remove();
        settle(value);
      };
      const timer = setTimeout(() => finish(reject, new Error("Panel did not open")), PANEL_TIMEOUT_MS);

      channel.port1.onmessage = ({ data }) => {
        if (data?.action === "ready") clearTimeout(timer);
        else if (data?.action === "protected" && data.file instanceof File) finish(resolve, data);
        else if (data?.action === "original") finish(resolve, data);
        else finish(resolve, { action: "cancel" });
      };
      frame.addEventListener("load", () => {
        frame.contentWindow.postMessage({ type: "privacy-guard-photo", file }, new URL(url).origin, [channel.port2]);
      }, { once: true });
      // Escape while the page, not the panel, has the focus.
      dialog.addEventListener("cancel", () => finish(resolve, { action: "cancel" }));

      frame.src = url;
      frame.title = "Privacy Guard";
      frame.style.cssText = "width:100%;height:100%;border:0;display:block";
      dialog.style.cssText = "width:min(720px,96vw);height:min(820px,94vh);max-width:none;max-height:none;padding:0;border:0;border-radius:16px;overflow:hidden;background:#fff";
      dialog.append(frame);
      host.attachShadow({ mode: "closed" }).append(dialog);
      document.documentElement.append(host);
      dialog.showModal();
    });
  }

  function showNotice(message, file) {
    closeNotice?.();
    const t = text();
    const host = document.createElement("div");
    const box = document.createElement("div");
    const paragraph = document.createElement("p");
    const buttonStyle = "font:inherit;min-height:40px;padding:6px 12px;border-radius:8px;border:1px solid #8e44ad;cursor:pointer;";

    box.dir = t.dir;
    box.setAttribute("role", "alert");
    box.style.cssText = "position:fixed;z-index:2147483647;top:16px;left:50%;transform:translateX(-50%);box-sizing:border-box;width:min(440px,calc(100vw - 32px));padding:14px 16px;border:2px solid #8e44ad;border-radius:12px;background:#fff;color:#2d1b36;font:15px/1.5 system-ui,'Segoe UI',sans-serif;box-shadow:0 4px 18px rgba(45,27,54,.3)";
    paragraph.textContent = message;
    paragraph.style.cssText = "margin:0 0 10px";
    box.append(paragraph);

    let url;
    if (file) {
      url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.name;
      link.textContent = t.download;
      link.style.cssText = `${buttonStyle}display:inline-block;box-sizing:border-box;margin-inline-end:8px;background:#8e44ad;color:#fff;text-decoration:none`;
      box.append(link);
    }
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = t.close;
    close.style.cssText = `${buttonStyle}background:#fff;color:#8e44ad`;
    box.append(close);

    closeNotice = () => {
      if (url) URL.revokeObjectURL(url);
      host.remove();
      closeNotice = null;
    };
    close.addEventListener("click", () => closeNotice?.());
    host.attachShadow({ mode: "closed" }).append(box);
    document.documentElement.append(host);
  }

  window.addEventListener("change", onChange, true);
})();
