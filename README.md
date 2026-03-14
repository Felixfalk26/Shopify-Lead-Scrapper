# Google Result URL Extractor

A lightweight Chrome extension that extracts **domains** from Google search result pages and builds one deduplicated list—ideal for lead lists (e.g. Shopify stores from queries like `site:myshopify.com "GmbH"`).

- **Domain-only output** — one domain per line, no URLs/paths  
- **Auto-record** — visits to Google result pages (and pagination) automatically add domains to the list  
- **Manual record** — “Record” in the popup adds the current page’s domains  
- **Copy / Download** — paste into your lead engine or save as `.txt`

---

## Features

- **Auto-record on Google result pages** — Domains from the current page are added to the list automatically (with a short delay so results can render). Going to page 2, 3, etc. keeps appending; duplicates are removed.
- **Manual Record** — “Record (add this page)” merges the current page’s domains into the list.
- **Extract this page only** — Preview domains from the current page without saving.
- **Filters** (saved and used for both auto and manual):
  - Only myshopify.com domains  
  - Only visible results  
  - Only organic results (skip ads)
- **Copy** — Copy the full list to the clipboard (one domain per line).
- **Download TXT** — Save the list as plain text.
- **Normalize / De-duplicate** — Clean and dedupe the list in the popup.
- **Clear list** — Start a new run.
- **Badge** — Extension icon shows the current list size.

---

## Installation (Chrome, unpacked)

1. Clone or download this repo.
2. Open Chrome and go to `chrome://extensions/`.
3. Turn on **Developer mode** (top-right).
4. Click **Load unpacked** and select the project folder (the one containing `manifest.json`).

The extension will only run on `https://www.google.com/*` (search result pages).

---

## Usage

1. Run a Google search (e.g. `site:myshopify.com "GmbH"`).
2. **Auto-record:** After ~2 seconds, domains from the page are added. The badge on the icon shows the list size.
3. Go to the next page of results; new domains are added automatically (with dedupe).
4. Open the extension popup to see the full list, copy it, or download as `.txt`.
5. Use **Clear list** when you want to start a new run.

Optional: Uncheck **Auto-record on Google result pages** in the popup if you prefer to add domains only via the **Record** button.

---

## Output format

Plain text, **one domain per line**, no numbering, no JSON, no markdown. Example:

```
cards-x-gmbh.myshopify.com
solaricsgermany.myshopify.com
theralando-shop.myshopify.com
```

---

## Project structure

```
├── manifest.json    # Chrome extension manifest (Manifest V3)
├── background.js    # Service worker: badge count, storage sync
├── content.js       # Runs on Google search pages: extraction + auto-record
├── popup.html       # Popup UI
├── popup.css        # Popup styles
├── popup.js         # Popup logic: load/save list, options, copy, download
└── README.md
```

---

## Permissions

- **tabs** / **activeTab** — Detect current tab and send messages to the content script.
- **storage** — Persist the domain list and options (e.g. filters, auto-record on/off).
- **host_permissions**: `https://www.google.com/*` — Inject the content script on Google search pages.

---

## License

MIT (or your choice). Use and modify as you like.
