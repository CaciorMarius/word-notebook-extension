# Word Notebook — notes for Claude

Chrome/Edge extension (Manifest V3). Right-click a selected word on any page to save it to a list.
The popup shows the saved words, newest first, with a ✕ button to remove each one.
Plain JavaScript, HTML and CSS. No build step, no npm, no dependencies, no tests, no network calls.

The project was deliberately simplified in v1.1.0. The earlier version (definitions, translation,
flashcards, export, settings) is in the first git commit, if a feature ever needs to come back.

## Files
- `manifest.json`: permissions (`contextMenus`, `storage`, `activeTab`, `scripting`). No host permissions.
- `lib.js`: shared `WN` module (an IIFE that defines a global). `getWords`, `setWords`, `cleanWord`, `saveWord`, `removeWord`.
  Loaded by the service worker via `importScripts("lib.js")` and by the popup via a `<script>` tag.
- `background.js`: service worker. Context menu, save, badge (total word count), and the toast injected into pages.
- `popup.html` / `popup.js` / `popup.css`: toolbar popup with the word list.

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
- **Escape all text** with `esc()` before it goes into `innerHTML` in the popup.
- Pages like `chrome://`, the Web Store and the PDF viewer can't run injected code. `executeScript`
  calls must catch errors, and saving must still work without the toast.

## Data model (`chrome.storage.local`)
- `words`: array of `{ id, word, added }`. `added` is a ms timestamp; `id` is a random base36 string.
- Words saved by v1.0.0 also carry extra fields (definition, translation, context and others).
  They are ignored but kept. Code must not assume any field beyond `id`, `word` and `added`.

## Style
- 2-space indent, double quotes, semicolons, `const`/`let`, async/await.
- User-facing text in plain English with typographic quotes (“ ” ’).
- Colors: navy `#1B2A4A`, highlight yellow `#FFE45C`, error `#B3261E`.

## Testing manually
No automated tests. To check changes:
1. Open `chrome://extensions`, turn on Developer mode, click "Load unpacked" and choose this folder.
2. After editing, click the reload icon on the extension card. Reload any open web pages before testing the context menu or toast.
3. Service worker logs: "Inspect views: service worker" link on the extension card. Popup logs: right-click the popup → Inspect.
