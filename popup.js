const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function render() {
  const words = (await WN.getWords()).sort((a, b) => b.added - a.added);

  $("stats").textContent = words.length
    ? `${words.length} word${words.length === 1 ? "" : "s"}`
    : "";

  if (!words.length) {
    $("list").innerHTML =
      `<li class="empty">Select a word on any web page, right-click it and choose “Save to Vocabulary”.</li>`;
    return;
  }

  $("list").innerHTML = words.map(w => `
    <li class="item" data-id="${esc(w.id)}">
      <span class="w">${esc(w.word)}</span>
      <button class="del" data-act="delete" title="Remove “${esc(w.word)}”" aria-label="Remove ${esc(w.word)}">✕</button>
    </li>`).join("");
}

$("list").addEventListener("click", e => {
  const btn = e.target.closest("button[data-act='delete']");
  if (!btn) return;
  // The storage listener below redraws the list after the removal.
  WN.removeWord(btn.closest("li").dataset.id);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.words) render();
});

render();
