/**
 * File overview: Implements an optional, read-only MongoDB connection check for
 * development and operations. Student Schedule requirements do not depend on it.
 */
import { NextResponse } from "next/server";
import { pingDatabase } from "@/lib/db";

const responseHeaders = { "Cache-Control": "no-store" };

export function createDatabaseHealthHandler(checkConnection: () => Promise<void> = pingDatabase) {
  return async function GET() {
    try {
      await checkConnection();
      return NextResponse.json(
        { success: true, data: { status: "connected" } },
        { status: 200, headers: responseHeaders },
      );
    } catch (error) {
      console.error("Database health check failed:", error);
      return NextResponse.json(
        { success: false, error: "Database unavailable" },
        { status: 503, headers: responseHeaders },
      );
    }
  };
}
