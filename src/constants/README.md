# Application constants

Reusable application values, standardized database enums, fixed financial rates, and format regex patterns following project specifications ([docs/DATABASE.md](../../docs/DATABASE.md)).

- **Belongs here:** Standardized enums (`as const` arrays), derived TypeScript union types, business rates, format regexes, and route paths.
- **Keep out:** Passwords, API keys, MongoDB connection strings, or other secrets; use environment variables for secrets.
- **Layer interactions:** Pure JavaScript/TypeScript values with zero server or database dependencies; safely imported by UI components, Route Handlers, Zod validators, services, repositories, and Mongoose models.

---

## Available Modules

- [users.ts](./users.ts): User roles, account statuses, academic standings, advising reasons, faculties, majors, and student/staff regex format patterns.
- [academic.ts](./academic.ts): Academic term seasons, transcript makeup seasons, course types, timetable slot types, and days of the week.
- [workflows.ts](./workflows.ts): Normal & advising student workflow lifecycles, schedule statuses, audit activity actions, swap/slot-change request statuses, and graduation plan statuses.
- [financial.ts](./financial.ts): Settlement options, transaction record types, currencies, settlement statuses, and hourly tuition fee rates.
- [wallet.ts](./wallet.ts): Effective wallet-movement types, settled statuses and display labels; see the reader/writer contract in `docs/WALLET.md`.
- [notifications.ts](./notifications.ts): In-app alert categories and event types.
- [index.ts](./index.ts): Barrel export providing unified imports via `@/constants`.

---

## Pattern: `as const` Arrays & Inferred Types

Constants are declared as `readonly` tuple arrays with `as const`. This provides both a runtime array (for Mongoose/Zod/UI iteration) and an automatically derived TypeScript union type:

```typescript
export const USER_ROLES = [
  "normalStudent",
  "advisingStudent",
  "advisor",
  "coordinator",
  "administrator",
] as const;

export type UserRole = (typeof USER_ROLES)[number];
```

---

## Layer Usage Examples

### 1. In Mongoose Models (`src/models/`)
Pass the runtime array directly to the schema `enum` validator:

```typescript
import mongoose, { Schema } from "mongoose";
import { USER_ROLES, ACCOUNT_STATUSES, type UserRole, type AccountStatus } from "@/constants";

interface IUser {
  email: string;
  role: UserRole;
  accountStatus: AccountStatus;
}

const userSchema = new Schema<IUser>({
  email: { type: String, required: true, unique: true },
  role: { type: String, enum: USER_ROLES, required: true },
  accountStatus: { type: String, enum: ACCOUNT_STATUSES, default: "active" },
});

export const UserModel = mongoose.models.User || mongoose.model<IUser>("User", userSchema, "users");
```

### 2. In Zod Validators (`src/validators/`)
Use `z.enum()` with the constant array for enum validation, and `.regex()` with format patterns:

```typescript
import { z } from "zod";
import { USER_ROLES, FORMAT_PATTERNS } from "@/constants";

export const createStudentSchema = z.object({
  studentId: z.string().regex(FORMAT_PATTERNS.STUDENT_ID, "Invalid student ID format (xx-xxxxx)"),
  email: z.string().regex(FORMAT_PATTERNS.STUDENT_EMAIL, "Must be a GUC student email"),
  role: z.enum(USER_ROLES),
});

export type CreateStudentInput = z.infer<typeof createStudentSchema>;
```

### 3. In React Components (`src/components/`)
Iterate over constant arrays for dropdowns, filters, or status badges without leaking server code:

```tsx
import { USER_ROLES, type UserRole } from "@/constants";

interface RoleSelectorProps {
  selectedRole: UserRole;
  onChange: (role: UserRole) => void;
}

export function RoleSelector({ selectedRole, onChange }: RoleSelectorProps) {
  return (
    <select
      value={selectedRole}
      onChange={(e) => onChange(e.target.value as UserRole)}
      className="rounded border p-2"
    >
      {USER_ROLES.map((role) => (
        <option key={role} value={role}>
          {role}
        </option>
      ))}
    </select>
  );
}
```

### 4. In Services & Repositories (`src/services/` & `src/repositories/`)
Use rates and statuses for business logic, pricing computations, and query filters:

```typescript
import { FINANCIAL_RATES, SCHEDULE_STATUSES, type ScheduleStatus } from "@/constants";

export function calculateExtraHoursCost(hours: number, isRepeat: boolean): number {
  const rate = isRepeat
    ? FINANCIAL_RATES.REPEATED_COURSE_PER_HOUR
    : FINANCIAL_RATES.NEW_COURSE_PER_HOUR;
  return hours * rate;
}

export function isScheduleLocked(status: ScheduleStatus): boolean {
  return status === "processed";
}
```
