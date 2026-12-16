# DENIS QA — Progressive Web App

**V2.01** — Belly resistance tab (0–15 for 10 fish: average, median, std). Freezing and size allocation hidden. Lot ID: producer, fish type, product type, boat, artisanal/industrial, quantity — choices as buttons. Inspection: fish temperature at start; after Finish count, photo of the arranged block + extra pictures with comments. Size specs are weight only (Sardine cut ranges, Mackerel 120–450 g).

**V2.00** — New **Inspection** tab (fresh or defrost): defect count and weight distribution in one pass (species left, keypad right, good/defect bubbles below; after N weighed fish (default 30) counting only; optional weight per category; defrosted weight at the end). Parasites, histamine and the old Distribution / Online QC / Defrost tabs are switched off (`FEATURES` in `js/core.js`); old data still shows in reports.

**V1.01** — Container loading inspection is switched off for now (`FEATURES.cli` in `js/core.js`; `js/cli.js` is kept for later). Thawing is now called Defrost. All date and time fields use an Android-style clock picker that opens on the current time.

This app was built from the two Justinmind prototypes, `project_App_mockup_version_23.vp` and `Account_management_prototype_version_4.vp`. It is plain HTML, CSS and JavaScript, so there is no build step and nothing extra to install.

## Single-file version

`DENIS_QA.html` is the whole app in **one HTML file**: styles, scripts, logo and icons are all inside. You can:
- open it directly in Chrome or Edge on a computer, with no server and no internet;
- put it in an Android WebView project as `app/src/main/assets/index.html` (same wrapper as the container inspection APK);
- host it anywhere as a single page.

Rebuild it after any change with `python3 tools/build_single.py . DENIS_QA.html`. The single file does not register the offline service worker (it does not need one). To install it as a home-screen app on a phone, host it over HTTPS, or use the multi-file version below.

## Deploy

The app needs an **HTTPS** web host. That is what makes it installable and lets it work offline. Copy the whole folder to any static host:

- **Netlify / Cloudflare Pages:** drag and drop the folder.
- **GitHub Pages:** push the folder to a repository and enable Pages.
- **Company web server** (IIS, nginx, Apache): copy the files to any folder.

To test locally, run `python3 -m http.server 8080` in this folder, then open http://localhost:8080.

## Install on a phone

- **Android (Chrome):** open the link, then tap ⋮ → *Install app*.
- **iPhone (Safari):** tap Share → *Add to Home Screen*.

Once installed, the app opens full screen and works without a network connection. After you publish an update, raise `VERSION` in `sw.js` so phones pick up the new files.

## First start

1. On the first start on a device, the app asks you to create the **administrator** account.
2. The administrator creates users in **Account management**. Each new user gets a temporary password and an invitation text containing the app link. The user must choose their own password at first sign-in.
3. Access rights are set per section, with read and write. The sections are: New lot, Lot status, Thawing inspection, Lot summary, Allocation, Weight calibration, Cold chain storage, Container loading inspection, Validation status, Inspection summary and CICL report.
4. **Online specs** are edited by administrators. They drive the orange and red flags in Online QC, Defrost, Distribution, Freezing and Cold chain storage.

## Where the data is stored

All data is stored **on the device**, in the browser's IndexedDB. Photos are compressed to about 1280 px.
- Use *⋮ → Export backup* to save a JSON copy. *Import backup* loads it on another device.
- CSV exports are available from Lot summary, Inspection summary and Cold chain storage.
- Lot reports and CICL reports are printable, and can be saved as PDF from the browser's print dialog.

**Limitation:** there is no shared server yet. Two phones do not see each other's lots, and users created on one device exist only on that device. To share data across a team, the next step is to add a small backend (for example Supabase, Firebase or your own API) and sync the IndexedDB stores (`users`, `lots`, `inspections`, `cold`, `meta`). All reads and writes go through the `DB` object in `js/core.js`, so the sync only needs to be added there.

## Files

