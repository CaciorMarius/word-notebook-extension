const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let words = [];
let filter = "all";
let query = "";

async function refresh() {
  words = await WN.getWords();
  render();
}

function render() {
  const learned = words.filter(w => w.learned).length;
  $("stats").textContent = words.length
    ? `${words.length} word${words.length === 1 ? "" : "s"}, ${learned} learned`
    : "Right-click a word on any page to save it.";

  const q = query.toLowerCase();
  const shown = words
    .filter(w => filter === "all" || (filter === "learned") === !!w.learned)
    .filter(w => !q || [w.word, w.definition, w.translation].some(t => (t || "").toLowerCase().includes(q)))
    .sort((a, b) => b.added - a.added);

  if (!shown.length) {
    $("list").innerHTML = `<li class="empty">${
      words.length
        ? "No words match. Try another search or filter."
        : "Select a word on any web page, right-click it and choose “Save to Vocabulary”."
    }</li>`;
    return;
  }

  $("list").innerHTML = shown.map(w => {
    let host = "";
    try { host = w.sourceUrl ? new URL(w.sourceUrl).hostname.replace(/^www\./, "") : ""; } catch (e) {}
    return `
    <li class="item ${w.learned ? "learned" : ""}" data-id="${esc(w.id)}">
      <div class="top">
        <span class="w">${esc(w.word)}</span>
        ${w.phonetic ? `<span class="ph">${esc(w.phonetic)}</span>` : ""}
        ${w.audio ? `<button class="play" data-act="play" title="Play pronunciation">🔊</button>` : ""}
        ${w.partOfSpeech ? `<span class="pos">${esc(w.partOfSpeech)}</span>` : ""}
      </div>
      ${w.translation ? `<p class="tr">${esc(w.translation)} <span class="muted" style="font-weight:400">(${esc(WN.languageName(w.translationLang))})</span></p>` : ""}
      ${w.definition ? `<p class="def">${esc(w.definition)}</p>` : `<p class="def muted">No definition found.</p>`}
      ${w.example ? `<p class="ex">“${esc(w.example)}”</p>` : ""}
      ${w.context ? `<p class="ctx">Seen in: “${esc(w.context)}”${host ? ` <a href="${esc(w.sourceUrl)}" target="_blank" rel="noopener">${esc(host)}</a>` : ""}</p>` : ""}
      <div class="actions">
        <button data-act="toggle">${w.learned ? "Mark as learning" : "Mark as learned"}</button>
        <button data-act="delete" class="del">Delete</button>
      </div>
    </li>`;
  }).join("");
}

$("list").addEventListener("click", async e => {
  const btn = e.target.closest("button[data-act]");
  if (!btn) return;
  const id = btn.closest("li").dataset.id;
  const w = words.find(x => x.id === id);
  if (!w) return;

  if (btn.dataset.act === "play") {
    new Audio(w.audio).play().catch(() => {});
    return;
  }
  if (btn.dataset.act === "delete" && !btn.classList.contains("armed")) {
    btn.classList.add("armed");
    btn.textContent = "Confirm delete";
    setTimeout(() => { btn.classList.remove("armed"); btn.textContent = "Delete"; }, 3000);
    return;
  }

  const all = await WN.getWords();
  const idx = all.findIndex(x => x.id === id);
  if (idx < 0) return;
  if (btn.dataset.act === "toggle") all[idx].learned = !all[idx].learned;
  if (btn.dataset.act === "delete") all.splice(idx, 1);
  await WN.setWords(all);
});

$("addForm").addEventListener("submit", async e => {
  e.preventDefault();
  const input = $("addInput");
  const value = input.value.trim();
  if (!value) return;
  input.disabled = true;
  const res = await WN.saveWord(value);
  input.disabled = false;
  if (res.status === "added" || res.status === "exists") input.value = "";
  else input.select();
  input.focus();
  if (res.status === "exists") $("stats").textContent = `“${res.item.word}” is already in your list.`;
});

$("search").addEventListener("input", e => { query = e.target.value; render(); });

document.querySelectorAll(".tabs button").forEach(b => b.addEventListener("click", () => {
  filter = b.dataset.f;
  document.querySelectorAll(".tabs button").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
  render();
}));

/* Settings */
$("settingsBtn").addEventListener("click", () => {
  const s = $("settings");
  s.hidden = !s.hidden;
  $("settingsBtn").setAttribute("aria-expanded", String(!s.hidden));
});
(async () => {
  const settings = await WN.getSettings();
  $("lang").innerHTML = WN.LANGUAGES.map(([code, name]) =>
    `<option value="${code}" ${code === settings.targetLang ? "selected" : ""}>${name}</option>`).join("");
})();
$("lang").addEventListener("change", async e => {
  const s = await WN.getSettings();
  s.targetLang = e.target.value;
  await WN.setSettings(s);
});

/* Review (flashcards) */
let deck = [], pos = 0;
$("reviewBtn").addEventListener("click", () => {
  deck = words.filter(w => !w.learned).sort(() => Math.random() - 0.5);
  pos = 0;
  $("review").hidden = false;
  showCard();
});

function showCard() {
  if (!deck.length || pos >= deck.length) {
    $("rvProgress").textContent = "";
    $("rvWord").textContent = deck.length ? "All done" : "Nothing to review";
    $("rvReveal").innerHTML = `<p>${deck.length
      ? `You went through ${deck.length} word${deck.length === 1 ? "" : "s"}.`
      : "Every saved word is marked as learned, or you haven’t saved any yet."}</p>`;
    $("rvButtons").innerHTML = `<button class="primary" data-rv="close">Close</button>`;
    return;
  }
  const w = deck[pos];
  $("rvProgress").textContent = `Word ${pos + 1} of ${deck.length}`;
  $("rvWord").textContent = w.word;
  $("rvReveal").innerHTML = w.context ? `<p class="ctx">“${esc(w.context)}”</p>` : "";
  $("rvButtons").innerHTML =
    `<button class="primary" data-rv="show">Show meaning</button><button data-rv="close">Stop</button>`;
}

$("rvButtons").addEventListener("click", async e => {
  const a = e.target.dataset.rv;
  if (!a) return;
  if (a === "close") { $("review").hidden = true; return; }
  const w = deck[pos];
  if (a === "show") {
    $("rvReveal").innerHTML =
      (w.translation ? `<p class="tr">${esc(w.translation)}</p>` : "") +
      `<p class="def">${esc(w.definition || "No definition found.")}</p>` +
      (w.example ? `<p class="ex">“${esc(w.example)}”</p>` : "");
    $("rvButtons").innerHTML =
      `<button class="hl" data-rv="got">I know it</button><button data-rv="again">Still learning</button>`;
    return;
  }
  if (a === "got") {
    const all = await WN.getWords();
    const item = all.find(x => x.id === w.id);
    if (item) { item.learned = true; await WN.setWords(all); }
  }
  pos++;
  showCard();
});

/* Export */
$("exportBtn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(words, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "my-vocabulary.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.words) refresh();
});

refresh();
