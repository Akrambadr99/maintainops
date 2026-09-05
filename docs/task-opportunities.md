# Future enhancement opportunities

These are additive opportunities outside the completed baseline, not planted bugs or promises that are already met. Each is grounded in an existing module and observable user need. They are **candidates for later screening**, not guaranteed eligible Minerva submissions: verify current rules, source-only feasibility, user relevance and the exact baseline before selecting one. Changes requiring prohibited files or broader backend/schema work must be rejected or developed as ordinary product work first.

| # | Module and user problem | Bounded expected behavior | Likely verification |
| --- | --- | --- | --- |
| 1 | Assets: operators need equipment ordered by name rather than tag | Offer ascending/descending name and tag sorting while preserving search and resetting pagination | Render deterministic ties; change sort on page two; verify order and total |
| 2 | Assets: warranty coverage requires opening many records | Add expiring-within-30-days and expired warranty filters with an explicit as-of date | Date-boundary fixtures, missing warranties, query reset and filtered counts |
| 3 | Assets: locations are hard to compare in a shared site | Add a location filter that composes with asset search | Multiple locations, same-name assets, site change and empty result |
| 4 | Assets: an operator wants fewer list/detail round trips | Add an accessible read-only quick-detail disclosure in each inventory row | Keyboard disclosure, independent expanded rows and pagination cleanup |
| 5 | Assets: serial numbers are cumbersome to transcribe | Add explicit copy-serial feedback with a recoverable clipboard failure state | Successful/denied clipboard API, blank serial and keyboard activation |
| 6 | Asset history: a long service record is difficult to scan | Group history by calendar month and add a text filter without changing stored evidence | Multi-month fixtures, timezone boundaries, empty group suppression |
| 7 | Work queue: a technician needs a personal view | Add a persistent-in-URL “Assigned to me” filter | Distinct users, unassigned work, combination with status/search, Back/Forward |
| 8 | Work queue: urgent jobs disappear among ordinary dates | Add a priority filter and priority-first sort with deterministic due-date ties | Multiple priority buckets, tie ordering, paging and clear behavior |
| 9 | Work queue: dispatchers need to distinguish late and upcoming work | Add overdue/today/next-seven-days due buckets with clear timezone wording | Frozen date fixtures and bucket boundary checks |
| 10 | Work detail: priority changes currently require separate product support | Permit managers to change priority on open work with a reason and revision conflict feedback | Manager vs technician, closed work, stale revision, audit evidence |
| 11 | Work detail: due dates need negotiated changes | Add a guarded due-date rescheduling action with a required reason | Invalid dates, terminal work, revision conflicts and changed queue placement |
| 12 | Work detail: managers need to improve the original brief | Allow description edits before completion while preserving unsaved text on a rejected save | Validation, conflict response, cancel, no accidental assignment change |
| 13 | Checklist: large procedures are difficult to assess at a glance | Show required-check completion counts and a progress summary linked to incomplete checks | Zero/many checks, updates, keyboard focus to remaining item |
| 14 | Checklist: operators need to isolate unfinished checks | Add an optional “Only incomplete” view without altering checklist records | Complete/undo while filtered, no-results state, order stability |
| 15 | Work detail: related parts can exceed screen space | Group reservation display into active, consumed and released sections with totals | Mixed statuses, release/completion transitions, quantity accounting |
| 16 | Parts: supervisors need to focus replenishment work | Add a low-available-stock-only filter and searchable SKU/name catalog | Reserved vs on-hand threshold, exact threshold, adjustment refresh |
| 17 | Parts ledger: mixed receipt/usage events obscure investigation | Add movement type and date filters with a net movement subtotal | Positive/negative movements, inclusive boundaries, no-match totals |
| 18 | Parts: operators cannot readily see why stock is unavailable | Add a read-only disclosure linking active reservations to their work orders | Multiple orders, inaccessible sites, released reservation removal |
| 19 | Purchasing: many requests make review triage slow | Add requester/status/supplier filters to the purchase workspace | Combined filters, new receipt/decision refresh, empty list |
| 20 | Purchasing: ordered and outstanding values require mental arithmetic | Display per-request ordered, received and outstanding value totals in minor-unit-safe arithmetic | Partial receipts, zero-priced lines, multiple lines, overflow bounds |
| 21 | Purchasing: approvers need to inspect prior decisions faster | Add an expandable, timestamped approval timeline with actor and note | Submitted/rejected/approved states, chronological ties, keyboard disclosure |
| 22 | Receiving: users repeatedly type the outstanding quantity | Add an explicit “Use outstanding quantity” control that updates when the selected line changes | Partial receipt, line switch, stale revision, no over-receipt |
| 23 | Suppliers: procurement teams need quick contact discovery | Add supplier search by name/email and lead-time sorting | Case differences, ties, newly added supplier and empty query |
| 24 | Preventive plans: generation volume is unclear before an action | Show a read-only occurrence preview for a through-date, using the same recurrence contract | Paused plan, invalid date, zero results and 100-occurrence boundary |
| 25 | Preventive plans: paused plans clutter the active schedule | Add active/paused filters with counts and clear empty-state wording | Pause/resume while filtered, site changes and persisted state |
| 26 | Scheduling: managers need a chosen-day focus | Add a device-local date selector and day grouping for bookings | Bookings crossing midnight, timezone shifts, adjacent bookings |
| 27 | Workload: raw hours alone are hard to compare | Add a user-entered planning-capacity comparison without treating it as payroll | Zero capacity, fractional hours, no assignments, accessible text totals |
| 28 | Scheduling: conflicts need more actionable feedback | For authorized overlapping work, expose a bounded conflict summary and link | Same/cross-site conflicts, inaccessible details redacted, adjacent intervals |
| 29 | Inspections: failed checks are hard to locate in a growing list | Add result/asset filters and clear linked-corrective-work status | Pass/fail mixtures, completed corrective order, empty results |
| 30 | Meter history: operators need to see usage between readings | Display the delta from the previous reading with a clear first-reading state | Backfilled readings, equal values, decimal precision and history ordering |
| 31 | Incidents: managers need an active investigation view | Add severity and open/resolved filters without changing stored incidents | Resolve while filtered, critical/minor mixtures, site scoping |
| 32 | Comments: long messages reduce scanability | Add accessible per-comment expand/collapse while retaining full text for copy | Multiline/long content, keyboard toggling, short comments unaffected |
| 33 | Notifications: users need to focus unread items | Add an unread-only filter and live count derived from persisted read state | Mark read/unread, empty unread inbox, owner isolation |
| 34 | Notifications: clearing individual items is repetitive | Add selection and “mark selected read” with stable selection under refresh | Partial failures, changed item set, another user's IDs, repeat action |
| 35 | Audit: operators need evidence for a specific object | Add entity-type/actor filtering and an entity-ID query within recent history | Combined filters, unusual identifiers, empty matches, actor wording |
| 36 | Saved views: names become stale as teams refine conventions | Add inline rename with duplicate-name and empty-name feedback | Rename/cancel, duplicate conflict, ownership and focus restoration |
| 37 | Saved views: filters need easy variations | Add “Duplicate view” with editable copy name while preserving the original | Same/different module, conflicting names, owner-only list |
| 38 | CSV import: operators want a preflight before committing a batch | Add a read-only preview showing parsed columns, row count and client-detectable issues; final API remains authoritative | Quoted multiline values, invalid header, duplicate rows and changed server state |
| 39 | Organization: large team directories need quick lookup | Add member search and role filters without hiding site access context | Multiple team names, new member refresh, inactive exclusion, empty filters |
| 40 | Reports: managers want to share the current readout | Add a print stylesheet and dated report-only print action for the selected site | Print media snapshot, no navigation/forms, site/date labels and long tables |

Different rows intentionally target different user actions or observable outcomes. Do not combine them merely to inflate scope. An enhancement becomes a task only after a concrete behavioral specification and independent verification plan exist.
