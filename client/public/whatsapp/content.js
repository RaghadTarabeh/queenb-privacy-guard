// Experimental WhatsApp Web integration. Runs only on https://web.whatsapp.com.
// It reacts to one thing: the user choosing a photo in a file input. It never reads the page,
// chats or contacts, never presses Send, and never talks to the server (the panel does).
(() => {
  const PANEL_TIMEOUT_MS = 5000;
  const FULL_HEIGHT = "min(820px,94vh)";
  const SCANNING_HEIGHT = "min(520px,94vh)";

  // Page scripts can't read the app's CSS. A test keeps these equal to src/theme.css.
  const COLORS = {
    accent: "#5eead4",
    onAccent: "#042f2a",
    page: "#0b0d12",
    surface: "#12151c",
    text: "#e8ecf4",
    border: "#364052",
  };

  // This file has no access to the app's language setting, so it follows WhatsApp's language.
  const TEXT = {
    en: {
      dir: "ltr",
      close: "Close",
      download: "Download the protected photo",
      handedOver: "The protected photo was handed to WhatsApp. Check WhatsApp's preview before you send. If it didn't open, download the photo and attach it yourself.",
      notReplaced: "The protected photo could not be attached. Download it and attach it yourself, or choose the photo again. Privacy Guard will open again for review.",
      several: "Privacy Guard checks one photo at a time. These files were NOT checked.",
      failed: "Privacy Guard couldn't open, so this photo was NOT checked. WhatsApp doesn't have it yet.",
      refresh: "Privacy Guard was updated, so this photo was NOT checked. WhatsApp doesn't have it yet. Refresh this page to check your photos again.",
      attachOriginal: "Attach without checking",
      cancel: "Cancel",
      chooseAgain: "The photo could not be attached. To try again, choose it once more. Privacy Guard will open again for review.",
    },
    he: {
      dir: "rtl",
      close: "סגירה",
      download: "הורדת התמונה המוגנת",
      handedOver: "התמונה המוגנת הועברה ל-WhatsApp. בדקי את התצוגה המקדימה לפני השליחה. אם היא לא נפתחה, הורידי את התמונה וצרפי אותה בעצמך.",
      notReplaced: "לא ניתן היה לצרף את התמונה המוגנת. הורידי אותה וצרפי אותה בעצמך, או בחרי את התמונה שוב. Privacy Guard ייפתח שוב לבדיקה.",
      several: "Privacy Guard בודק תמונה אחת בכל פעם. הקבצים האלה לא נבדקו.",
      failed: "Privacy Guard לא נפתח, ולכן התמונה לא נבדקה. היא עדיין לא הועברה ל-WhatsApp.",
      refresh: "Privacy Guard עודכן, ולכן התמונה לא נבדקה. היא עדיין לא הועברה ל-WhatsApp. רענני את הדף כדי לחזור לבדוק תמונות.",
      attachOriginal: "צירוף בלי בדיקה",
      cancel: "ביטול",
      chooseAgain: "לא ניתן היה לצרף את התמונה. כדי לנסות שוב, בחרי אותה מחדש. Privacy Guard ייפתח שוב לבדיקה.",
    },
    ar: {
      dir: "rtl",
      close: "إغلاق",
      download: "تنزيل الصورة المحمية",
      handedOver: "سُلّمت الصورة المحمية إلى واتساب. تحققي من المعاينة قبل الإرسال. إذا لم تُفتح، نزّلي الصورة وأرفقيها بنفسك.",
      notReplaced: "تعذر إرفاق الصورة المحمية. نزّليها وأرفقيها بنفسك، أو اختاري الصورة مرة أخرى. سيُفتح Privacy Guard من جديد لمراجعتها.",
      several: "يفحص Privacy Guard صورة واحدة في كل مرة. لم تُفحص هذه الملفات.",
      failed: "تعذّر فتح Privacy Guard، فلم تُفحص الصورة. لم يستلمها واتساب بعد.",
      refresh: "تم تحديث Privacy Guard، فلم تُفحص هذه الصورة. لم يستلمها واتساب بعد. حدّثي الصفحة لتعودي لفحص صورك.",
      attachOriginal: "إرفاقها بدون فحص",
      cancel: "إلغاء",
      chooseAgain: "تعذر إرفاق الصورة. للمحاولة مجددًا، اختاريها مرة أخرى. سيُفتح Privacy Guard من جديد لمراجعتها.",
    },
  };

  // The input whose events are ours and must reach WhatsApp.
  let handingOver = null;
  // One choice makes the browser send "input" and then "change". The first event decides
  // for both, so WhatsApp can't take a held photo from the other one.
  let decided = null;
  let closeNotice = null;

  function text() {
    return TEXT[document.documentElement.lang?.slice(0, 2)] ?? TEXT.en;
  }

  function onChoice(event) {
    const input = event.composedPath()[0];
    if (input === handingOver || input?.type !== "file") return;

    if (event.type === "change" && decided?.input === input) {
      const { held } = decided;
      decided = null;
      if (held) event.stopImmediatePropagation();
      return;
    }
    if (!input.files?.length) return;

    const held = holdForReview(input, [...input.files]);
    if (event.type === "input") {
      const choice = { input, held };
      decided = choice;
      // The matching change event follows at once. Never carry the answer to a later choice.
      setTimeout(() => { if (decided === choice) decided = null; }, 0);
    }
    if (held) event.stopImmediatePropagation();
  }

  // Returns true when WhatsApp must not get the photo yet. From then on only a button that
  // the user presses can hand it over: never a clean result, an error or a timeout.
  function holdForReview(input, files) {
    // Documents, audio and videos are not photos: leave them to WhatsApp.
    if (!files.some((file) => file.type.startsWith("image/"))) return false;
    if (files.length > 1) {
      showNotice(text().several);
      return false;
    }

    const [file] = files;
    input.value = "";
    closeNotice?.();
    const askWithoutCheck = (message) =>
      showNotice(message, { onOriginal: () => handOver(input, file) });
    // The extension was updated while this page stayed open, so the panel can't open here.
    if (!chrome.runtime?.id) {
      askWithoutCheck(text().refresh);
      return true;
    }
    review(file).then(
      (choice) => {
        if (choice.action === "protected") handOver(input, choice.file, { message: text().handedOver, download: true });
        if (choice.action === "original") handOver(input, file);
      },
      () => askWithoutCheck(text().failed),
    );
    return true;
  }

  // Gives WhatsApp exactly one file, as if it had been chosen in the same input.
  // When that fails nothing is attached, and the next choice is reviewed like any other.
  function handOver(input, file, { message, download = false } = {}) {
    const showFailure = () =>
      showNotice(download ? text().notReplaced : text().chooseAgain, { file: download ? file : null });
    if (!input.isConnected) {
      showFailure();
      return;
    }
    try {
      const transfer = new DataTransfer();
      transfer.items.add(file);
      handingOver = input;
      input.files = transfer.files;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    } catch {
      input.value = "";
      showFailure();
      return;
    } finally {
      handingOver = null;
    }
    // We can't know whether WhatsApp accepted the photo, so the user is asked to look.
    if (message) showNotice(message, { file: download ? file : null });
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
        else if (data?.action === "layout") dialog.style.height = data.full ? FULL_HEIGHT : SCANNING_HEIGHT;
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
      dialog.style.cssText = `width:min(720px,96vw);height:${SCANNING_HEIGHT};max-width:none;max-height:none;box-sizing:border-box;padding:0;border:1px solid ${COLORS.border};border-radius:16px;overflow:hidden;background:${COLORS.page}`;
      dialog.append(frame);
      host.attachShadow({ mode: "closed" }).append(dialog);
      document.documentElement.append(host);
      dialog.showModal();
    });
  }

  function showNotice(message, { file = null, onOriginal = null } = {}) {
    closeNotice?.();
    const t = text();
    const host = document.createElement("div");
    const box = document.createElement("div");
    const paragraph = document.createElement("p");
    const buttonStyle = `font:inherit;min-height:40px;padding:6px 12px;border-radius:8px;border:1px solid ${COLORS.accent};cursor:pointer;`;

    box.dir = t.dir;
    box.setAttribute("role", "alert");
    box.style.cssText = `position:fixed;z-index:2147483647;top:16px;left:50%;transform:translateX(-50%);box-sizing:border-box;width:min(440px,calc(100vw - 32px));padding:14px 16px;border:1px solid ${COLORS.accent};border-radius:12px;background:${COLORS.surface};color:${COLORS.text};font:15px/1.5 system-ui,'Segoe UI',sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.5)`;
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
      link.style.cssText = `${buttonStyle}display:inline-block;box-sizing:border-box;margin-inline-end:8px;background:${COLORS.accent};color:${COLORS.onAccent};font-weight:600;text-decoration:none`;
      box.append(link);
    }
    if (onOriginal) {
      const original = document.createElement("button");
      original.type = "button";
      original.textContent = t.attachOriginal;
      original.style.cssText = `${buttonStyle}margin-inline-end:8px;background:transparent;color:${COLORS.accent}`;
      original.addEventListener("click", () => {
        closeNotice?.();
        onOriginal();
      });
      box.append(original);
    }
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = onOriginal ? t.cancel : t.close;
    close.style.cssText = `${buttonStyle}background:transparent;color:${COLORS.accent}`;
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

  window.addEventListener("input", onChoice, true);
  window.addEventListener("change", onChoice, true);
})();
