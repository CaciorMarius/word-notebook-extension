# Word Notebook (Chrome / Edge extension)

Save words from any web page with a right-click. Each word is shown with its phonetics,
a pronunciation you can play, and its definitions.

## Install (developer mode)
1. Open chrome://extensions (or edge://extensions).
2. Turn on "Developer mode" (top right).
3. Click "Load unpacked" and choose the word-notebook-extension folder.
4. Pin the extension from the puzzle-piece menu so you can see it in the toolbar.

## Use
- Double-click a word (or select a short phrase), right-click, choose "Save "word" to Vocabulary".
- A small note in the bottom-right corner confirms the save.
- Click the toolbar icon to see your saved words. Click 🔊 to hear a word, ✕ to remove it.
- Click "Open full list ↗" in the popup to see all words in a browser tab, sorted by date or alphabetically.

## Data
- Definitions, phonetics and audio come from https://dictionaryapi.dev (free, English only).
  Only the word itself is sent to look it up.
- Words are stored locally in the browser with chrome.storage.local.
