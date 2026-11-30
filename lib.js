// Shared logic used by both the background service worker and the popup.
const WN = (() => {
  const WORDS_KEY = "words";
  const SETTINGS_KEY = "settings";
  const DEFAULT_SETTINGS = { targetLang: "ro" };

  const LANGUAGES = [
    ["ro", "Romanian"], ["hu", "Hungarian"], ["es", "Spanish"], ["fr", "French"],
    ["de", "German"], ["it", "Italian"], ["pt", "Portuguese"], ["pl", "Polish"],
    ["uk", "Ukrainian"], ["ru", "Russian"], ["tr", "Turkish"], ["ar", "Arabic"],
    ["zh-CN", "Chinese"], ["ja", "Japanese"], ["en", "No translation"]
  ];

  async function getWords() {
    const r = await chrome.storage.local.get(WORDS_KEY);
    return Array.isArray(r[WORDS_KEY]) ? r[WORDS_KEY] : [];
  }
  async function setWords(words) {
    await chrome.storage.local.set({ [WORDS_KEY]: words });
  }
  async function getSettings() {
    const r = await chrome.storage.local.get(SETTINGS_KEY);
    return { ...DEFAULT_SETTINGS, ...(r[SETTINGS_KEY] || {}) };
  }
  async function setSettings(s) {
    await chrome.storage.local.set({ [SETTINGS_KEY]: s });
  }

  // Trim spaces and punctuation around the selection ("overwhelming," -> "overwhelming")
  function cleanWord(raw) {
    return String(raw || "")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
  }

  // Free English dictionary: https://dictionaryapi.dev
  async function fetchDefinition(word) {
    try {
      const r = await fetch(
        "https://api.dictionaryapi.dev/api/v2/entries/en/" + encodeURIComponent(word.toLowerCase())
      );
      if (!r.ok) return null;
      const data = await r.json();
      if (!Array.isArray(data) || !data.length) return null;

      let phonetic = "", audio = "", definition = "", partOfSpeech = "", example = "";
      for (const entry of data) {
        const phonetics = entry.phonetics || [];
        if (!phonetic) phonetic = entry.phonetic || (phonetics.find(p => p.text) || {}).text || "";
        if (!audio) audio = (phonetics.find(p => p.audio) || {}).audio || "";
        for (const meaning of entry.meanings || []) {
          for (const d of meaning.definitions || []) {
            if (!definition) { definition = d.definition || ""; partOfSpeech = meaning.partOfSpeech || ""; }
            if (!example && d.example) example = d.example;
          }
        }
      }
      return { phonetic, audio, definition, partOfSpeech, example };
    } catch (e) {
      return null;
    }
  }

  // Free translation API: https://mymemory.translated.net (no key, daily limit applies)
  async function fetchTranslation(word, lang) {
    if (!lang || lang === "en") return "";
    try {
      const url = "https://api.mymemory.translated.net/get?q=" + encodeURIComponent(word) +
        "&langpair=en|" + encodeURIComponent(lang);
      const r = await fetch(url);
      if (!r.ok) return "";
      const j = await r.json();
      const t = ((j && j.responseData && j.responseData.translatedText) || "").trim();
      if (!t || /MYMEMORY WARNING|INVALID|QUERY LENGTH/i.test(t)) return "";
      if (t.toLowerCase() === word.toLowerCase()) return "";
      return t;
    } catch (e) {
      return "";
    }
  }

  // Saves run one after another so two quick right-clicks can't overwrite each other.
  let queue = Promise.resolve();
  function saveWord(raw, extra = {}) {
    const run = queue.then(() => doSave(raw, extra));
    queue = run.catch(() => {});
    return run;
  }

  async function doSave(raw, extra) {
    const word = cleanWord(raw);
    if (!word) return { status: "invalid", reason: "empty" };
    if (word.split(" ").length > 5 || word.length > 60) return { status: "invalid", reason: "long", word };

    const existing = (await getWords()).find(w => w.word.toLowerCase() === word.toLowerCase());
    if (existing) return { status: "exists", item: existing };

    const settings = await getSettings();
    const [def, translation] = await Promise.all([
      fetchDefinition(word),
      fetchTranslation(word, settings.targetLang)
    ]);

    const item = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      word,
      phonetic: (def && def.phonetic) || "",
      audio: (def && def.audio) || "",
      partOfSpeech: (def && def.partOfSpeech) || "",
      definition: (def && def.definition) || "",
      example: (def && def.example) || "",
      translation: translation || "",
      translationLang: translation ? settings.targetLang : "",
      context: extra.context || "",
      sourceTitle: extra.sourceTitle || "",
      sourceUrl: extra.sourceUrl || "",
      learned: false,
      added: Date.now()
    };

    // Re-read in case the popup saved something while we were fetching.
    const fresh = await getWords();
    const dup = fresh.find(w => w.word.toLowerCase() === word.toLowerCase());
    if (dup) return { status: "exists", item: dup };
    fresh.push(item);
    await setWords(fresh);
    return { status: "added", item };
  }

  function languageName(code) {
    const l = LANGUAGES.find(x => x[0] === code);
    return l ? l[1] : code;
  }

  return {
    LANGUAGES, getWords, setWords, getSettings, setSettings,
    cleanWord, saveWord, fetchDefinition, fetchTranslation, languageName
  };
})();
