// Shared logic used by both the background service worker and the popup.
const WN = (() => {
  const WORDS_KEY = "words";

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

    const words = await getWords();
    const existing = words.find(w => w.word.toLowerCase() === word.toLowerCase());
    if (existing) return { status: "exists", item: existing };

    const item = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      word,
      added: Date.now()
    };
    words.push(item);
    await setWords(words);
    return { status: "added", item };
  }

  async function removeWord(id) {
    const words = await getWords();
    await setWords(words.filter(w => w.id !== id));
  }

  return { getWords, setWords, cleanWord, saveWord, removeWord };
})();
