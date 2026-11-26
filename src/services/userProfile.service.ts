import { PROFILE_STAFF_ROLES, TIMETABLE_DAYS } from "@/constants";
import type { UserProfileRepository } from "@/repositories/userProfile.repository";
import type {
  AdvisorProfileCard, FreeHourSlot, OwnProfileCard, ProfileCardActor, ProfileCardRecord, UpdateProfileCardInput,
} from "@/types/userProfile.types";

export class ProfileCardAuthError extends Error {}
export class ProfileCardForbiddenError extends Error {}

const EMPTY: ProfileCardRecord = { bio: "", photo: null, roomNumber: null, freeHours: [], updatedAt: null };

const isStaff = (role: string) => (PROFILE_STAFF_ROLES as readonly string[]).includes(role);

function sortSlots(slots: FreeHourSlot[]) {
  return [...slots].sort((a, b) =>
    TIMETABLE_DAYS.indexOf(a.day) - TIMETABLE_DAYS.indexOf(b.day) || a.start.localeCompare(b.start));
}

/** Self-only editing of the profile card, plus an advising student's view of their advisor. */
export class UserProfileService {
  constructor(private readonly repository: Pick<UserProfileRepository, "findByUserId" | "upsert" | "findActiveAdvisor">) {}

  private requireActor(actor: ProfileCardActor | null): ProfileCardActor {
    if (!actor || actor.accountStatus !== "active") throw new ProfileCardAuthError("Sign in to view your profile.");
    return actor;
  }

  private present(actor: ProfileCardActor, record: ProfileCardRecord): OwnProfileCard {
    const staff = isStaff(actor.role);
    return {
      role: actor.role,
      canSetOfficeDetails: staff,
      bio: record.bio,
      photo: record.photo,
      roomNumber: staff ? record.roomNumber : null,
      freeHours: staff ? sortSlots(record.freeHours) : null,
      updatedAt: record.updatedAt ? record.updatedAt.toISOString() : null,
    };
  }

  async getOwn(actorInput: ProfileCardActor | null): Promise<OwnProfileCard> {
    const actor = this.requireActor(actorInput);
    return this.present(actor, (await this.repository.findByUserId(actor.userId)) ?? EMPTY);
  }

  async updateOwn(actorInput: ProfileCardActor | null, input: UpdateProfileCardInput): Promise<OwnProfileCard> {
    const actor = this.requireActor(actorInput);
    if (!isStaff(actor.role) && (input.roomNumber !== undefined || input.freeHours !== undefined)) {
      throw new ProfileCardForbiddenError("Only staff can set a room number and free hours.");
    }
    const update: UpdateProfileCardInput = { ...input };
    if (update.roomNumber !== undefined) update.roomNumber = update.roomNumber?.trim() || null;
    if (update.freeHours) update.freeHours = sortSlots(update.freeHours);
    return this.present(actor, await this.repository.upsert(actor.userId, update));
  }

  async getAdvisorCard(actorInput: ProfileCardActor | null): Promise<AdvisorProfileCard> {
    const actor = this.requireActor(actorInput);
    if (actor.role !== "advisingStudent") throw new ProfileCardForbiddenError("Only advising students have an assigned advisor.");
    if (!actor.assignedAdvisorId) return { state: "none" };
    const advisor = await this.repository.findActiveAdvisor(actor.assignedAdvisorId);
    if (!advisor) return { state: "none" };
    const card = (await this.repository.findByUserId(actor.assignedAdvisorId)) ?? EMPTY;
    return {
      state: "available", ...advisor,
      bio: card.bio, photo: card.photo, roomNumber: card.roomNumber, freeHours: sortSlots(card.freeHours),
    };
  }
}
