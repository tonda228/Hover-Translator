# Hover Translator

Translate words and sentences on web pages, in video subtitles, and in PDFs. Save a translation as a flashcard without leaving the page, then export a folder to Quizlet, Anki, Google Sheets, or CSV.

## Install

Download and extract the repository or clone it with Git. Both browser versions include PDF.js and run without a build step.

### Chrome and Edge

1. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge.
2. Enable **Developer mode** and click **Load unpacked**.
3. Choose the [Hover](Hover/) directory containing `manifest.json`.
4. Refresh any pages you already had open.

To update, replace the files in the same directory, click **Reload** on the extensions page, and refresh your tabs. Export your cards before uninstalling the extension.

### Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on** and select [Hover-Firefox/manifest.json](Hover-Firefox/manifest.json).
3. Allow site access if prompted. Repeat the temporary installation after restarting Firefox.

## Translate

Open the Hover menu and choose **Translate into**. The default is Russian. Hover over a word for 0.45 seconds to see its translation. You can change the delay or enable **Hold Alt to translate instantly** to send requests only while holding Alt.

| Action | Standard mode | Alt mode |
| --- | --- | --- |
| Translate a word or selection | Hover | Alt + hover |
| Translate the surrounding sentence | Shift + hover | Alt + Shift + hover |
| Translate the sentence with Gemini | Ctrl + Shift + hover | Alt + Ctrl + Shift + hover |
| Save the visible translation | F2 or **Save card** | Hold Alt and press F2 or click **Save card** |
| Hide the translation | Esc | Release Alt or press Esc |

You can press or release Shift while the pointer stays on a word. Alt mode skips the hover delay. The translator still needs time to respond.

### Translation services

- **Google Translate** detects the source language automatically. It is the default translator.
- **MyMemory** requires a source language. Select it under **Translator**, click **Allow access to MyMemory** if prompted, and set **Translate from**.
- **Gemini 3.1 Flash-Lite** is optional. Use it for sentences with idioms, slang, or informal spelling.

Hover accepts up to 500 characters per request. MyMemory also limits requests to 500 bytes, so some selections need to be shorter. If a provider limits requests, wait before trying again.

### Set up Gemini

1. Create a key in [Google AI Studio](https://aistudio.google.com/apikey). Check your project's billing settings and quota before use.
2. Open **AI Settings**, enter the key, and click **Test & save**.
3. Allow access to the Gemini API. The test sends “Good morning!” to Google and uses one request. The first successful test enables the Gemini shortcut.

**Remove key** deletes the local copy. To revoke the key, also delete it in Google AI Studio.

## Video subtitles

Enable captions in the player and turn on **Translate subtitles** in Hover. On YouTube and other supported players, point at the caption text. For native HTML5 subtitle tracks, hover over the lower third of the video. Move the pointer to translate the next line.

Hover translates the current caption as a whole. It cannot read subtitles embedded in video frames or drawn on a canvas. Some players hide their captions or cover the tooltip in full-screen mode.

## PDF reader

Choose **Open PDF** in the Hover menu. Drop a file into the reader, click **Choose a PDF**, or use **Open URL** with a direct HTTPS link. If the site blocks the request or requires sign-in, download the file and open it locally.

Use the left and right arrow keys to change pages. The reader shares the translation shortcuts, provider settings, and active flashcard folder with web pages. Sentence detection follows the PDF text order within a single page. Scanned pages require a text layer. Hover does not perform OCR.

## Flashcards and export

Choose **Save cards to** in the popup. Press F2 or click **Save card** on a translation to save both the original and the translation. Open **My cards** to create folders, search, edit, or move cards. Selecting a folder changes the active folder across tabs.

Open **Accounts & export** and select a folder. Exports include every card in that folder, even when a search filter is active.

| Destination | Steps |
| --- | --- |
| Quizlet | Sign in, click **Preview in Quizlet**, check the card count, then click **Import**. Review visibility before publishing. |
| Anki Desktop | Click **Download Anki file**, then choose **File → Import** in Anki. |
| Google Sheets | Click **Copy for Sheets** and paste into the first cell of a blank sheet. |
| CSV | Click **Download CSV** for each folder you want to back up. |

If Quizlet shows an empty editor, click **Copy only** in Hover. In Quizlet, choose **Import**, paste the text, and select **Tab** between fields and **New Line** between cards.

## Privacy and storage

- Hover sends the word, selection, sentence, or caption being translated to the chosen provider. Automatic hover can send text without a click. Use Alt mode on sensitive pages.
- Local PDFs are rendered on your device. Translation requests send the relevant text fragment to the provider.
- Settings and cards stay in the browser profile. The background process caches up to 250 translations in memory. Cards do not sync automatically with external accounts.
- The Gemini key is stored locally in the extension's IndexedDB without additional encryption. Keep it out of source files. Google may use free-tier inputs and outputs to improve its products.
- Quizlet preview transfers the selected folder to the Quizlet editor. Hover does not publish sets or collect sign-in credentials.

## Project layout

- [Hover](Hover/) contains the Chromium extension.
- [Hover-Firefox](Hover-Firefox/) contains the Firefox extension.
- Both directories bundle PDF.js 6.5.438 with its [license](Hover/pdfjs/LICENSE), fonts, and character maps.

Keep shared changes in both directories and preserve the browser-specific background settings in each manifest.
