# POps – Patte Operations Platform

The approved POps demo screens (all modules, installable Ranger PWA, paper-style forms and documents, vessel log, real maps) running on a real backend. No demo or sample content: every list starts empty and is filled by real users.

## Run locally
    export POPS_ADMIN_EMAIL=you@patteconservation.org POPS_ADMIN_PASSWORD='choose-a-long-one'
    bash web/build.sh            # builds web/dist (bash + node only)
    node --no-warnings server/index.js   # http://localhost:8080  (Node 22+)

First login creates the admin from those variables. Admin then creates users (name, email, role, county, sub-county, temporary password; they must change it at first login) and projects.

## Deploy on the VPS (Docker + Caddy)
1. Point `portal.patteconservation.org` to the VPS. The API shares this domain (`/api`).
2. Edit `Caddyfile` if the domain differs; copy `.env.example` to `.env` and set the admin email/password.
3. `docker compose up -d --build`. Data lives in the `pops-data` volume (SQLite). Back it up regularly.
The public site patteconservation.org is separate and stays where it is.

## Roles
Super Admin, Board Chairperson, Marine Ranger, Coxswain, Conservation Officer, Fisheries Officer, BMU Representative, Tourism and Finance Officer (one role; entry type tourist or finance chosen per entry).

## Key behaviour
- Rangers: phone-style PWA, GPS patrol with continuous saving, drafts, observations and incidents with time and several persons, fisher checks with many fishers.
- Daily LMMA compliance: a day counts as visited if a submitted patrol is in the LMMA (flag, area name or GPS track). Settings: start date, cutoff, daily on/off. Computed in the browser.
- Boats: per-boat setting for hour meters; Engine 1/2 hours required at arrival only where meters work; service alerts.
- Maps: zones follow the client's Figure 1 and are stored in the database. Seagrass habitat (gear restricted zone) is the north strip made of points 11, 12, 1, 10, 9, 8, 7. Reef habitat (no-take zone) is the south area made of points 7, 8, 9, 10, 1, 2, 3, 4, 5, 6. The LMMA outline is 11, 12, 1, 2, 3, 4, 5, 6, 7. Joining the points 1 to 12 in table order (the earlier build) left a wedge that belongs to no zone. Mapped areas are about 1.40 / 1.20 / 2.59 km2 against the stated 1.2 / 1.05 / 2.25, so the stated figures need confirming with Patte. Tap a zone, point, village, track, marker or any empty spot to get a details card (on wide screens it also fills the side panel). Villages are set in Iweni LMMA > Coordinates (only Pate is seeded; add Shanga Rubu and Shanga Ishakani with their coordinates). Import a surveyed KML/GeoJSON on the Zones tab to replace the shapes.

## Tests
    node --no-warnings test/api.test.js && node --no-warnings test/modules.js && node --no-warnings test/e2e.js
(e2e needs Playwright with Chromium.)

## Still to confirm with the client
Figure 1 / KML of the zones, the remaining log pages, the default ranger, and the infringement codes with Fisheries.

## Uploaded files and scans
- Photos and scanned log pages are saved on the server in `/data/files` (next to the database), and records keep only a short signed address (`/api/files/<id>?k=...`). Photos captured in a patrol or incident are moved there automatically on sync.
- **Back up `/data` as a whole** (database and `files`). The Docker volume already covers both.
- Only images and PDFs are accepted.

## Patrol progress alerts
- Admin > Field rules has three thresholds: silent too long, paused too long, patrol too long. Office users (admin, fisheries) see alerts in the bell, dashboard and Patrols page; the ranger sees a banner in the app.
- A ranger with an open patrol is returned to it on opening the app, and cannot start a second one.

## Update 3 (Nov 2026)

