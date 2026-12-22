# Bulk Layer Toggle

Open **Window → Extensions → Bulk Layer Toggle** in Adobe Illustrator after restarting the application.

Choose a match mode and type a layer name or pattern. All modes are case-sensitive.

| Mode | Example | Matches |
| --- | --- | --- |
| Exact (default) | `Map*` | Only the literal name `Map*` |
| Wildcard | `Map* ?` | `Map A` or `Map East 2`, excluding `Map East 22` |
| Regex | `^Map [0-9]+$` | `Map 1` or `Map 42` |

Wildcards cover the whole name. Use `*` for zero or more characters and `?` for one. All other characters are literal. For example, `*Label*` finds names containing Label.

Regex uses Illustrator's ExtendScript regular expression engine. Enter the pattern without surrounding slashes or flags. It searches anywhere in the name unless anchored with `^` and `$`. The panel checks syntax as you type. Illustrator may reject newer JavaScript features.

**Show all** (Enter) and **Hide all** apply to every matching layer and sublayer in the active document. Spaces count. Groups and artwork names are ignored.

## Quick picks

Each pick remembers its mode and visibility independently, even when patterns overlap. Existing picks stay in Exact mode. Wildcard and Regex picks show their mode beside the pattern.

- **+ Save** adds a name without touching the document. It starts visible unless the most recent successful action in this panel session was Hide for that name and match mode.
- Click anywhere on the name or eye to hide every match. Click the row with the blank eye column to show every match. The eye represents the pick's setting. Manual changes in Illustrator never reverse the meaning of a click.
- **Show all** and **Hide all** also update a saved pick. Use them to reapply a setting after manual edits or switching documents.
- **×** removes the pick and leaves layers untouched. Names and settings persist across documents and restarts in the panel's local storage.

No document, no matches or a complete failure leaves the pick unchanged. If some changes fail, the panel shows the count and remembers the requested setting for the successful matches. A visible sublayer inside a hidden parent stays obscured. The panel reports this and leaves nonmatching parents and locks alone.

## Build and install

Run `npm run build` with Node.js 22 or newer. The standalone CEP extension is in `dist/io.ecms.ai-bulk-layer-toggle`. There are no runtime package dependencies.

For local development on Windows with unsigned CEP extensions already enabled, link the build once from PowerShell in this checkout.

```powershell
$target = (Resolve-Path "dist\io.ecms.ai-bulk-layer-toggle").Path
$link = Join-Path $env:APPDATA "Adobe\CEP\extensions\io.ecms.ai-bulk-layer-toggle"
New-Item -ItemType Junction -Path $link -Target $target
```

Rebuild after changes and restart Illustrator. Keep the checkout in place while linked. The build is unsigned.

## Verification

Run `npm ci`, `npx playwright install chromium` and `npm test`. Tests run the panel in Chromium with a simulated CEP bridge and execute the host code against mock Illustrator layers.

For a host smoke test run `tests/smoke.jsx` from **File → Scripts → Other Script** in Illustrator. It creates and closes its own temporary document and throws on failure. For a full panel check, create two layers named Labels, hide one, save Labels and click the quick pick twice. Both should hide together and then show together. Restart Illustrator and check that the pick and eye persist.
