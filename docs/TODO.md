# TODO

## Sprint 1

| Member / Area | Name | Marks | Requirements |
| --- | --- | ---: | --- |
| 1. Login | Nouran | 15 | 1 log in, 2 reset password, 3 log out |
| 2. Profile | Omar Shereef | 14 | 4 view profile, 5 notifications, 15 view my advisor, 89 wallet |
| 3. Student directory | Yahia | 16 | 6 list students, 7 search, 8 filter, 9 open a student |
| 4. Student schedule | Seif | 13 | 31 weekly schedule, 32 registered courses, 33 slot details, 34 swap-group preview, 49 download schedule |
| 5. Academic history | Tawfik | 15 | 54 history, 55 transcript, 56 download PDF, 57 set preferences, 58 view preferences, 61 failed and unattended courses |
| 6. Advisors | Mazen | 16 | 11 add advisor, 12 remove advisor, 13 email on add/remove, 14 assign advisor, 50–53 list, search, filter, and open advising students |
| 7. Terms and catalogue | Omar Khaled | 16 | 10 activate or deactivate accounts, 16–17 terms, 18–21 course catalogue, 128 CSV import |
| 8. Offerings and templates | Ahmed Salah | 16 | 22–23, 25–27 course offerings, 28–29 schedule templates, 30 assign normal students to a group |

**Sprint 1 totals:** 8 members · 46 requirements · 121 marks.

---

## Sprint 2

| Member / Area | Name | S1 Marks | S2 Marks | Total Marks | Requirements |
| --- | --- | ---: | ---: | ---: | --- |
| 1. Login (Auth, Integrations & Audit) | Nouran | 15 | 24 | 39 | 116 calendar OAuth sync, 118 probation warning email, 121 open schedule deadline reminders, 123 view activity history, 124 filter activity history, 125 search activity history, 126 export activity history |
| 2. Profile (Notifications, Wallet & Student Settlement) | Omar Shereef | 14 | 25 | 39 | 88 view approved extra hours, 90 choose payment method / installment, 91 wallet / gateway payment, 92 confirm next installment, 93 retry failed payment, 94 download receipt / confirmation, 95 extra-hours decision history, 97 payment & charge history, 117 student notifications, 119 advisor notifications, 120 coordinator notifications |
| 3. Student directory (Coordinator Dashboard & Financial Operations) | Yahia | 16 | 24 | 40 | 98 list extra-hours financial records, 99 search financial records, 100 filter financial records, 101 open financial record details, 102 refund paid charge / cancel unpaid deferred charge, 122 coordinator pending-work workflow dashboard, 127 export filtered financial records |
| 4. Student schedule (Swaps & Slot-Change Requests) | Seif | 13 | 36 | 49 | 35 submit swap request, 36 view open eligible swaps, 37 complete swap atomically, 38 view submitted/completed swaps, 39 withdraw swap request, 40 student request slot change, 41 student view slot change status, 42 student withdraw slot change, 43 staff list slot changes, 44 staff search slot changes, 45 staff filter slot changes, 46 staff open slot change details, 47 compare slots, seats & clashes, 48 approve/reject slot change atomically |
| 5. Academic history (Rules, Prereqs, Mandatory Removals & Validation) | Tawfik | 15 | 25 | 40 | 59 advising reason, credit allowances & bachelor eligibility, 60 add bachelor project in Winter/Spring, 63 select mandatory courses for schedule, 64 advisor request mandatory course removal, 65 coordinator list removal requests, 66 search removal requests, 67 filter removal requests, 68 open removal request details, 69 approve/reject removal request, 70 view eligible non-mandatory courses, 79 view all draft schedule validation issues |
| 6. Advisors (Graduation Plans & Exit Exams) | Mazen | 16 | 26 | 42 | 103 advisor create graduation plan, 104 update draft plan, 105 delete draft plan, 106 save private draft plan, 107 submit finalized plan, 108 advisor request exit exam, 109 coordinator approve/reject exit exam, 110 view submitted graduation plans, 111 filter submitted plans, 112 search submitted plans, 113 coordinator accept/reject plan, 114 student view accepted graduation plan, 115 student view exit exam status |
| 7. Terms and catalogue (Offerings Replication, Extra Hours & Course-Level Drafts) | Omar Khaled | 16 | 32 | 48 | 24 duplicate offerings into target term, 62 create open draft schedule, 71 add eligible course to draft schedule, 72 remove course from draft schedule, 73 view selected/allowed/extra/remaining hours, 74 save incomplete draft schedule, 83 advisor request extra credit hours, 84 coordinator view extra-hours requests, 85 search extra-hours requests, 86 filter extra-hours requests, 87 coordinator approve/reject extra hours, 96 advisor withdraw extra-hours request |
| 8. Offerings and templates (Slot Assignments, Capacities & Schedule Lifecycle) | Ahmed Salah | 16 | 28 | 44 | 75 view course slots with remaining capacity, 76 assign lecture/tutorial/lab slots atomically, 77 change assigned slot atomically, 78 remove assigned slot atomically, 80 mark schedule Ready for Student Review, 81 process valid advising schedule, 82 reopen processed schedule with reason |

**Sprint 2 totals:** 8 members · 82 requirements · 220 marks.

---

## Sprint 3 (Extra Features & Presentation)

| Feature / Deliverable | Owner(s) | Scope |
| --- | --- | --- |
| 1. Smart Auto-Schedule Generator | Ahmed Salah | Constraint solver generating top 3 clash-free draft schedules ranked by Preference Match % with one-click apply |
| 2. 3-Way Cycle Group Swap Matcher | Mazen | Detects 3-way swap loops (`A → B → C → A`), notifies all 3 students, and executes atomic 3-way rotation |
| 3. Interactive Prerequisite Graph & "What-If" GPA / Probation Simulator | Seif | Visual dependency graph (completed/eligible/blocked) + GUC inverted-scale GPA/probation & credit-hour simulator with saved scenarios |
| 4. Advising Office-Hours Booking & Contextual Advising Chat | Tawfik & Yahia | Advisor availability slot publishing, student booking/reschedule/cancel, and persistent per-term advisor–student chat |
| 5. Verified Public Professor Ratings & Reviews | Omar Khaled | Public professor directory linked to `course_offerings.instructors`, verified student reviews with optional anonymity, rating badges, and moderation |
| Presentation (Slides & Demo Deck) | Nouran & Omar Shereef | Sprint 3 presentation slides, demo flow, and storytelling deck (not uploaded on code deadline) |

See `docs/SPRINT-3-FEATURES.md` for full technical specifications of the five software features.

---

## Overall Summary (Sprint 1 + Sprint 2)

| Metric | Sprint 1 | Sprint 2 | Total System |
| --- | ---: | ---: | ---: |
| Requirements | 46 | 82 | 128 |
| Marks | 121 | 220 | 341 |
| Average Marks / Member | 15.1 | 27.5 | 42.6 |