- **SOS**: red SOS button on every ranger screen. It sends name, phone, patrol and GPS position (queued offline, plus an SMS fallback to the number set in Settings). The Super Admin, Board and officers get a red bar, beep and a Call / Show on map / "I have seen it" / Resolved action. Alerts are polled every 8 s.
- **Where am I**: Start patrol shows inside/outside the Iweni LMMA from GPS. The inside-LMMA count uses recorded coordinates (live position, then track); the typed area name is only used for records with no coordinates (paper imports). Crossing the edge is written to the patrol timeline.
- **Joint or single patrols** (Admin chooses): joint alerts after 30 min of silence, single after 2 h (up to 3 h). Per patrol and in Settings. Joint patrols pick other BMUs.
- **Boats**: "Work done and fuel" card is computed from patrols and the vessel log (hours, km, fuel, L/h, idle days, heavy use, projected service date). Calendar service only counts once the engine has run since the last service.
- **Tourism & Finance** is one module. Reconciling a visitor payment sends a finance entry to the Board Chairperson. Prices can be per person, per group or per boat (speedboat, dhow, power boat start at 0 until the admin sets them in Prices). Guest reports show guests, nationality, activity and boats.
- **BMUs & Governance**: profiles lose community, next meeting and patrols; several representatives; Structure and Management added; BMU certificate moved here from Iweni LMMA. Other BMUs (Lamu, Shela, Mokowe, Mtangawanda, Faza, Tchundwa, Kizingitini, Ndau, Mbwajumwali) can be edited, given map positions, or added.
- **Users** have phone (required), job title and emergency contact; the BMU representative role is no longer offered.
- **Notifications** panel is fixed and never clipped; every item opens what it is about. Dashboard cards and the "Live now" list open patrols.
- **Map**: rotation (buttons, Q/E, two-finger twist), compass (tap = north up, double-tap = follow phone), full screen, layers for staff, SOS and other BMUs. The south edge (point 11 to 12) can be traced along the shore in Iweni LMMA > Zones.
- **Guide** module with SOS, patrol, import and map instructions and downloadable CSV templates.
- Tests: `node --no-warnings test/turn3.js` added.

## Update 4 (Nov 2026)
- **Patrol creation**: single and joint patrols take any number of BMUs plus a typed "other BMU". Joint patrols list agencies (KWS, KFS, Fisheries, Police, Coast Guard, KMA and others) plus typed agencies. The ranger confirms or edits BMUs, agency counts and the leader before starting.
- **Other leader**: choose "Other" and type a name, phone and position. These fill Form 1A and the report and are written to the audit log. No account or role is created; the patrol runs on a chosen ranger's phone.
- **GPS accuracy**: fixes coarser than 50 m are ignored, drift while standing still is ignored, impossible jumps are ignored, and no line or distance is counted across a pause, a signal gap or an app reopen (shown as a dotted amber line). Inside/outside changes need two consecutive fixes.
- **Maps**: whole-earth button (and back), live list of patrols, staff and SOS with Lock on / Follow, share-location panel fixed for small screens.
- **Offline**: the outbox no longer loses records (one send at a time, IndexedDB fallback when storage is full, refused records are listed under "not accepted. Review" instead of blocking everything). The app opens with no signal from the last saved copy plus unsent records. Field staff sessions last 72 h.
- **Tourism and Finance**: typed vessel name and registration, From and To BMU (with "other"), BMU area with "other", receipt photo or PDF on visitor and finance entries, new "Boat movements between BMUs" report.
- **Documents**: logo sits clear of the header rule, tables page (10/25/50/100) with search, imported patrols fill Form 1A and the report from the matching entry-log rows and paper-log notes.
- Tests: `node --no-warnings test/turn4.js`.


## Update 5 (Dec 2026): one system for the portal and the public website

The public website used to be static pages plus a PHP backend with its own database. That backend now lives inside the portal server, so there is **one container, one database and one set of records**. PHP and Apache are no longer needed.

**What you do not have to change**
- The public pages look and behave as before. Every address the pages and Paystack call is unchanged: `/mpesaapi/initialize.php`, `/cardpayment/checkout.php`, `/mpesaapi/webhook.php`, `/api/receipt.php`, `/api/verify-receipt.php`, `/receipt/pdf`. The Paystack webhook stays `https://patteconservation.org/mpesaapi/webhook.php`. (The `.php` is only a name now; Node answers it.)
- Receipt numbers (`PC-2026-000123`), verification codes and QR links keep working.

