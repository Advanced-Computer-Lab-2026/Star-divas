# Advising office hours and chat

Sprint 3 Feature 4 (Tawfik & Yahia). Both surfaces use the live user/assignment records, academic terms, and the signed session. No shared-data seed or migration is required. Profile free hours remain informational; changing them does not publish bookable slots.

## Walkthrough

1. As an active Advisor in the advising system, open **Office hours** (`/advisor/office-hours`) and publish a 30-minute slot. To publish weekly occurrences, select Weekly and a last date within the term. The published rows are concrete dates in Cairo time; withdraw an individual unbooked slot if needed.
2. As an assigned Advising Student, open **Meet your advisor** (`/student/advising`) from the drawer or profile. Book one of the Advisor’s available times. Use the appointment actions to reschedule or cancel it. A failed reschedule preserves the existing appointment; cancellation reopens a future slot.
3. As the Advisor, open **Notifications** or the office-hours appointments list. The appointment transaction publishes the booking notice to the Advisor; subsequent changes notify the relevant Advisor(s), including both if a reschedule crosses an assignment handoff.
4. As the Student, send a plain-text message in the relevant academic term. As the assigned Advisor, use **Advising chat** on the student details page to read and reply; the open Student thread refreshes without a manual page reload.
5. As a Coordinator, open the same student’s **Advising chat** from the Coordinator directory. The thread is read-only. Administrators, unrelated students, and unrelated Advisors do not get audit access.

## Boundaries

- Booking ownership comes from the signed-in user and the current `users.assignedAdvisorId`, not browser-supplied actor IDs. The student retains their existing booking history after reassignment and can cancel a future booking; a replacement must belong to their current Advisor.
- An Advisor never inherits an earlier Advisor’s chat messages. The Student retains their term history, the current Advisor sees their own segment, and the Coordinator sees the full term for audit. The former Advisor loses thread access.
- Chat defaults to the current Cairo academic term, then the nearest upcoming term, then the latest past term. Select a different term to see or send messages independently. While visible, chat checks for new messages every eight seconds and on focus; it can also load older pages. A composer opened before reassignment is fenced by an opaque assignment token so the client never silently sends a stale draft to a new recipient.
- Availability and appointments use `/api/advising/availability` and `/api/advising/appointments`; term-scoped history and sends use `/api/advising/students/[studentId]/messages`. UI is under `src/components/advising-booking/` and `src/components/advising-chat/`. See [the database contracts](DATABASE.md) for collection details.
- Booking, slot changes, and notification publication commit together in MongoDB. Use a replica set or sharded deployment, as for the existing advising transactions.

## Reproduce the browser walkthrough

Start the app against a disposable local MongoDB replica set with an empty database named `advising_browser_*`, an isolated session secret, and advising reminders and email disabled. Run the browser script against that same local app and database. It creates fictional accounts, signs in through `/login` in separate Chromium contexts, and captures screenshots outside the repository. Use a fresh database for each run.

```bash
ADVISING_BROWSER_CONFIRM=empty-local-replica-set \
MONGODB_URI='mongodb://127.0.0.1:37117/advising_browser_demo?directConnection=true&replicaSet=advisingqa' \
ADVISING_BROWSER_URL='http://127.0.0.1:37118' \
node --import ./tests/support/serverOnly.mjs --import tsx scripts/verify-advising-office-hours-browser.ts
```

### Verification (5 December 2026)

- Production Webpack build, TypeScript, and lint passed (the repository still has its 93 pre-existing vendored-skill lint warnings). The default suite passed 584 tests with 12 opt-in skips; Jest passed 5/5.
- The explicitly enabled local MongoDB replica-set tests passed all seven checks, including final-slot contention, notification rollback, stale versions, booking/reassignment races, chat reassignment privacy, and pagination with tied timestamps.
- Production Chromium passed the multi-account walkthrough: one-time and weekly publishing, Student confirmation, Advisor notification and deep link, Student message, Advisor reply visible without reload, reload persistence, Coordinator audit and write denial, unrelated Student denial, rescheduling, cancellation reopening a slot, and withdrawal. A separate 390px Student session confirmed the booked slot was hidden with no horizontal page overflow. The harness captured each visible handoff and did not connect to shared data or send email.
