# Lecture reviews

Sprint 3 Feature 5 helps students decide what they get from attending a live lecture and how to prepare for the course's quizzes and exams. All active signed-in roles can read reviews. Both student roles can submit, edit, and delete their own feedback. Coordinators and Administrators handle reports and hidden reviews.

## Student workflow

- Open **Lecture reviews** on a lecture in the weekly student timetable or find it in the navigation drawer. A timetable link carries the course code and offering term. A single instructor opens that professor's course profile. Multiple instructors appear as choices for that offering.
- The Normal Student menu includes **Switch groups**, which opens a separate page for swap requests and three-way matches.
- The directory filters as you type using the shared search field. It accepts case-insensitive partial matches across a professor name, course code, and title, including course codes entered without spaces. Changing the search or sort returns to the first page. Professor pages filter by course and term and show the live-lecture score with the number of ratings and total reviews. Each review labels its course and term and carries separate teaching-style and assessment tags.
- **My reviews** lists eligible published offerings. Select a course and term, then the professor whose lectures you attended. Open offerings are reviewable from the Cairo calendar day after `terms.teachingEnd`. For example, a teaching end date of 10 December opens at the start of 11 December in Cairo. The date is displayed for unavailable offerings.
- Lecture usefulness is an optional 1–5 score for students who report attending regularly or occasionally. Teaching tags, assessment tags, and a short comment are optional. A review must contain at least one contribution. The anonymous label is fixed.

## Eligibility, identity, and moderation

A completed attempt verifies enrollment only when its course and canonical Winter, Spring, or Summer term match the published offering. A processed schedule also qualifies when it contains an assigned slot for that course and term. The service uses the actor's current database record and rechecks enrollment, publication, instructor membership, and the teaching cutoff on both create and edit. Draft and reopened schedules and term-less current academic records do not establish enrollment. Transcript makeup attempts lack a corresponding offering season, so they qualify only if the student has other matching enrollment evidence.

Each published offering stores instructor names or emails at the course level. Students choose from the listed instructors in co-taught courses. Their actual lecture group instructor and attendance are self-reported. Instructor keys normalize Unicode, case, and whitespace. An unmatched alias gets a deterministic ID and is registered on first use. The `professors` collection can hold confirmed aliases under one ID. Maintain confirmed aliases in normalized form and keep the established ID when adding spelling variants. Distinct spellings or email/name aliases require manual confirmation, and two people listed under the same name require distinct offering labels. Already-reviewed aliases should only be combined through a migration that reconciles review references and uniqueness.

The backend retains an internal account reference for ownership and duplicate protection. Profiles and moderation provide allowlisted response objects without account IDs, names, emails, sections, or exact posting times. Public review IDs are random UUIDs. Students can recognize their own review, and reviewers are prompted to omit identifying details and copied assessment questions from their comments.

Signed-in users can report another user's published review once. Moderators can dismiss reports, hide a review, or restore a hidden review with a reason. The moderation transaction records the decision and resolves open reports. Hidden reviews stay hidden when the owner edits them and are excluded from profile and directory aggregates. Deletion removes the review content, author reference, and score, and retains a tombstone for moderation history. An updated review can use a later verified attempt of the same course with that professor. Course references use stable catalogue IDs.

## API routes

| Method and path | Purpose |
| --- | --- |
| `GET /api/professors` | Search and paginate the directory, including course and offering-term lookups |
| `GET /api/professors/[professorId]` | Read score summary and paginated published reviews, filtered by course and term |
| `GET /api/professors/reviews` | Read the current student's eligible offerings and existing reviews |
| `POST /api/professors/reviews` | Publish an anonymous review |
| `PATCH /api/professors/reviews/[reviewId]` | Edit a review owned by the signed-in student |
| `DELETE /api/professors/reviews/[reviewId]` | Remove a review owned by the signed-in student |
| `POST /api/professors/reviews/[reviewId]/report` | Report a published review |
| `GET /api/professors/moderation` | Read the paginated moderator queue |
| `PATCH /api/professors/moderation/[reviewId]` | Hide, restore, or dismiss with a reason |

Routes use signed sessions, same-origin mutations, strict Zod bodies, and private no-store responses. The application uses the configured `MONGODB_URI` and ensures the feature indexes before accepting the first review or report write. The database account needs permission to create collections and indexes. Moderation requires a MongoDB replica set or sharded deployment.

## Demo

Use a student account with a completed attempt or processed schedule matching a published offering where teaching has already ended. Keep a second offering with a future teaching end date to show the cutoff. A second signed-in user can read and report the anonymous review. Sign in as a Coordinator or Administrator to hide or restore it, then reopen the professor page to see the aggregate update.

## Verification

Next.js 16.4.6 production build, TypeScript, scoped ESLint, 602 default tests (12 opt-in skips), and five Jest tests passed. A production Chromium walkthrough on an isolated replica set covered timetable navigation, single and co-taught offerings, the Cairo cutoff, wrong-term and wrong-instructor rejection, duplicate concurrent writes, student edits and deletion, anonymous reader and moderator payloads, reporting, dismissal, and hide/restore aggregate updates. The reader view was checked at 390px and the moderator at 900px. A read-only check of the configured database found eight published offerings past the cutoff and three student records with matching enrollment evidence on 7 December.
