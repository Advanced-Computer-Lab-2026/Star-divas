import type { UserRole } from "@/constants";

/** The signed-in user as exposed to the browser. Never includes credentials. */
export interface SessionUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  studentId: string | null;
  homePath: string;
}