| File | Content |
|---|---|
| `index.html`, `app.css` | App shell and styles (Roboto, DENIS blue) |
| `manifest.webmanifest`, `sw.js` | PWA install data and offline cache |
| `js/core.js` | Storage, routing, forms, dialogs, authentication, default specs |
| `js/qc.js` | Quality control: Lot ID, fish assessment, parasite, distribution, online QC, freezing, thawing, size allocation & status, lot summary, lot report, online specs |
| `js/cold.js` | Cold chain storage |
| `js/cli.js` | Container loading inspection (switched off in V1.01, not loaded) |
| `js/picker.js` | Android-style date & time picker |
| `js/reports.js` | Visual reports: lot dashboard (scorecard, Pareto, trends, producers), visual lot report |
| `js/admin.js` | Account management web pages (users, access, online specs) |
| `js/main.js` | First start, login, password, home, backup, demo data |
| `assets/` | Logo, icons taken from the prototype, fonts |

## Prototype screen → app

| Justinmind screen | App |
|---|---|
| LOG IN | Login, plus forced password change after a temporary password |
| DENIS GROUP | Home |
| QUALITY CONTROL MENU | Quality control → New lot / QC summary / Online specs |
| LOT ID, FISH ASSESSMENT, PARASITE, DISTRIBUTION, ONLINE QC, FREEZING, THAWING | Lot workspace with the 7-tab bottom bar |
| SIZE ALLOCATION & STATUS | ⋮ → Lot status |
| LOT SUMMARY | QC summary table and printable lot report |
| COLD CHAIN STORAGE | Cold chain storage |
| CONTAINER LOADING INSP, MENU, GENERAL INFORMATION, CONTAINER CHECKING, THERMORECORDER, LOADING PLAN, BUNDLE, LOOSE, VALIDATION | Container loading inspection wizard (pages 1–5) |
| INSPECTION SUMMARY | Inspection summary and CICL report |
| Account management, screens 1–3 | Account management (Welcome, users table, user form, online specs) |