**How it runs**
- `patteconservation.org` and `www.` show the public website (and its payment and receipt endpoints). Any other address, for example `portal.patteconservation.org`, shows the portal. `/admin/` on the public address sends people to the portal.
- Point DNS for all three names at the server. `Caddyfile` already lists them. `docker compose up -d --build` is all that is needed; the website files are inside the image.
- Settings are environment variables (`.env.example`): Paystack keys, `SITE_URL`, `PORTAL_URL`, currency rates, optional SMTP.

**Moving over from the PHP site**
1. Deploy this version and set the Paystack keys. Keep the PHP site running until the portal answers on `patteconservation.org`.
2. Copy the old `payments.sqlite` to the server and run `docker compose exec pops node --no-warnings server/import-php-payments.js /data/old-payments.sqlite /data/pops.sqlite`. It is safe to repeat.
3. Switch DNS or the proxy to this container, then retire PHP.

**In the portal**
- *Payments & Receipts*: online payments, take a payment (M-Pesa request to any phone, or record cash, bank or till), verify a receipt, confirm a visit so a receipt cannot be reused, send a receipt by WhatsApp (any country), email or link, finance history and reports with CSV, and sending payments to the ledger for Board approval. Admin and Tourism & Finance can take payments; rangers can send M-Pesa requests and verify receipts from the phone app (the Pay tab).
- *Public Website* (Admin): blog with draft and publish, which projects the public sees and what is said about them, approve testimonials, read feedback, milestones, impact, visitor information, donation currency rates and fee prices.
- Donations accept KES, USD, EUR and GBP. The server converts at the stored rate and the receipt shows both amounts.

**Other fixes in this update**: map no longer repeats continents and has full screen everywhere, nil-return patrols, print preview before printing forms, reports and vessel logs, "null" removed from report tables, vessel log period taken from the entered records, and all `.com` references changed to `.org`.

**Not testable without live accounts**: real Paystack/M-Pesa charges, WhatsApp opening on a phone, and SMTP delivery. Test with a Paystack test key first, then switch to the live key.

## Round 4 changes

- Take a payment: separate WhatsApp number (carried to Send the receipt), optional boat hire (speedboat, dhow, power boat) priced from Tourism & Finance, Prices (portal only), and visit, vessel, captain, registration, from/to, BMU, visitor type, category, nationality, guests and activity.
- Refunds: full or partial. Card and M-Pesa go through the Paystack refund API; cash, bank and till are recorded as paid back by hand. Refunded amounts come off report totals.
- Tourism & Finance: paid visits from the website and the portal appear in Visitors & boats and Guest reports automatically (read from Payments). Date, BMU and boat filters, preview, print and CSV. Date filters added to Online payments and the Ledger.

## Round 3 changes

- Vessel log shows engine meter and trip time as hh:mm:ss with 12-hour clock times; new Trip time column and weekly total.
- Service schedule by engine hours (Yamaha 70 HP 20/100/300 h preset, editable under Service settings), with alerts and per-step "which services were done" when recording a service.
- Ranger bottom bar fits six items in one row.
- Cumulative time column in the vessel log; administrators can delete a payment record (reason required for paid ones; a copy is kept in the audit trail).

## Round 2 changes

- Online payments: clicking a payment opens its detail (fixed a reserved-prop bug).
- Taking payments mirrors the public fees form. Prices come from the fee prices admin edits in Settings, and the public fees page now reads the same prices.
- Bank, till and manual M-Pesa entries go to an "Awaiting approval" queue; an admin or finance user (not the person who entered it) approves or declines. Cash is instant. Duplicate references are blocked, and a pasted M-Pesa/bank SMS autofills the form. **Fully automatic bank/till matching needs Daraja C2B or a bank API and is not included.**
- Verify payments: scan a receipt QR code (camera or photo), or search by receipt, name, phone or boat. The camera path needs HTTPS and was not testable offline.
- Hours show as "2 h 05 min"; distances show metres under 1 km, then km.
- Other boats (name + ID) on manual, planned, edited and live patrols. They never appear in the vessel log, hours, fuel or service. Boat settings and delete already exist for our boats.
- Nil returns: stamp plus a diagonal "NIL RETURN" watermark on Form 1A and the patrol report.
- Public site: five-star picker fixed, projects hidden until shown from the portal, cards with status and progress, project photo upload, scroll animations (off for reduced-motion).

