# Word Notebook — notes for Claude

Chrome/Edge extension (Manifest V3). Right-click a selected word on any page to save it with
its definition, phonetics, audio, example, translation and the sentence it was found in.
Plain JavaScript, HTML and CSS. No build step, no npm, no dependencies, no tests.

## Files
- `manifest.json`: permissions (`contextMenus`, `storage`, `activeTab`, `scripting`) and the two allowed API hosts.
- `lib.js`: shared `WN` module (an IIFE that defines a global). Storage, `cleanWord`, API fetches, `saveWord`.
  Loaded by the service worker via `importScripts("lib.js")` and by the popup via a `<script>` tag.
- `background.js`: service worker. Context menu, save flow, badge, and the functions it injects into pages.
- `popup.html` / `popup.js` / `popup.css`: toolbar popup (list, search, filters, flashcards, export, settings).

## Key rules and gotchas
- **`lib.js` must work in both contexts** (service worker and popup page). No DOM and no `window` in it,
  and no ES module syntax (`importScripts` can't load modules).
- **Injected functions** (`readContext`, `showToast` in `background.js`) are serialized and run inside
  the web page through `chrome.scripting.executeScript({ func })`. They can't use closures, `WN`, or
  anything else outside themselves. Pass data only through `args`.
- The toast lives in a **Shadow DOM** host with `all:initial` so page CSS can't change it. Keep it that way.
- **Storage is the source of truth.** Popup actions write to `chrome.storage.local` and the
  `chrome.storage.onChanged` listener redraws the list. Don't also redraw by hand after a write.
- Always read fresh data (`WN.getWords()`) before you change it, then write the whole array back.
  `saveWord` runs saves one at a time through a promise queue and checks for duplicates again before
  it writes. Keep both.
- **Escape all user and API text** with `esc()` before it goes into `innerHTML` in the popup.
  Use `textContent` in injected code.
- New network hosts need a matching entry in `host_permissions` in `manifest.json`.
- Pages like `chrome://`, the Web Store and the PDF viewer can't run injected code. Every
  `executeScript` call must catch errors, and saving must still work without context or toast.

## Data model (`chrome.storage.local`)
- `words`: array of
  `{ id, word, phonetic, audio, partOfSpeech, definition, example, translation, translationLang,
  context, sourceTitle, sourceUrl, learned, added }`. `added` is a ms timestamp; `id` is a random base36 string.
- `settings`: `{ targetLang }`. Default `"ro"`. `"en"` means no translation.
  The language list is `WN.LANGUAGES`.
- When you add fields, make the code handle old records that don't have them (users already have saved data).

## External APIs (free, no keys)
- Dictionary: `https://api.dictionaryapi.dev/api/v2/entries/en/<word>` (English only, returns 404 when not found).
- Translation: `https://api.mymemory.translated.net/get?q=<word>&langpair=en|<lang>` (daily limit; warning
  text can come back in `translatedText` and gets filtered out).

## Style
- 2-space indent, double quotes, semicolons, `const`/`let`, async/await.
- Short helpers: `$ = id => document.getElementById(id)` in the popup.
- User-facing text in plain English with typographic quotes (“ ” ’).
- Colors: navy `#1B2A4A`, highlight yellow `#FFE45C`, error `#B3261E`.

## Testing manually
No automated tests. To check changes:
1. Open `chrome://extensions`, turn on Developer mode, click "Load unpacked" and choose this folder.
2. After editing, click the reload icon on the extension card. Reload any open web pages before testing the context menu or toasts.
3. Service worker logs: "Inspect views: service worker" link on the extension card. Popup logs: right-click the popup → Inspect.
