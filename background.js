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
  const result = await WN.saveWord(info.selectionText || "");

  if (result.status === "added") {
    toast(tab, { lead: "Saved", word: result.item.word });
  } else if (result.status === "exists") {
    toast(tab, { lead: "Already in your list:", word: result.item.word });
  } else {
    toast(tab, { lead: "Select one word or a short phrase (up to 5 words).", word: "", kind: "error" });
  }
});

async function updateBadge() {
  const n = (await WN.getWords()).length;
  chrome.action.setBadgeBackgroundColor({ color: "#1B2A4A" });
  chrome.action.setBadgeText({ text: n ? String(n) : "" });
}

function toast(tab, payload) {
  // Some pages (chrome://, the Web Store, built-in PDF viewer) can't be scripted.
  if (!tab || tab.id < 0) return;
  chrome.scripting
    .executeScript({ target: { tabId: tab.id }, func: showToast, args: [payload] })
    .catch(() => {});
}

/* ---------- Runs inside the web page: no access to anything outside this function ---------- */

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
    "</style><div class='t'></div>";
  const t = root.querySelector(".t");
  t.textContent = p.lead || "";
  if (p.word) {
    const w = document.createElement("span");
    w.className = "w";
    w.textContent = p.word;
    t.appendChild(w);
  }

  document.documentElement.appendChild(host);
  window.__wnToastTimer = setTimeout(() => host.remove(), 3000);
}
