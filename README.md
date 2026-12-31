# DocDesk

Make business documents on your own letterhead: offer letters, contracts, product information and letters. Set up a letterhead once for each company, add the content, and download a print-ready PDF.

## Put it on a Windows PC

1. On this page, press the green **Code** button, then **Download ZIP**.
2. Right-click the ZIP and choose **Extract All**.
3. Open the new folder and double-click **Install DocDesk**.
   Windows may say "Windows protected your PC", because the file came from the internet. Press **More info**, then **Run anyway**.
4. Double-click the **DocDesk** icon on your Desktop.

To update, do the same steps again. Your documents stay.

DocDesk opens in its own window using Microsoft Edge, which is already on Windows 10 and 11. It works without internet, except for the Claude features.

You can also open `app/index.html` in Chrome or Edge without installing. That copy keeps its own separate documents.

## What it does

| Part | What you can do |
|---|---|
| Letterhead | Add a logo and contact details. Pick one of six layouts, then drag, resize and recolour each part. Undo and redo. One letterhead per company. |
| Logo clean-up | Cuts off empty edges. Can make a plain background see-through. |
| Content | Type or paste text (Word, Google Docs and AI chat text keep their headings, bold, lists and tables), or put the letterhead on an existing PDF. |
| Blanks | Write `{{candidate_name}}` in the text and DocDesk asks you for it each time. |
| Pages | US Letter or A4. Letterhead on every page or the first page only. Footer and page numbers if you want them. |
| Templates | Save any document as a starting point for the next one. |
| Claude (optional) | Writes or changes text, tidies a letterhead, or copies the layout from a picture. You see before and after, and nothing changes until you press Keep it. |

## Where your work is kept

On your PC only, in `%LOCALAPPDATA%\DocDesk\data`. Deleting that folder deletes your documents.

Make backups: **Backup and settings**, then pick a folder. One backup file holds every letterhead, document and template. If the folder is in OneDrive or Google Drive, you also have a copy away from your PC.

## Using Claude

Open **Backup and settings** and add an API key from the [Claude Console](https://platform.claude.com/settings/keys). It is charged separately from a Claude subscription. The key is stored on your PC, is sent only to Anthropic, and is never put in a backup. Never put a key in this repository.

When you press a Claude button, DocDesk sends your request, the document text and your company details. Values you typed into the blanks are not sent.

## Good to know

- The contract template is only a starting point. Have a lawyer check it.
- Words inside an uploaded PDF cannot be edited. To edit them, paste the text instead.
- The built-in fonts cover English and European languages. Tamil, Hindi and other scripts cannot be printed yet, and DocDesk warns you if your text has them.

## For developers

Plain HTML, CSS and JavaScript, with no build step. `app/` is the whole program.

| File | Job |
|---|---|
| `js/letterhead.js` | Layout model, presets, and drawing for screen and PDF |
| `js/content.js` | Cleans pasted text, handles blanks, turns text into PDF content |
| `js/pdf.js` | Builds PDFs, places uploaded PDFs under the letterhead, draws the preview |
| `js/ai.js` | Claude requests and prompts |
| `js/store.js` | Saving, backup and restore |
| `js/view-*.js`, `js/app.js` | Screens |

Test: `pip install playwright pypdf reportlab`, then `python tests/smoke.py`. It needs Chrome.

Libraries: [pdfmake](https://github.com/bpampuch/pdfmake) 0.2.10, [pdf-lib](https://github.com/Hopding/pdf-lib) 1.17.1, [PDF.js](https://github.com/mozilla/pdf.js) 3.11.174, [DOMPurify](https://github.com/cure53/DOMPurify) 3.5.2. Their licences and the font licence are in `licenses/`.
