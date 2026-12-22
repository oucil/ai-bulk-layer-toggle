# Bulk Layer Toggle

Open **Window → Extensions → Bulk Layer Toggle** in Adobe Illustrator after restarting the application.

Drag the panel edge to give quick picks more space. The default size is 300 × 540 pixels. The list grows with the panel and scrolls independently of the controls. If a dock limits the available space, drag the panel tab out of the dock to resize it separately.

Choose a match mode and type a layer name or pattern. All modes are case-sensitive.

| Mode | Example | Matches |
| --- | --- | --- |
| Exact (default) | `Map*` | Only the literal name `Map*` |
| Wildcard | `Map* ?` | `Map A` or `Map East 2`, excluding `Map East 22` |
| Regex | `^Map [0-9]+$` | `Map 1` or `Map 42` |

Wildcards cover the whole name. Use `*` for zero or more characters and `?` for one. All other characters are literal. For example, `*Label*` finds names containing Label.

Regex uses Illustrator's ExtendScript regular expression engine. Enter the pattern without surrounding slashes or flags. It searches anywhere in the name unless anchored with `^` and `$`. The panel checks syntax as you type. Illustrator may reject newer JavaScript features.

**Show all** (Enter), **Hide all**, **Lock all** and **Unlock all** apply to every matching layer and sublayer in the active document. Spaces count. Groups and artwork names are ignored.

## Quick picks

Choose **User** or **Project** in the Quick picks header before clicking **+ Save**. The selected tab controls which list you see and update. The same pattern can exist in both lists with separate visibility and lock settings. Layer actions always affect only the active document.

- **User** is the default. Existing picks stay in the panel’s local storage on this computer and are available across documents.
- **Project** stores picks in the active Illustrator document’s XMP metadata. The list refreshes when switching documents. You can add picks to an untitled document. Save the document as an Illustrator file to keep changes, including toggles and removals. The picks travel with the file and are visible to anyone using the plugin. Stripping metadata can remove them.

Each pick remembers its match mode, visibility and lock independently, even when patterns overlap. Older picks keep their mode and visibility and start unlocked. Wildcard and Regex picks show their mode beside the pattern.

- **+ Save** adds a name without changing layers. Picks start visible and unlocked. Each setting inherits the last successful action for that control if the name and match mode match.
- Click anywhere on the name or eye to hide every match. Click the row with the blank eye column to show every match. The eye represents the pick's setting. Manual changes in Illustrator never reverse the meaning of a click.
- Click the open padlock to lock every match or the closed padlock to unlock every match. Visibility stays unchanged. Clicking the eye or name leaves locks unchanged.
- The four bulk actions also update the corresponding setting on a saved pick. Use them to reapply a setting after manual edits or switching documents.
- **×** removes the pick and leaves layers untouched.

No document, no matches or a complete failure leaves the pick unchanged. If some changes fail, the panel shows the count and remembers the requested setting for the successful matches. A visible sublayer inside a hidden parent stays obscured. Likewise, an unlocked sublayer inside a locked parent can remain uneditable. The panel reports these restrictions and leaves nonmatching parents alone.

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

For a host smoke test run `tests/smoke.jsx` from **File → Scripts → Other Script** in Illustrator. It creates and closes its own temporary document and throws on failure. Run `tests/project.jsx` the same way to check metadata persistence using a temporary .ai file that the test saves, reopens and deletes. For a full panel check, create two layers named Labels, hide one, save Labels and click the quick pick twice. Both should hide together and then show together. Click the padlock to lock both layers. Restart Illustrator and check that the pick, eye and lock persist.