## V3.00 — New phone-first design
- Clean white app bar, line icons, Maison Denis blue (#2567CF) and the ĐENIS wordmark.
- Large 52 px controls, bottom-docked primary action, thumb-reach tab bar.
- Home: greeting, continue-where-you-left-off card, module cards.
- Inspection count is full screen (tab bar hidden); defect tiles with code, name and count.
- Lot ID: lot number and date now inside the Lot card.

## V3.01
- Inspection: the separate Next fish button is gone; the green Next key on the keypad records the fish. "Edit last" moved under the species list.

## V3.02
- Cut-fish defects (OC, GC, FwG, T, T<1) removed from inspection and online specs (FEATURES.cutDefects=false brings them back).
- Oxidation (O2) added to fresh inspections.
- Defect tiles show the fish drawings again.

## V3.03
- Belly resistance chart is now a histogram: X = resistance value 0–15, Y = number of fish (app and lot report).

## V3.04
- No sign-in for now (FEATURES.login=false): the app opens straight on Home. Menu > Inspector name sets the name on records. Set login to true to bring back users and passwords.

## V3.05
- Photos: Camera button (opens the camera directly) + Library button, everywhere.
- Cold storage: producer, cold store ID, location (no storage name); full-screen entry saved as you type; temperatures with a ready minus sign.
- Inspection results condensed: 4 key tiles, defects found only, size-zone tool (two cursors or tap a grade -> % of fish in the zone).
- Lot summary rebuilt: filter chips, 4 key tiles, top 5 defects, one card per lot, producers table.
- Lot report reduced to essentials (key figures, inspections, assessment, belly, comments). Duplicate / delete lot moved to the lot More menu.

## V3.06
- All photos stored at VGA (640x480, 480x640 portrait).
- Fish types: Sardine, Mackerel, Indian mackerel (uses the mackerel weight spec).

## V3.07
- Automatic sending of the lot data (JSON) when the lot status is set: POST to a cloud web-app URL (Google Apps Script code for a Drive folder included; offline queue), then the share sheet (WhatsApp, Drive, e-mail). Home > Automatic sending. Also lot More > Send lot data.

## V3.08 (was V3.07.1)
- The file shared to WhatsApp always holds the complete lot (full record + readable summary) and every picture (stored once in "photos", referenced as photo:N).
- Lot summary ⋮ > Send these lots: one JSON with all filtered lots and pictures.

## V3.09
- Every open text field (except lot numbers, comments, names and passwords) remembers previous entries and proposes the last 6 as buttons under the field. Producers are shared between lots and cold storage. Learns from existing data on first start.

## V3.10
- Online specs: cold chain storage max fish temperature (-18 °C) and drip loss only; one border value per defect (HG/T column, reefer min temperature, net thawed and guts removed).
- Inspection results: stacked size distribution of the target fish (good fish green at the bottom, defects above), step 1-50 g, axis from lightest to heaviest fish, with the zone cursors and grade buttons.
- Target fish follows the Lot ID fish type; for a mackerel lot the 1st other species is sardine.
- Count screen: weight ribbon removed; last 2 fish shown under Foreign matter (tap to correct), small "edit last"; icons on other species and foreign matter.

## V4.00 — calculation sheet
- Criteria OK, HD, BB, LBB, S, O2, LD, M, BRK, FB, OS, FM with the sheet icons, descriptions, rejection values (% unusable) and border values; default drip loss 3% and default extra weight 3% in online specs.
- Inputs per inspection: IW, NW (fresh), FW and NTW (defrost, or optional drip test on fresh), weights per criterion in kg.
- Calculation (js/calc.js): % pc/pc when only pieces are counted, % w/w on NW (fresh) or NTW (defrost) when every criterion with fish is weighed. Unusable = sum share x rejection value; usable = 1 - unusable; DL = 1 - NTW/FW or default; extra weight = NW/IW - 1 (fresh), NTW/IW - 1 (defrost) or default; recovery = usable x (1 - DL) x (1 + extra). Pre-classified rejected above a border value. Verified against the sheet example (95.00 / 93.65 / 97.13 / 95.68 %).
- Size distribution can be skipped or set to 10-100 fish at start, and changed during the count.
- Count screen fits one phone page: single header, criteria tiles coloured by rejection value (deep red = 100%).

## V4.01
- IW is no longer typed in the inspection: it comes from Lot ID (invoiced weight/unit ÷ blocks per unit, e.g. 20 kg carton with 2 blocks = 10 kg/block) × blocks inspected (1-4, chosen at start).

## V4.02
- Recurrent values as buttons for text and number fields (invoiced weight/unit with built-in 10/12/12.5/15/20 kg, units, fish temperature, NW/FW/NTW, cold room temperatures, producers, boats, cold store, location, other species, foreign matter types). Custom buttons: long press -> red "Delete?" -> tap to delete. Built-in buttons (dashed) stay.
- Other species and foreign matter type chosen with buttons instead of drop-down lists.

## V4.03
- Count screen rebuilt on one aligned grid (same 10 px edges, same gaps), max 480 px wide on tablets.
- Criteria tiles: light tint + crisp border by rejection value (green OK, yellow <15%, orange <60%, rose-red 100%); selected tile solid with white drawing.
- Criterion icons from the calculation sheet normalised to one 200x80 canvas (same fish length, bottom-aligned).
- Records button: list of every fish (newest first, filters All / Defects / Weighed / Other species / Foreign matter); tap to change species, criterion (buttons with icons) or weight, or delete.

## V4.04
- Block photo: guided camera in landscape (full screen, tries to lock landscape) with a watermark: good fish zone on the left, discrepancy zones on the right, one slot per category found in the count (with its number). Photo saved VGA 640x480 landscape with a caption strip (lot, type, date, good/total). Library fallback when the camera is not available.

## V4.05
- Lot report condensed: key tiles, consolidated defects (w/w reference + pc/pc, weighted by sample mass) as a composition bar and one-line bullet bars against the border value, coloured over / close / under border (or impact on usable when no border); inspections as compact rows; one size distribution for all inspections; assessment as score chips + feed 100% stacked bar; belly in one line + histogram; photos strip. Time-temperature chain removed.

## V4.06
- Lot report defects as an unusable-fish Pareto (points of usable lost per criterion, cumulative %, border status ▲/◆).
- Belly resistance named BR / Belly resistance everywhere (tab, tiles, summary).

## V4.07
- BR zones in online specs (weak <4, OK 4-7, good 7-10, excellent >=10, editable); BR grid, fish strip, histogram, zone bar and report coloured by zone; last BR button is ">= 15".
- "WR weight specs per cut type"; product type buttons WR / HG / HGT (older lots converted); boat and fishing marked optional.
- PDF (A4): one page with all inspection info, vector charts, up to 4 photos (VGA JPEG q0.6), JSON attached inside the PDF (no picture data in it), compressed streams - about 20-150 kB. Lot report "PDF (A4)" and lot More > PDF report.

## V4.08
- Block photo camera: 4:3 preview = saved picture; good fish / discrepancies zones; one tag per category found (GOOD, HD, BB..., OS, FM with counts) listed on the right, dragged onto its pile (drag back out to remove); tags are written on the photo and saved as blockTags (relative x/y) in the data.

## V4.09
- Block photo tags always start in the list (no reuse of the previous positions).
- Defrost final step: NTW in a large highlighted box (amber "to fill in", green when recorded); Finish asks for confirmation if NTW is empty.

## V4.10
- Fix: start sheet of an inspection failed to open in V4.09.
- App version shown as V#.## (About, home, PDF footer, JSON) and in the file names.

### Version numbering
V#.## = major . build (+0.01 per delivered build). History: V1.00–V1.05 (Justinmind conversion), V2.00–V2.01 (inspection tab, belly resistance), V3.00–V3.10 (phone-first redesign … size distribution), V4.00–V4.10 (calculation sheet … NTW step).

## V4.11
- Fix: block photo camera no longer needs the phone turned sideways (works with rotation lock on). Portrait: 4:3 picture on top, tags in a 3-column grid, shutter at the bottom; landscape: tags on the right. No fullscreen / orientation lock.

## V4.12
- Fix: camera screen showed unstyled buttons with no image when the phone still had an older app.css cached. The camera now carries its own styles; the service worker downloads fresh files on each new version (no browser cache). "Starting camera..." / "No camera image" message in the picture area. Landscape: close at top-left, shutter above Library.

## V4.13
- Shared file names (PDF, JSON, JSON inside the PDF): YYYY-MM-DD_plant_lot number_status (production date, producer/plant, lot number, In-progress / Accepted / Conditional / Rejected).

## v4.14
- Inspector signature on the lot status page (finger signature, name and time added automatically); shown in the lot report and the PDF. QC inspector / QA manager lines removed.
- Lot report: when the lot has no status yet, a floating decision bar (Accepted / Cond. accepted / Rejected) sets the status and opens the lot status page.
- Bigger pictures: main block photo full width in the report; in the PDF a large block photo (up to 283x212 pt) with the other photos, comments and signature beside it, still one A4 page.

## v4.15
- Lot decision bar now stays fixed at the bottom while scrolling the lot report (attached to the page, inline styles).
- Non-conformance: Yes = red, No = green.
- Signature: smooth continuous drawing with the finger; the page no longer scrolls while signing (touch-action none, touchmove blocked, coalesced points); inline styles.

## v4.16
- Lot info: number of units, inspection temperature and net weights are one-time inputs (no history buttons).
- New discrepancy Small (XS): fish below the lot's weight range, rejection value 0, small-fish icon.
- Section order: Lot, Inspection, BR, Visual assessment.
- Signature seals the decision: any change of decision or QC data makes it outdated (new signature needed, history on the report); the JSON send window opens when the signature is completed.
- Non-conformance: multi-select categories (Cold chain, Fish quality, Fish weight, Fish length, Mixed species of interest, Parasitism…); By-pass FIFO only when Non-conformance = Yes.
- Inspection: fish to weigh = Skip / 10 / 30 / 50 / 100 / All (still adjustable with ⚖); block camera with flash (torch) toggle and Skip; weights per criterion can be skipped; fresh frozen-sample drip test removed.
- Comments: camera and gallery buttons fixed in the pop-up.
- Lot report: decision block inline (not fixed), lot menu bar at the bottom, "Quality performance" bar (good / usable / unusable discrepancies), Pareto by share % (weight, else pieces) with red frame above border value, radar for the visual assessment, every picture of the lot with a caption (fat content photo labelled).
- Size distribution: Pcs / Weight % toggle, step presets 1, 5, 10, 25, 50, 100 g.
- PDF updated with the same visuals.

## v4.17
- Size distribution step: slider (cursor) gliding over the preset steps 1, 5, 10, 25, 50, 100 g, no buttons.

## v4.18
- Step cursor: round stops on the track (1, 5, 10, 25, 50, 100 g), glide to snap.
- Lot status: producer alpha code removed; grading as buttons (P A B C D E) with an "Other grading" input.
- Lot ID: unloading place in Boat & fishing (with remembered values); Boat & fishing and Quantity closed when the page opens.

## v4.19
- Lot report: the lot decision box stays on screen under the top bar while scrolling; choosing a decision removes it and opens the lot status page.

## v4.20
- Size distribution in Weight %: the zone result, good share and below/above are in weight/weight (sum of fish weights in the zone / total weight).
- Count zone in pcs/kg (min-max, remembered on the phone): dashed purple band on the chart and below min / within / above max shares (pieces or weight), with the lot average pcs/kg.

## v4.21
- index.html: script/style version labels and title follow the app version (tools/set_version.py sets core.js, sw.js and index.html together).
- Section order Lot → Inspection → BR → Visual: each section ends with a "Next" button to the following one, Visual leads to the lot report.
- Wait window with a % bar when opening the lot report, the lot status, the lot summary or building the PDF (and any screen taking more than 0.3 s).
- Data audit before any decision: missing sections (Update → jumps there, or By-pass) and odd data (IW/NW/FW/NTW more than 20% apart, fish weights outside the distribution) to review or mark checked. The audit is recorded on the lot report and the PDF.
- Visual assessment photo with a layout guide (butterfly cut left, section cut right), no more overlap with the camera buttons; new feed photo. Both in the report and PDF with captions.
- Count screen: criteria start bottom-right with OK, then LD, XS, LBB, BB… leftwards and upwards; tapping a criterion selects it, the green Next on the keypad records (with a press bounce); count-only mode has a big Next (+1) and a Remove input button instead of the minus badges; voice dictation of the weights (microphone button, say the grams, say "delete" to undo).
- Size distribution: the top-left label now reads "highest bar …".

## v4.22
- Count-only mode: the big Next fills the lower part of the right panel, right above the criterion buttons (thumb zone); Remove input and Weigh 10 more above it.

## v4.23
- Count screen weight line: wider species/criterion label (2 lines), compact weight box, "g" after it, microphone at the right on the same line.

## v4.24
- Voice input made visible: digits heard appear greyed in the weight box while speaking, the confirmed weight is shown highlighted (amber) for ~0.75 s, then recorded; the Records box strobes yellow with the new fish (also after a keypad Next).

## v4.25
- Voice input faster: weight shown 0.15 s then recorded, Records box single 0.2 s flash.
- Voice for criteria: "good 72", "oxidised 68", "light broken belly 70"; count only: "good", "3 good", "soft"; "delete" undoes the last fish. Microphone available in weighing and count-only modes.
- Criterion tiles larger (4 per row) with the full criterion name.
- Voice for BR ("7", "12", "15 plus" / "above 15" = 15+) and for feed ("small", "3 large", "extra large").

## v4.26
- Wait window painted at once (no fade-in, two frames before the heavy work), with a step after saving, so the lot report / status no longer look frozen before the bar appears.
- Voice acts while you speak: each criterion/weight already followed by another word is recorded immediately; the last one waits for the next word or the end of the phrase. Shorter on-screen steps.
- Heard weight preview no longer italic/truncated, stays visible while the screen updates.

## v4.27
- Lot report / Lot status (More menu) and the decision buttons open the wait window in the same tap; every button shows a pressed state on touch-down.
- Signature box touch blocking scoped to the box only (a page-wide blocking touch listener slowed taps everywhere).
- Microphone switches itself off after 30 s without speech and when the screen turns off or the app is left, so the phone can sleep.

## v4.28
- Photo before inspection: new first step of each inspection (block/carton as received), skippable; in the report and PDF.
- Acknowledgment on every fish: vibration + short beep (beep also on iPhone); distinct sounds for count +1, undo, error and "weighing done". Beep can be switched off in Settings.
- Lot: new fields Size, Grade and Comment (Lot section), shown on the report and PDF.
- Screen stays on while the app is open (Wake Lock), switchable in Settings.
- Voice made more reliable: fresh recogniser on each restart, watchdog for a microphone that did not start, amber mic while (re)starting / red while listening, Android duplicate results filtered, on-device recognition used when the phone offers it, criterion words given as hints, auto-off after 2 min of silence.
- Size distribution: percentages with 1 decimal; tap a bar to see its pieces, % pieces, % weight and criteria.

## v4.29
- Lot Size: free field; every new entry becomes a button (the selected one highlighted), hold a button to delete it. Grade as buttons P, A, B, C, -.

## v4.30
- Voice input language chosen in Settings (phone language, English, Français, Bahasa Melayu, Malayalam). Malayalam: number words and digits, criteria and feed words (native and as English terms are transcribed in Malayalam script), "delete", "plus"; numbers 0–100 as words (also fused forms like എഴുപത്തിരണ്ട് = 72) or digits (also Malayalam digits).
