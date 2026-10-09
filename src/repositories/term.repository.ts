import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { Term, type ITermDocument } from "@/models/Term";
import { cairoDayUtcRange } from "@/utils/termDates";

type TermFields = Pick<
  ITermDocument,
  | "academicYear"
  | "season"
  | "termStart"
  | "termEnd"
  | "teachingStart"
  | "teachingEnd"
  | "advisingDeadline"
  | "swapDeadline"
>;

export class TermRepository {
  async findAll(): Promise<ITermDocument[]> {
    await connectToDatabase();
    return Term.find()
      .sort({ termStart: -1, academicYear: -1, season: 1 })
      .exec();
  }

  async findByAcademicYearAndSeason(
    academicYear: string,
    season: ITermDocument["season"]
  ): Promise<ITermDocument | null> {
    await connectToDatabase();
    return Term.findOne({ academicYear, season }).exec();
  }

  async findOverlapping(
    termStart: Date,
    termEnd: Date,
    excludeId?: string
  ): Promise<ITermDocument | null> {
    await connectToDatabase();
    const filter: Record<string, unknown> = {
      termStart: { $lte: termEnd },
      termEnd: { $gte: termStart },
    };
    if (excludeId && Types.ObjectId.isValid(excludeId)) {
      filter._id = { $ne: new Types.ObjectId(excludeId) };
    }
    return Term.findOne(filter).sort({ termStart: 1 }).exec();
  }

  async create(term: TermFields): Promise<ITermDocument> {
    await connectToDatabase();
    return Term.create(term);
  }

  async updateDates(
    id: string,
    dates: Pick<
      TermFields,
      | "termStart"
      | "termEnd"
      | "teachingStart"
      | "teachingEnd"
      | "advisingDeadline"
      | "swapDeadline"
    >
  ): Promise<ITermDocument | null> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(id)) return null;
    return Term.findByIdAndUpdate(
      id,
      { $set: dates },
      { new: true, runValidators: true }
    ).exec();
  }

  async findById(id: string): Promise<ITermDocument | null> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(id)) return null;
    return Term.findById(id).exec();
  }

  async findCurrent(referenceDate = new Date()): Promise<ITermDocument | null> {
    await connectToDatabase();
    const { start, end } = cairoDayUtcRange(referenceDate);
    return Term.findOne({
      termStart: { $lte: end },
      termEnd: { $gte: start },
    })
      .sort({ termStart: -1 })
      .exec();
  }

  async findAdvisingTerm(
    referenceDate = new Date()
  ): Promise<ITermDocument | null> {
    await connectToDatabase();
    const { start } = cairoDayUtcRange(referenceDate);
    return Term.findOne({
      advisingDeadline: { $gte: start },
      termEnd: { $gte: start },
    })
      .sort({ advisingDeadline: 1 })
      .exec();
  }
}

export const termRepository = new TermRepository();
