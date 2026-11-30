# Word Notebook — notes for Claude

Chrome/Edge extension (Manifest V3). Right-click a selected word on any page to save it to a list.
The popup shows the saved words, newest first, each with phonetics, a 🔊 audio button, definitions
grouped by part of speech (up to 3 each), and a ✕ button to remove it.
Plain JavaScript, HTML and CSS. No build step, no npm, no dependencies, no tests.

The project was deliberately simplified in v1.1.0 and v1.2.0 added definitions back. The original
version (translation, saved sentence, flashcards, export, settings) is in the first git commit,
if a feature ever needs to come back.

## Files
- `manifest.json`: permissions (`contextMenus`, `storage`, `activeTab`, `scripting`) and the dictionary API host.
  Any new network host needs an entry in `host_permissions`.
- `lib.js`: shared `WN` module (an IIFE that defines a global). `getWords`, `setWords`, `cleanWord`,
  `saveWord`, `lookUp`, `removeWord`.
  Loaded by the service worker via `importScripts("lib.js")` and by the popup via a `<script>` tag.
- `background.js`: service worker. Context menu, save, badge (total word count), and the toast injected into pages.
- `list.js`: the word list (rendering, lookups of missing data, audio, remove). Shared by both pages below.
  Sorting is on only when the page has a `#sort` menu; the choice is kept in `localStorage` (`wn-sort`).
- `popup.html`: toolbar popup, newest first, with an "Open full list ↗" link to `words.html`.
- `words.html`: full-tab view of the same list with a sort menu (newest, oldest, A → Z, Z → A).
  It's an extension page (chrome-extension://…/words.html), because ordinary websites can't read
  extension storage.
- `popup.css`: styles for both pages; full-page rules are under `body.page`.

## Key rules and gotchas
- **`lib.js` must work in both contexts** (service worker and popup page). No DOM and no `window` in it,
  and no ES module syntax (`importScripts` can't load modules).
- **`showToast`** in `background.js` is serialized and run inside the web page through
  `chrome.scripting.executeScript({ func })`. It can't use closures, `WN`, or anything outside itself.
  Pass data only through `args`, and use `textContent` for page text.
- The toast lives in a **Shadow DOM** host with `all:initial` so page CSS can't change it. Keep it that way.
- **Storage is the source of truth.** The popup writes to `chrome.storage.local` and the
  `chrome.storage.onChanged` listener redraws the list. Don't also redraw by hand after a write.
- Always read fresh data (`WN.getWords()`) before you change it, then write the whole array back.
  `saveWord` runs saves one at a time through a promise queue. Keep it.
- **Escape all text** with `esc()` before it goes into `innerHTML` in `list.js`.
- Pages like `chrome://`, the Web Store and the PDF viewer can't run injected code. `executeScript`
  calls must catch errors, and saving must still work without the toast.

## Data model (`chrome.storage.local`)
- `words`: array of `{ id, word, added, phonetic, audio, meanings }`.
  `added` is a ms timestamp; `id` is a random base36 string.
  `meanings` is `[{ partOfSpeech, definitions: [string] }]`.
- **`meanings` missing means "not looked up yet"** (saved offline, the API failed, or saved by an
  older version). The popup looks these words up each time it opens (`lookUpMissing`).
  `meanings: []` means the dictionary has no entry, and the word is not retried.
  `fetchEntry` returns `null` for a failed request and an empty result for a 404. Keep that difference.
- Words saved by v1.0.0 also carry extra fields (definition, translation, context and others).
  They are ignored but kept. Code must not assume any field beyond `id`, `word` and `added`.

## External APIs (free, no key)
- `https://api.dictionaryapi.dev/api/v2/entries/en/<word>`: English only, 404 when not found,
  several entries per word (merged by part of speech in `fetchEntry`).
- **Audio:** the dictionary's own MP3 links (`api.dictionaryapi.dev/media/...`) are dead (404, or a
  Cloudflare block). Each phonetic's `sourceUrl` has a Wikimedia Commons `curid`, which
  `fetchCommonsAudio` turns into an `upload.wikimedia.org/...ogg` URL with the Commons API
  (preferring the `uk`, then `us`, then `au` recording). Saved words with a dead link are looked up again
  (`hasDeadAudio`).
- **Playback** (`play` in `list.js`): real recording first. If there is none or it fails to load,
  the browser's speech (`speechSynthesis`, en-GB) says the word, so 🔊 is always shown.
- Wikimedia returns 429 to scripts that request many files quickly. Don't batch-download audio.

## Style
- 2-space indent, double quotes, semicolons, `const`/`let`, async/await.
- User-facing text in plain English with typographic quotes (“ ” ’).
- Colors: navy `#1B2A4A`, highlight yellow `#FFE45C`, error `#B3261E`.

## Testing manually
No automated tests. To check changes:
1. Open `chrome://extensions`, turn on Developer mode, click "Load unpacked" and choose this folder.
2. After editing, click the reload icon on the extension card. Reload any open web pages before testing the context menu or toast.
3. Service worker logs: "Inspect views: service worker" link on the extension card. Popup logs: right-click the popup → Inspect.
