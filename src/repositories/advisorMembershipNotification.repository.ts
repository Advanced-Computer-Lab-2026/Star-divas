import "server-only";
import { connectToDatabase } from "@/lib/db";
import { AdvisorEmail } from "@/models/AdvisorEmail";

export async function findAdvisorMembershipNotifications(advisorId: string) {
  await connectToDatabase();
  const events = await AdvisorEmail.find({ advisorId })
    .select("added createdAt")
    .sort({ createdAt: -1 })
    .limit(50)
    .lean()
    .exec();
  return events.map(event => ({
    id: String(event._id),
    added: event.added,
    createdAt: event.createdAt.toISOString(),
  }));
}
