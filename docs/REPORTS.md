# Weekly Scrum Reports Formatting Guidelines

This document outlines the exact formatting standards and instructions for compiling weekly scrum meeting reports and spreadsheet data for the team.

---

## 1. Team Directory Reference

| Member ID | Full Name | GitHub Username | Domain Area |
| :--- | :--- | :--- | :--- |
| `61-13891` | Nouran | `nouran939` | 1. Login (Auth, Integrations & Audit) |
| `61-4139` | Omar Shereef | `OmarShereef7988` | 2. Profile (Notifications, Wallet & Student Settlement) |
| `61-7113` | Yahia Amr | `kurogusaki` | 3. Student directory (Coordinator Dashboard & Financial Operations) |
| `61-7027` | Seif Tawfik | `seif-tawfik` | 4. Student schedule (Swaps & Slot-Change Requests) |
| `61-12971` | Tawfic Kobtan | `tawfickobtan` | 5. Academic history (Rules, Prereqs, Mandatory Removals & Validation) |
| `61-3479` | Mazen | `mazen8702` | 6. Advisors (Graduation Plans & Exit Exams) |
| `61-8417` | Omar Khaled | `omarkhalod` | 7. Terms and catalogue (Offerings Replication, Extra Hours & Course-Level Drafts) |
| `61-9245` | Ahmed Salah | `anahmed404` | 8. Offerings and templates (Slot Assignments, Capacities & Schedule Lifecycle) |

---

## 2. Done Requirements Formatting ("Last Week" Tab)

When reporting completed/in-progress work per team member from git history:
1. Filter commits strictly for the reporting timeframe (e.g., from the designated cut-off date).
2. For each team member, provide **separate copyable code blocks for each column** so columns can be pasted directly into Excel one by one without reformatting.
3. **DO NOT** output verbose commit messages, prefixes (`feat:`, `fix:`, `Merge...`), or prose in the Requirements column.
4. Output requirement numbers formatted as `Requirements X, Y, Z` (or `Requirement X` for single items).
5. For multiple commits or aggregated items, list each corresponding requirement row matching the commit list order, or consolidate to a single line `Requirements X, Y, Z` when reporting summarized milestones.
6. For members with no commits in the reporting timeframe, list their assigned in-progress scope with status `In Progress`, hash `-`, and target date.

### Column Structure per Member

Each member must be presented with 4 distinct copyable text blocks:

#### Example:
```text
### [Member Name] ([GitHub Username])

**Requirements**
```text
Requirements 98, 99, 100, 101
```

**Status**
```text
Complete
```

**Commit Hash**
```text
<full 40-character commit hash>
```

**Completed / Target Date**
```text
YYYY-MM-DD
```
```

---

## 3. Upcoming / Remaining Requirements Formatting ("Upcoming" Tab)

When listing remaining requirements from `docs/TODO.md`:
1. Use the exact prefix **`Requirements `** followed by the comma-separated numbers (e.g., `Requirements 1, 2, 3`).
   > [!IMPORTANT]
   > **NEVER** use `req` or `Req` as an abbreviation. Always spell out `Requirements `.
2. If all assigned requirements for the sprint are completed, write `None`.
3. Provide the target date on a separate line formatted as `DD mmm YYYY` (e.g., `10 nov 2026`).

### Format Template & Illustrative Examples

> [!NOTE]
> The member breakdowns below are **illustrative examples** showing how each member's upcoming work must be structured with separate copyable blocks. The actual requirement numbers and target dates will change each week depending on current sprint progress and assignments in `docs/TODO.md`.

```markdown
### 1. Nouran
**Requirements**
```text
Requirements 116, 118, 121, 123, 124, 125, 126
```
**Target Date**
```text
10 nov 2026
```

### 2. Omar Shereef
**Requirements**
```text
Requirements 88, 90, 91, 92, 93, 94, 95, 97, 117, 119, 120
```
**Target Date**
```text
10 nov 2026
```

### 3. Yahia Amr
**Requirements**
```text
Requirements 102, 122, 127
```
**Target Date**
```text
10 nov 2026
```

### 4. Seif Tawfik
**Requirements**
```text
Requirements 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48
```
**Target Date**
```text
10 nov 2026
```

### 5. Tawfic Kobtan
**Requirements**
```text
Requirements 59, 60, 63, 64, 65, 66, 67, 68, 69, 70, 79
```
**Target Date**
```text
10 nov 2026
```

### 6. Mazen
**Requirements**
```text
Requirements 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115
```
**Target Date**
```text
10 nov 2026
```

### 7. Omar Khaled
**Requirements**
```text
Requirements 24, 62, 71, 72, 73, 74, 83, 84, 85, 86, 87, 96
```
**Target Date**
```text
10 nov 2026
```

### 8. Ahmed Salah
**Requirements**
```text
None
```
**Target Date**
```text
10 nov 2026
```
```

