import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { Term, type ITermDocument } from "@/models/Term";

export class TermRepository {
  async findById(id: string): Promise<ITermDocument | null> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(id)) return null;
    return Term.findById(id).exec();
  }

  async findCurrent(referenceDate = new Date()): Promise<ITermDocument | null> {
    await connectToDatabase();
    return Term.findOne({
      termStart: { $lte: referenceDate },
      termEnd: { $gte: referenceDate },
    })
      .sort({ termStart: -1 })
      .exec();
  }

  async findAdvisingTerm(
    referenceDate = new Date()
  ): Promise<ITermDocument | null> {
    await connectToDatabase();
    return Term.findOne({
      advisingDeadline: { $gte: referenceDate },
      termEnd: { $gte: referenceDate },
    })
      .sort({ advisingDeadline: 1 })
      .exec();
  }
}

export const termRepository = new TermRepository();