## Update 6 (Dec 2026)
- **Boats**: Record service now lets you tick two or more kinds of work done (plus a typed "other"). The Yamaha 70 HP plan is the first service at 50 h on a new engine, then every 100 h (300 h major service kept). Existing engines keep their saved schedule; use Service settings > "Use Yamaha 70 HP plan" to switch.
- **Public Website > Settings**: conservation fee prices are now a list of cards that scrolls with the page (phones could not scroll the old table). Every Public Website tab scrolls as a whole page.
- **Blog**: every story on the public blog page is now a record you manage in Public Website > Blog (the original stories were loaded in on first start). Each has a section (Latest update, Field work, Community, Impact), cover photo, pictures inside the story, preview, and opens on its own page with share buttons, previous/next and related stories. New "Latest update" posts show at the top with search and Load more.
- **Projects**: the projects that were written into the public Projects page are now managed in Public Website > Projects (add, edit, hide, order, photos, key points). Each opens its own detail page (`/project/view/?slug=`). The old "show a portal project" switches are replaced; projects that were switched on there were copied across once.
- **Testimonials carousel** on the home page: working arrows, dots, swipe and mouse drag, keyboard arrows. Approved testimonials from the portal replace the three built-in samples.
- **Import Paper Logs** has been removed (module, guide section and server endpoint). Records already imported stay visible.

## Update 7
- Public Website admin: Blog and Projects are now card lists with Edit, View, Publish/Hide and Delete buttons that work on desktop and phones. Fixed the "toast is not defined" error that stopped saving.
- Blog post and project pages: banner photo removed; the story or project photo is shown inside the page, with a clear "All updates" / "All projects" button.
- Home page testimonials move on by themselves, pause while a visitor hovers, taps, swipes or uses the arrows, then carry on after a few seconds.
- Take payment: "Boat hire" is now "Conservation boat trips" (our own boats, not hired). Old receipts that say "Boat hire" still count correctly.
- BMUs & Governance > BMU certificate: the meaningless co-management text was replaced by "Iweni Locally Managed Marine Area (LMMA)" and administrators can now edit it (plus certificate number and a note) with the Edit button.

## Update 8: WhatsApp receipts (PDF)

Before, "WhatsApp" on a receipt only opened the sender's own WhatsApp with a link. Now the server can send the receipt PDF itself from Iweni's WhatsApp Business number (Meta WhatsApp Cloud API).

**Where to enter the Iweni number:** Public Website, Settings, "WhatsApp receipts" (admin only). Enter the Phone number ID, a permanent access token, and the template name. "Save and check connection" shows the verified number. The token is stored on the server and never sent back to the browser. Alternatively set env vars `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_TEMPLATE` (default `patte_receipt`), `WHATSAPP_TEMPLATE_LANG` (default `en`); env wins over portal settings.

**Template** (WhatsApp Manager, category Utility, header type Document): `Hello {{1}}, thank you for supporting Patte Conservation. Your receipt {{2}} for {{3}} is attached.` Without an approved template WhatsApp only delivers to people who messaged the number in the last 24 hours.

