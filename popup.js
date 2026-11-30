const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let words = [];
const pending = new Set(); // ids being looked up right now
const failed = new Set();  // ids whose lookup failed while this popup is open

async function refresh() {
  words = (await WN.getWords()).sort((a, b) => b.added - a.added);
  render();
  lookUpMissing();
}

// Words saved while offline, or before definitions were added, have no `meanings` yet.
// Words with an old, dead audio link are looked up again to get a working one.
function lookUpMissing() {
  for (const w of words) {
    const needed = !Array.isArray(w.meanings) || WN.hasDeadAudio(w);
    if (!needed || pending.has(w.id) || failed.has(w.id)) continue;
    pending.add(w.id);
    WN.lookUp(w.id, w.word).then(ok => {
      pending.delete(w.id);
      if (!ok) { failed.add(w.id); render(); }
      // On success the storage listener redraws the list.
    });
  }
  render();
}

// Cambridge writes phrases with hyphens: "break the ice" -> /break-the-ice
function cambridgeUrl(word) {
  return "https://dictionary.cambridge.org/dictionary/english/" +
    encodeURIComponent(word.toLowerCase().replace(/\s+/g, "-"));
}

function meaningsHtml(w) {
  if (!Array.isArray(w.meanings)) {
    return failed.has(w.id)
      ? `<p class="note">Couldn’t reach the dictionary. It will try again next time you open this.</p>`
      : `<p class="note">Looking up…</p>`;
  }
  if (!w.meanings.length) return `<p class="note">No definition found.</p>`;
  return w.meanings.map(m => `
    <div class="meaning">
      ${m.partOfSpeech ? `<p class="pos">${esc(m.partOfSpeech)}</p>` : ""}
      <ol>${m.definitions.map(d => `<li>${esc(d)}</li>`).join("")}</ol>
    </div>`).join("");
}

function render() {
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
      <div class="top">
        <span class="w">${esc(w.word)}</span>
        ${w.phonetic ? `<span class="ph">${esc(w.phonetic)}</span>` : ""}
        <button class="icon play" data-act="play" title="Play pronunciation" aria-label="Play pronunciation of ${esc(w.word)}">🔊</button>
        <a class="ext" href="${esc(cambridgeUrl(w.word))}" target="_blank" rel="noopener" title="Open “${esc(w.word)}” in the Cambridge Dictionary">Cambridge ↗</a>
        <button class="icon del" data-act="delete" title="Remove “${esc(w.word)}”" aria-label="Remove ${esc(w.word)}">✕</button>
      </div>
      ${meaningsHtml(w)}
    </li>`).join("");
}

$("list").addEventListener("click", e => {
  const btn = e.target.closest("button[data-act]");
  if (!btn) return;
  const id = btn.closest("li.item").dataset.id;
  const w = words.find(x => x.id === id);
  if (!w) return;

  if (btn.dataset.act === "play") {
    play(w);
  } else if (btn.dataset.act === "delete") {
    // The storage listener below redraws the list after the removal.
    WN.removeWord(id);
  }
});

// Play the real recording if there is one; otherwise, or if it fails, use the browser's voice.
let current = null;
function play(w) {
  if (current) current.pause();
  speechSynthesis.cancel();
  const audio = w.audio && !WN.hasDeadAudio(w) ? w.audio : "";
  if (!audio) return speak(w.word);
  current = new Audio(audio);
  current.addEventListener("error", () => speak(w.word), { once: true });
  current.play().catch(() => {}); // a load failure also fires "error" above
}

function speak(text) {
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-GB";
  u.rate = 0.9;
  speechSynthesis.speak(u);
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.words) refresh();
});

refresh();
