// Shared logic used by both the background service worker and the popup.
const WN = (() => {
  const WORDS_KEY = "words";
  const MAX_DEFS_PER_POS = 3;

  async function getWords() {
    const r = await chrome.storage.local.get(WORDS_KEY);
    return Array.isArray(r[WORDS_KEY]) ? r[WORDS_KEY] : [];
  }
  async function setWords(words) {
    await chrome.storage.local.set({ [WORDS_KEY]: words });
  }

  // Trim spaces and punctuation around the selection ("overwhelming," -> "overwhelming")
  function cleanWord(raw) {
    return String(raw || "")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
  }

  // Free English dictionary: https://dictionaryapi.dev
  // Returns { phonetic, audio, meanings } when the lookup worked (meanings is empty if the word
  // isn't in the dictionary), or null if the request failed and should be tried again later.
  async function fetchEntry(word) {
    try {
      const r = await fetch(
        "https://api.dictionaryapi.dev/api/v2/entries/en/" + encodeURIComponent(word.toLowerCase())
      );
      if (r.status === 404) return { phonetic: "", audio: "", meanings: [] };
      if (!r.ok) return null;
      const data = await r.json();
      if (!Array.isArray(data)) return null;

      let phonetic = "";
      const recordings = []; // { accent, pageId } of Wikimedia Commons audio files
      const byPos = new Map(); // partOfSpeech -> definitions, merged across entries
      for (const entry of data) {
        const phonetics = entry.phonetics || [];
        if (!phonetic) phonetic = entry.phonetic || (phonetics.find(p => p.text) || {}).text || "";
        for (const p of phonetics) {
          // The API's own audio links (api.dictionaryapi.dev/media/...) are dead, but each one
          // names its original file on Wikimedia Commons: sourceUrl "...index.php?curid=123".
          const id = /[?&]curid=(\d+)/.exec(p.sourceUrl || "");
          const accent = (/-(\w+)\.mp3$/.exec(p.audio || "") || [])[1] || "";
          if (id && p.audio) recordings.push({ accent, pageId: id[1] });
        }
        for (const m of entry.meanings || []) {
          const pos = m.partOfSpeech || "";
          if (!byPos.has(pos)) byPos.set(pos, []);
          const defs = byPos.get(pos);
          for (const d of m.definitions || []) {
            if (d.definition && defs.length < MAX_DEFS_PER_POS) defs.push(d.definition);
          }
        }
      }
      const meanings = [...byPos].map(([partOfSpeech, definitions]) => ({ partOfSpeech, definitions }));
      const audio = await fetchCommonsAudio(recordings);
      return { phonetic, audio, meanings };
    } catch (e) {
      return null;
    }
  }

  // Preferred accents, in order. Recordings with other accents come after these.
  const ACCENTS = ["uk", "us", "au"];

  // Turns Commons page ids into a playable file URL (upload.wikimedia.org). Returns "" if none
  // is found; the popup then falls back to the browser's built-in speech.
  async function fetchCommonsAudio(recordings) {
    if (!recordings.length) return "";
    const rank = a => (ACCENTS.indexOf(a) + 1) || ACCENTS.length + 1;
    const sorted = [...recordings].sort((a, b) => rank(a.accent) - rank(b.accent));
    try {
      const r = await fetch(
        "https://commons.wikimedia.org/w/api.php?action=query&prop=imageinfo&iiprop=url&format=json&pageids=" +
          sorted.map(x => x.pageId).join("|"),
        { headers: { "Api-User-Agent": "WordNotebook/1.2 (browser extension)" } }
      );
      if (!r.ok) return "";
      const pages = ((await r.json()).query || {}).pages || {};
      for (const { pageId } of sorted) {
        const info = pages[pageId] && pages[pageId].imageinfo && pages[pageId].imageinfo[0];
        if (info && info.url) return info.url.split("?")[0];
      }
    } catch (e) {}
    return "";
  }

  // Audio links saved before v1.2.1 point to dictionaryapi.dev files that no longer exist.
  function hasDeadAudio(item) {
    return /^https:\/\/api\.dictionaryapi\.dev\/media\//.test(item.audio || "");
  }

  // Saves run one after another so two quick right-clicks can't overwrite each other.
  let queue = Promise.resolve();
  function saveWord(raw) {
    const run = queue.then(() => doSave(raw));
    queue = run.catch(() => {});
    return run;
  }

  async function doSave(raw) {
    const word = cleanWord(raw);
    if (!word) return { status: "invalid", reason: "empty" };
    if (word.split(" ").length > 5 || word.length > 60) return { status: "invalid", reason: "long", word };

    const existing = (await getWords()).find(w => w.word.toLowerCase() === word.toLowerCase());
    if (existing) return { status: "exists", item: existing };

    const entry = await fetchEntry(word);
    const item = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      word,
      added: Date.now(),
      // If the lookup failed, leave these out: the popup retries words without `meanings`.
      ...(entry || {})
    };

    // Re-read in case the popup changed the list while we were fetching.
    const words = await getWords();
    const dup = words.find(w => w.word.toLowerCase() === word.toLowerCase());
    if (dup) return { status: "exists", item: dup };
    words.push(item);
    await setWords(words);
    return { status: "added", item };
  }

  // Look up a word that was saved without dictionary data. Returns false if the lookup failed.
  async function lookUp(id, word) {
    const entry = await fetchEntry(word);
    if (!entry) return false;
    const words = await getWords();
    const item = words.find(w => w.id === id);
    if (item) {
      Object.assign(item, entry);
      await setWords(words);
    }
    return true;
  }

  async function removeWord(id) {
    const words = await getWords();
    await setWords(words.filter(w => w.id !== id));
  }

  return { getWords, setWords, cleanWord, saveWord, lookUp, removeWord, hasDeadAudio };
})();