**Sending:** Take payment has a "Payer WhatsApp number" field (saved with the payment, also for rangers). After payment, the Send panel has "Send PDF on WhatsApp" (from Iweni's number), "Share PDF from this phone" (Web Share), and the old link as a fallback. Receipts are PDF only.

## Update 9: ranger app

- **Search:** the query, filter and open result are kept when you open a record and press Back. The search bar stays at the top while results scroll. Added a clear button, result counts per type, recent searches, phone numbers matched in any format (0712…, +254712…), and "Show all". Tapping a person, vessel, boat or stop lists the patrols and incidents behind it, and each can be opened.
- **Bottom bar during a patrol:** hidden while the patrol is live. When the patrol is paused the bar returns, so a ranger can take a payment or use any tab. A yellow "Patrol paused, Back to patrol" strip returns to the patrol. Resuming hides the bar again.
- **Payments for rangers:** Take payment now offers M-Pesa request, Cash, M-Pesa till or paybill, and Bank transfer, the same as the administrator. Cash gets a receipt at once. Till and bank payments wait for the administrator or finance officer to approve them after checking the statement. Approving, refunding and the ledger stay with admin and finance. The server records which ranger took each payment (audit log).
- Browser check: `test/turn13.js`.

## Update 10: WhatsApp delivery tracking, members list

- **One number for everyone:** all staff (admin, finance, rangers) send from Iweni's single WhatsApp Business number. The server holds the login, so nobody signs in to WhatsApp on their phone. The sender's name is kept in the log.
- **Delivery check:** after "Send PDF on WhatsApp" the receipt shows Handed over, Sent, Delivered, Read, or Not delivered with the reason, and a message pops up when it is delivered or fails. This needs the Meta webhook once: Public Website, Settings, WhatsApp receipts shows the Callback URL and Verify token to paste in Meta (WhatsApp, Configuration, Webhook), then subscribe to `messages`. Optional but recommended: save the Meta app secret so reports are signed-checked. Env alternatives: `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`.
- The "Open WhatsApp chat with link" button only shows while automatic sending is not set up.
- **Members list print:** removed the Signature column and the Chairman and Secretary lines. The Date shows the day it is printed.

## Update 11: light and dark mode in the ranger app

The ranger app header has a sun/moon button, and Me, Appearance offers Automatic, Light or Dark. The choice is remembered on that phone (also for the main portal button). Automatic follows the phone as before. Browser check: `test/turn14.js`.

## Update 12

- **Boats, Vessel log, Preview and print** now opens the print preview (it was built but never shown on that page). Preview PDF was unaffected. Check: `test/turn15.js`.
- **Public site:** the Zero Hunger goal icon had a wrong image path and showed a broken picture. It now loads from `/home/hunger-appetite.png`.

## Update 13: print, signatures, checks vs incidents, images

- **Print and Save as PDF** printed a blank page everywhere: a print rule hid the print area. Fixed (`styles.css`).
- **Live map, "Live routes only"** shows only live patrols. Past start/stop/incident dots appear only under All patrols, Patrols with incidents, or when a patrol is opened.
- **Signatures:** a ranger cannot submit (live or manual) without signing. The admin patrol editor and manual form have a signature pad, and a tick box "ask the ranger to sign", which puts a Signature needed card on the ranger's Home and patrol page.
- **Evidence X buttons** show only after pressing "Edit pictures".
- **Fisher check vs incident:** Form 1A keeps its layout. Each row gets a small FC or INC tag beside the S/No, the incident number at the end of the details, and the role beside the name. The patrol report outcomes table has a Source column. Form 1A CSV has Source, Incident ref, Role.
- **Person role (Captain or Crew)** on every person editor (live, manual, admin).
- **Incidents now carry gear, gear ID, quantity, ground, BMU origin and action**, which fill Form 1A.
- **Pictures per check and per incident** (live, manual, admin). The patrol drawer has a Checks and incidents tab, with Open incident. The ranger patrol page lists them too.
- **Images form** (Annex 4) after MCS outcome: route, index, numbered figures grouped per patrol, check and incident. Prints on its own.
- **Full patrol PDF:** route drawing, Source column, a detail section per check and incident with its pictures and figure numbers, and a picture index.
- Check: `test/turn16.js`.

## Update 14: printing

- Form 1A and the other wide forms print landscape (the page size is now set at print time, which phones respect). Columns have fixed widths so the long details column no longer squeezes the rest. Tables repeat their header on each page and rows are not split across pages.
- The NIL RETURN watermark printed solid black. It is now a light grey stamp, and the MCS outcome form shows it too when nothing was recorded.
- Check: `test/turn17.js`.

## Update 15

- **Phone printing:** phones ignored the landscape page size and squeezed a landscape layout onto portrait Letter, leaving half-empty pages. On touch devices the forms now print portrait with a layout for it. Desktops still print wide forms landscape. Image groups on the Images form can now break across pages.
- **FC / INC tags** are centred under the row number.
- **Live map:** smaller markers, and icons are grouped only where 5 or more sit close together (before: any 2). Patrol activity dots shrink when zoomed out.

## Update 16: maps, printing, filters

- **Live map:** numbered groups removed. What shows depends on zoom: far out, tiny dots and no patrol-activity points; closer, small icons; close in, full icons. SOS, live rangers, boats and the selected item are always full size. Zone corner points, place names and zone labels shrink with the zoom and hide when zoomed out. Map redraws are batched so pinch zoom stays smooth.
- **Globe:** the "Go to Pate Island" button is now "Go to Iweni LMMA" and opens the flat map fitted on the Iweni LMMA.
- **Patrol map in the patrol drawer** can be rotated (two-finger twist) and has a compass.
- **Ranger map** shows only live patrols at first. Finished patrols and incidents appear when switched on, with a list. Each finished patrol has View route, Preview and PDF, and Forms and print.
- **Printing:** the NIL RETURN watermark is gone from the patrol report and the MCS form (a small boxed note shows in the outcomes part). The patrol report prints on one page.
- **Patrols list filters:** date range, type (live or manual), outcome, review status, leader and boat.
- **Timeline:** screen on/off, GPS and network notes are folded into one "Signal and device notes" row that opens on tap. Short screen-off periods (under 45 s) are no longer logged.
- Checks: `test/turn17.js`, `test/turn18.js`.

## Update 17
- Vessel log: submitted entries can now be edited (Boats > Manage log entries > Edit). Hour-meter checks ignore the entry's own old readings, engine hours follow the corrected reading, and the edit is written to the audit trail with before and after.
- Add or edit a log entry can be linked to a patrol (Linked patrol list, last 90 days, unlinked ones only). Linking fills date, legs, note and fuel; an entry that already has times keeps them. Linked patrol can be changed or removed.
- Editing a patrol (date, boat, legs, times, fuel) now updates its linked vessel log entries, and the audit trail records what changed.
- Form 1A header shortened ("&", "qty", "Phone", "Fishing ground") with column widths that stop the headers breaking mid-word.
- Patrol report (Annex 2): table lines are normal height with full borders, the NIL RETURN note sits under Outcomes, and the report still prints on one page.

## Update 18
- Vessel log comments now show on every leg (the trip comment and patrol crew are kept on each leg, not just the first), and they update when the entry or its patrol is edited.
- Boats without an hour meter: editing a trip or its patrol recalculates run hours, shifts the readings of later trips and updates the engine totals and service countdown.
- Boats with an hour meter: the engine card shows the meter reading; editing a submitted trip checks against the previous trip's reading, not its own.
- Editing a patrol's times, crew or boat rewrites the linked vessel log entries (times, comments, hours).

## Update 19
- Boats without an hour meter: engine hours are now worked out from the trip times in the vessel log. Adding, editing or deleting a trip, or editing its patrol, moves the total hours, the run since last service and the service countdown. Setting the hours by hand (Edit engine, service record) is respected and becomes the new starting point.
- Patrol drawer: "Checks, incidents and observations" now lists every observation (type, time, notes, position) and the patrol photographs, next to the fisher checks and incidents.
- Full patrol PDF: pictures are embedded whatever their address format (they were being listed as "other files"), observations get a table, and the route is drawn over the LMMA boundary and zones with places, scale bar, north arrow and a legend. The Images form shows the same map.
- Map icons: patrol activity points have their own colour and symbol: start, pause, resume, stop, observation, fisher check, incident, seizure, photograph. The legend lists them.

## Update 20
- Boats without an hour meter: new "Where the run hours come from" card showing opening hours, trips with legs, older entries without legs (start and end only) and the total. Older entries are listed with Edit. Admin can set the opening hours (set 0 if the log is complete) and the total follows.
- Vessel log PDF for boats without a meter now shows trip time and total run hours (not meter readings) and is sorted by date.

## Update 21

- **New roles (admin adds them in Staff):** Fisheries Director (the Fisheries Officer's view plus partners and boats) and KWS Representative.
- **KWS Representative** sees only incidents referred to KWS, the patrols behind them (or patrols the admin marks "Joint with KWS"), and a KWS dashboard. They record a response (received, under investigation, case opened, referred to court, closed) and can comment. The server filters the data, not just the screen.
- **Comments** on patrols and incidents for read-only roles (Fisheries, Board, KWS).
- **Confirm dialogs** (in-app, not browser pop-ups) before deleting routes, live trails, zones, list items, drafts and similar records.
- **Incident PDF**: preview and download from the incident, with the referenced patrol in full as an annex.
- **Live map**: routes get thinner as more are selected. Route replay shows moving, stopped, paused and signal-lost parts. Patrol details replay completed patrols only. Manage routes defaults to this week, with week arrows, date range and All.
- **Patrol end time** is fixed when the patrol is stopped. Saving a draft or submitting no longer changes it.
- **Timeline** has a summary line. **Patrol PDF** has a time check (patrol length, GPS moving/stopped, boat run) and blank cells show "-".
- **Manual patrols** (admin and Ranger app): choose whether the boat had trip legs. With no legs, boat hours are not taken from the patrol time.

## Update 22

- Fixed double-counted signal gaps: reopening the app while a patrol is already recording no longer re-bridges the same gap or repeats "Resumed / Signal gap / Start position".
- Patrol PDF: repeated app-reopen and duplicate events are left out of the timeline; "Area patrolled" falls back to Iweni LMMA when the GPS shows the patrol was inside it; a note flags boat leg times that fall outside the patrol, run backwards or overlap.

## Update 23

- KWS: a patrol shows to the KWS Representative automatically when KWS people are ticked or counted on it (live, assigned or manual). Patrol comments and the "Joint with KWS" tick are removed. Comments stay on incidents referred to KWS.
- Route replay starts by itself the first time a completed patrol opens, at normal speed, and holds longer at stops, pauses and signal loss. The Ranger app now has the same player on a completed patrol.
- Every map has a route width button (Auto, Thin, Std). Auto narrows routes as their number grows.
- "Patrols with incidents" (admin) and Incidents (Ranger map) show only incidents, fisher checks, observations, seizures and photos, plus the routes they belong to.
- Map icons have a different shape for each activity (triangle incident, diamond observation, rounded square check, hexagon seizure, octagon stop, circles for start, pause, resume and photo). The legend matches.
- The map control column no longer hides the full screen button on small maps.
- Time pickers guess AM/PM from the hour (5 to 11 AM, otherwise PM) and have a Now button. Manual patrol: the next fisher check copies gear, ground, origin, action and time of the last. Fisher check rows can record the vessel caught.
- Audit trail: newest first with From and To dates.

## Update 24

- Manual patrol (admin and Ranger app): "Refuelled (litres)" when a boat is chosen. It fills the Refuel column of the vessel log trip.
- Fisheries roles are now County Fisheries Officer and County Fisheries Director. Boats and Equipment is removed for both. They see SOS alerts (banner, bell and the live map SOS layer), read only.
- Downloads: one policy for every page (CSV, PDF, print, preview Download button). Settings, Downloads and sharing has a switch per role. Everyone can still view. Fisheries default is now on.
- Observations: the ranger form asks what was seen, number, condition, activity and "needs follow-up". The patrol view, pictures and the full PDF show these details.
- Coxswain: cannot edit saved log entries or the log setup (admin only). When the admin edits boat legs of a checked patrol, it returns to the coxswain under "Legs changed by the office, please re-check", with a bell notification.
- Ranger app Records: all patrols the ranger led, joined or ran the boat for, with role tag, search, status and role filters, dates, show more; incidents on those patrols with search and stage filter.
- Ranger app Search: When filter (any time, today, 7 days, 30 days, this month).

## Update 25

- Ranger app, Visitors and payments: new "My payments" tab lists every payment the ranger took in the last 30 days (paid, waiting or failed). Tap one to see the receipt and send it on WhatsApp or email like the admin. After an M-Pesa request succeeds there is a "See it in My payments" button.
- Receipt "Paid via" line now says what was used: M-Pesa code, M-Pesa Paybill/Till code, Bank reference, Cash, or the card. The staff PDF and print show the payer's full number. The public online copy still hides it.
