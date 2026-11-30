importScripts("lib.js");

const MENU_ID = "wn-save-word";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: "Save “%s” to Vocabulary",
      contexts: ["selection"]
    });
  });
  updateBadge();
});

chrome.runtime.onStartup.addListener(updateBadge);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.words) updateBadge();
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== MENU_ID) return;
  const raw = info.selectionText || "";
  const word = WN.cleanWord(raw);

  // Read the sentence around the selection so you remember where you saw the word.
  let ctx = {};
  if (tab && tab.id >= 0) {
    try {
      const target = { tabId: tab.id };
      if (typeof info.frameId === "number") target.frameIds = [info.frameId];
      const [res] = await chrome.scripting.executeScript({ target, func: readContext });
      ctx = (res && res.result) || {};
    } catch (e) {
      // Some pages (chrome://, the Web Store, built-in PDF viewer) can't be scripted.
    }
  }

  toast(tab, { lead: "Saving", word, detail: "Looking up the definition…" });

  const result = await WN.saveWord(raw, {
    context: ctx.sentence,
    sourceTitle: ctx.title || (tab && tab.title) || "",
    sourceUrl: ctx.url || (tab && tab.url) || ""
  });

  if (result.status === "added") {
    const it = result.item;
    let detail = [it.translation, it.definition].filter(Boolean).join(": ");
    if (detail.length > 140) detail = detail.slice(0, 137) + "…";
    toast(tab, {
      lead: "Saved",
      word: it.word,
      detail: detail || "No definition found. You can still review it from the extension."
    });
  } else if (result.status === "exists") {
    toast(tab, { lead: "Already in your list:", word: result.item.word, detail: "" });
  } else {
    toast(tab, {
      lead: "Select one word or a short phrase (up to 5 words).",
      word: "",
      detail: "",
      kind: "error"
    });
  }
});

async function updateBadge() {
  const words = await WN.getWords();
  const n = words.filter(w => !w.learned).length;
  chrome.action.setBadgeBackgroundColor({ color: "#1B2A4A" });
  chrome.action.setBadgeText({ text: n ? String(n) : "" });
}

function toast(tab, payload) {
  if (!tab || tab.id < 0) return;
  chrome.scripting
    .executeScript({ target: { tabId: tab.id }, func: showToast, args: [payload] })
    .catch(() => {});
}

/* ---------- Functions below run inside the web page ---------- */

function readContext() {
  const sel = window.getSelection();
  const word = sel ? sel.toString().replace(/\s+/g, " ").trim() : "";
  let sentence = "";
  if (sel && sel.rangeCount && word) {
    let el = sel.getRangeAt(0).commonAncestorContainer;
    if (el.nodeType !== 1) el = el.parentElement;
    while (el && el !== document.body && getComputedStyle(el).display.startsWith("inline")) {
      el = el.parentElement;
    }
    const text = ((el && el.innerText) || "").replace(/\s+/g, " ");
    const i = text.toLowerCase().indexOf(word.toLowerCase());
    if (i >= 0) {
      const before = text.slice(0, i);
      let start = 0, m;
      const re = /[.!?…]["”’)]?\s/g;
      while ((m = re.exec(before))) start = m.index + m[0].length;
      const rest = text.slice(i + word.length);
      const e = rest.search(/[.!?…]/);
      const end = e < 0 ? text.length : i + word.length + e + 1;
      sentence = text.slice(start, end).trim();
      if (sentence.length > 280) {
        const a = Math.max(0, i - start - 120);
        sentence = "…" + sentence.slice(a, a + 260).trim() + "…";
      }
    }
  }
  return { sentence, title: document.title, url: location.href };
}

function showToast(p) {
  const ID = "word-notebook-toast";
  const old = document.getElementById(ID);
  if (old) old.remove();
  clearTimeout(window.__wnToastTimer);

  const host = document.createElement("div");
  host.id = ID;
  host.style.cssText = "all:initial;position:fixed;z-index:2147483647;right:20px;bottom:20px;";
  const root = host.attachShadow({ mode: "open" });
  const bg = p.kind === "error" ? "#B3261E" : "#1B2A4A";
  root.innerHTML =
    "<style>" +
    ".t{font:14px/1.45 system-ui,-apple-system,'Segoe UI',sans-serif;color:#fff;background:" + bg + ";" +
    "padding:12px 16px;border-radius:10px;box-shadow:0 8px 28px rgba(0,0,0,.28);max-width:340px}" +
    ".w{font-family:Georgia,'Times New Roman',serif;font-weight:700;background:#FFE45C;color:#1B2A4A;padding:0 5px;border-radius:3px;margin-left:4px}" +
    ".d{margin-top:4px;color:#D5DCEB}" +
    "</style><div class='t'><div class='h'></div><div class='d'></div></div>";
  const h = root.querySelector(".h");
  h.textContent = p.lead || "";
  if (p.word) {
    const w = document.createElement("span");
    w.className = "w";
    w.textContent = p.word;
    h.appendChild(w);
  }
  const d = root.querySelector(".d");
  if (p.detail) d.textContent = p.detail; else d.remove();

  document.documentElement.appendChild(host);
  window.__wnToastTimer = setTimeout(() => host.remove(), 4000);
}
