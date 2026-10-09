import { z } from "zod";

/** Identity and role come from the session; caller-selected subjects are forbidden. */
export const profileQuerySchema = z.object({}).strict();
