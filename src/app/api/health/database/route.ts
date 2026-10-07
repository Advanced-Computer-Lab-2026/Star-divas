/**
 * File overview: Exposes the optional database health handler as a dynamic
 * Node.js route; it does not read or modify Student Schedule records.
 */
import { createDatabaseHealthHandler } from "@/lib/database-health-handler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = createDatabaseHealthHandler();
