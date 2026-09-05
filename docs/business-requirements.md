# Operational requirements

The acceptance boundary is a usable site with no prearranged operational records. The browser journey configures that site, users, equipment, supplies, work, procurement and execution, then reconciles evidence after reload.

| Outcome and users | Implemented acceptance criteria | Connected evidence |
| --- | --- | --- |
| Reduce equipment downtime: planners and managers | Prioritize corrective work; generate preventive occurrences once; prevent retirement while obligations remain; keep incident resolution separate from work completion | Asset history, incident investigation, plan occurrences and linked work |
| Make maintenance accountable: managers and assigned technicians | Revision-checked planning/assignment; reject overlapping or unavailable bookings; preserve procedure snapshots; require completion checks; record actual minutes and auditable corrections | Work detail, schedule, labor and completion history |
| Control material availability: planners, stores and technicians | Distinguish requirements, reservations, availability and consumption; reject shortages; release on cancellation; consume exactly once; reconcile physical counts; conserve completed transfers | Both stock ledgers, counts, work materials and captured consumption valuation |
| Replenish responsibly: requesters and independent approvers | Editable multi-line drafts; separate approval; partial receipts; work links; immutable submitted evidence; replacement returns protect reserved quantities | Purchase decisions, receipt/return histories, availability and work links |
| Make field findings actionable: technicians and managers | Capture inspection findings against a frozen procedure revision; preserve retry identity; generate corrective work on failure; configure explicit one-time meter thresholds | Inspection snapshots, originating work evidence and reading/rule/work links |
| Expand across sites: administrators and local managers | Configure new sites/locations/teams/users; enforce organization and site scope in every workflow; reject access removal while work needs reassignment; expire sessions and hide inaccessible notifications | Site membership, team lists, audit and role-specific browser journeys |
| Make decisions traceable: all authorized users | Navigate from notifications/audit to records; page historical events without duplicates; distinguish live metrics from inclusive UTC activity periods; exclude voided labor and identify unknown historical valuation | Reports and persistent operational history |

Exceptions are explicit: unavailable technicians, material shortages, rejected purchases, cancelled work, retired equipment, archived suppliers and concurrent edits produce validation/recovery rather than silent overwrite. Editing failure preserves the relevant draft; changing record/site identity discards that record's local draft. Pending dialogs cannot be dismissed. Mutation refreshes suppress obsolete responses.

Business assumptions: a single organization currency convention; completed direct stock transfers; one independent purchasing approval; operator-triggered preventive generation; operating-hour meters; no inferred financial totals or downtime. These limits are detailed in capabilities.md.

Verification is implemented in API/transaction tests, isolated React tests and real-browser journeys. The tests control response order and failure boundaries locally without private services. The tests and captured facts support the implemented acceptance criteria, not enterprise readiness or external benchmark approval.
