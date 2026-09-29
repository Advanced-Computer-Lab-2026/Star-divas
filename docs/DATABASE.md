# Database

MongoDB database for the University Schedule Management System. Each section is one collection. Course catalogue data comes from `docs/REQUIREMENTS.md` (catalogue requirements 18–21 and 128, plus the MET and DMET curriculum).

## courses

One document per course in the catalogue. The curriculum hour columns and the catalogue fields live on the same document.

```js
{
  code: "CSEN 102",
  title: "Introduction to Computer Science",
  lectureHours: 2,
  tutorialHours: 2,
  labHours: 2,
  totalHours: 6,
  creditHours: null,
  courseType: "core",
  faculty: "MET",
  majors: ["CS", "DMET"],
  placements: [
    { major: "CS", semester: 1 },
    { major: "DMET", semester: 1 }
  ],
  offeringSeasons: [],
  prerequisites: []
}
```

| Field | Meaning |
| --- | --- |
| `code` | Course code, unique. Example: `CSEN 102`, `CHEMp 102`. |
| `title` | Course title from the curriculum table. |
| `lectureHours`, `tutorialHours`, `labHours`, `totalHours` | Contact hours from the curriculum table. On that sheet, 2 hours means 1 lecture, 1 tutorial, or 1 lab. |
| `creditHours` | Catalogue credit hours (requirements 18 and 128). The curriculum sheet does not give this number, so leave it empty until a real value exists. |
| `courseType` | `core`, `elective`, or `huma`. |
| `faculty` | Faculty that owns the course. Curriculum courses are MET. |
| `majors` | Majors that include the course, such as `CS`, `DMET`, or both. |
| `placements` | Recommended semester for each major. A course can sit in different semesters per major. `DMET 502` is semester 5 for DMET and semester 7 for CS. |
| `offeringSeasons` | Seasons the course is offered, such as Winter, Spring, or Summer. The curriculum sheet does not fill this. |
| `prerequisites` | Course codes that must be completed first. The sheet's three prerequisite columns are entries in this list. `X` means the list is empty. |

`code` is the lookup key for catalogue create, update, delete, and CSV import. Import updates an existing code and creates a new one. It must not insert a second document for a code that already exists.
