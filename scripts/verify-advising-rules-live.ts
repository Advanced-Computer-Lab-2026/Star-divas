import dns from "node:dns";
import bcrypt from "bcryptjs";
import { connectToDatabase } from "@/lib/db";
import { Course } from "@/models/Course";
import { CourseOffering } from "@/models/CourseOffering";
import { MandatoryCourseRemovalRequest } from "@/models/MandatoryCourseRemovalRequest";
import { Schedule } from "@/models/Schedule";
import { User } from "@/models/User";
import { isEnglishCourse, placementForMajor } from "@/utils/advisingRules.utils";

dns.setServers(["8.8.8.8", "8.8.4.4"]);

const base = "http://localhost:3000";
const origin = { origin: base, "content-type": "application/json" };
const failures: string[] = [];
const passes: string[] = [];

function check(name: string, condition: boolean, detail = "") {
  if (condition) passes.push(name);
  else failures.push(detail ? `${name} — ${detail}` : name);
}

async function login(email: string) {
  const response = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: origin,
    body: JSON.stringify({ email, password: "Password1" }),
  });
  const setCookie = response.headers.get("set-cookie") ?? "";
  const token = /guc_session=([^;]+)/.exec(setCookie)?.[1] ?? "";
  return { status: response.status, cookie: token ? `guc_session=${token}` : "" };
}

async function api(cookie: string, method: string, path: string, body?: unknown) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { ...origin, cookie },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  return { status: response.status, payload };
}

type RulesView = {
  allowance: { hours: number | null; probation: boolean; canIncrease: boolean; explanation: string };
  schedule: { status: string | null; workflowStatus: string; hasBachelorProject: boolean; bachelorProjectSeason: string | null; mandatoryHours: number; remainingHours: number | null; hoursBlocked: boolean };
  bachelorEligibility: { eligible: boolean; explanation: string };
  mandatoryCourses: Array<{ code: string; creditHours: number | null; selected: boolean }>;
  eligibleCourses: Array<{ code: string; semester: number | null }>;
  validation: { isValid: boolean; issues: Array<{ code: string; message: string }> };
  canEdit: boolean;
  canRequestRemoval: boolean;
  student: { advisingReason: string | null; completedHours: number; currentSemester: number | null };
};

function viewOf(payload: { data?: RulesView }): RulesView {
  return payload.data as RulesView;
}

async function main() {
  await connectToDatabase();
  const advisorUser = await User.findOne({ email: "advisor@guc.edu.eg", role: "advisor" }).exec();
  if (!advisorUser) throw new Error("advisor@guc.edu.eg is missing");
  const courses = await Course.find().select("code title creditHours placements").lean().exec();
  const shaped = courses.map((course) => ({
    code: course.code,
    title: course.title,
    creditHours: course.creditHours ?? null,
    courseType: "core" as const,
    lectureHours: 0,
    tutorialHours: 0,
    labHours: 0,
    prerequisites: [] as string[],
    offeringSeasons: [] as string[],
    placements: course.placements ?? [],
  }));
  const early = shaped.filter((course) => {
    const placement = placementForMajor(course, "CS");
    return placement !== null && placement.semester >= 1 && placement.semester <= 6;
  });
  const english = shaped.filter((course) => isEnglishCourse(course)).map((course) => course.code);
  const earlyCodes = early.map((course) => course.code);
  const later = shaped
    .filter((course) => !earlyCodes.includes(course.code) && (course.creditHours ?? 0) >= 4)
    .sort((left, right) => left.code.localeCompare(right.code));
  const heavy = later.slice(0, 6).map((course) => course.code);
  if (heavy.length < 6) throw new Error("Need six later courses to fill a probation allowance");
  const attempt = (code: string) => ({ code, grade: "B", academicYear: "2025/2026", season: "Spring" as const });
  const passwordHash = await bcrypt.hash("Password1", 10);
  const assignedAt = new Date("2026-09-01T00:00:00.000Z");
  const fixtures = [
    { studentId: "64-77003", fullName: "Layla Zero Fail", semester: 7, gpa: 2.2, standing: "good" as const, reason: "unattendedCourses" as const, hours: 90, failed: [] as string[], unattended: ["MATH 501"], completed: earlyCodes.filter((code) => code !== "MATH 501" && !english.includes(code)) },
    { studentId: "64-77004", fullName: "Omar Three Fails", semester: 8, gpa: 2.0, standing: "good" as const, reason: "moreThanTwoFailed" as const, hours: 110, failed: heavy.slice(0, 3), unattended: [] as string[], completed: earlyCodes },
    { studentId: "64-77005", fullName: "Hana Probation", semester: 7, gpa: 3.8, standing: "probation" as const, reason: "probation" as const, hours: 100, failed: heavy, unattended: [] as string[], completed: earlyCodes.filter((code) => !english.includes(code)) },
    { studentId: "64-77006", fullName: "Karim Complete", semester: 7, gpa: 2.6, standing: "good" as const, reason: "transfer" as const, hours: 130, failed: [] as string[], unattended: [] as string[], completed: earlyCodes },
  ];
  const ids = fixtures.map((fixture) => fixture.studentId);
  await MandatoryCourseRemovalRequest.deleteMany({ studentId: { $in: ids } }).exec();
  await Schedule.deleteMany({ studentId: { $in: ids } }).exec();
  for (const fixture of fixtures) {
    await User.updateOne(
      { studentId: fixture.studentId },
      {
        $set: {
          fullName: fixture.fullName,
          email: `${fixture.fullName.toLowerCase().split(" ")[0]}.rules@student.guc.edu.eg`,
          passwordHash,
          role: "advisingStudent",
          accountStatus: "active",
          faculty: "MET",
          major: "CS",
          currentSemester: fixture.semester,
          gpa: fixture.gpa,
          academicStanding: fixture.standing,
          advisingReason: fixture.reason,
          assignedAdvisorId: advisorUser._id,
          advisorHistory: [{ advisorId: advisorUser._id, assignedAt, unassignedAt: null }],
          workflowStatus: "notStarted",
          blockingStep: null,
          academicRecord: {
            completedHours: fixture.hours,
            completed: fixture.completed.map(attempt),
            current: [],
            remaining: [],
            failed: fixture.failed,
            unattended: fixture.unattended,
          },
          inAdvisingSystem: false,
          advisorRevision: 1,
          walletBalance: 0,
          resetOtp: null,
        },
        $setOnInsert: { studentId: fixture.studentId },
      },
      { upsert: true, runValidators: true }
    ).exec();
  }

  const advisor = await login("advisor@guc.edu.eg");
  const coordinator = await login("coordinator@guc.edu.eg");
  const administrator = await login("administrator@guc.edu.eg");
  check("staff can log in", advisor.status === 200 && coordinator.status === 200 && administrator.status === 200, `${advisor.status}/${coordinator.status}/${administrator.status}`);

  const layla = viewOf((await api(advisor.cookie, "GET", "/api/advising-students/64-77003/rules")).payload);
  check("59 unattended reason is shown", layla.student.advisingReason === "unattendedCourses", layla.student.advisingReason ?? "");
  check("59 semester 7 allowance is 28", layla.allowance.hours === 28 && layla.allowance.probation === false, String(layla.allowance.hours));
  check("59 workflow starts as not started", layla.schedule.workflowStatus === "notStarted", layla.schedule.workflowStatus);
  check("59 bachelor blocked when English is incomplete", layla.bachelorEligibility.eligible === false && layla.bachelorEligibility.explanation.includes("English"), layla.bachelorEligibility.explanation);

  const hanaResponse = await api(advisor.cookie, "GET", "/api/advising-students/64-77005/rules");
  const hana = viewOf(hanaResponse.payload);
  check("59 probation is 25% of 28, rounded up to 21", hana.allowance.hours === 21 && hana.allowance.probation === true && hana.allowance.canIncrease === false, hana.allowance.explanation);
  check("59 more-than-two-failed reason is shown", viewOf((await api(coordinator.cookie, "GET", "/api/advising-students/64-77004/rules")).payload).student.advisingReason === "moreThanTwoFailed");
  const adminRead = await api(administrator.cookie, "GET", "/api/advising-students/64-77005/rules");
  check("59 administrator can read the rules", adminRead.status === 200 && viewOf(adminRead.payload).canEdit === false, String(adminRead.status));

  const blockedProject = await api(advisor.cookie, "PUT", "/api/advising-students/64-77003/rules/bachelor-project", { season: "Winter", companionCodes: [] });
  check("60 ineligible student cannot receive the project", blockedProject.status === 422, `${blockedProject.status} ${blockedProject.payload.error ?? ""}`);

  const karimRules = viewOf((await api(advisor.cookie, "GET", "/api/advising-students/64-77006/rules")).payload);
  const cores = karimRules.eligibleCourses.length >= 0
    ? (await api(advisor.cookie, "GET", "/api/advising-students/64-77006/rules")).payload
    : null;
  const choices = (cores?.data?.companionChoices ?? []) as Array<{ code: string; kind: string }>;
  const coreCodes = choices.filter((course) => course.kind === "core").slice(0, 3).map((course) => course.code);
  const humanityCodes = choices.filter((course) => course.kind === "humanity").map((course) => course.code);
  check("60 at least two unfinished core companions exist", coreCodes.length >= 3, coreCodes.join(", "));
  const tooManyCores = await api(coordinator.cookie, "PUT", "/api/advising-students/64-77006/rules/bachelor-project", { season: "Spring", companionCodes: coreCodes });
  check("60 a third core course is refused", tooManyCores.status === 422, `${tooManyCores.status} ${tooManyCores.payload.error ?? ""}`);
  const savedProject = await api(coordinator.cookie, "PUT", "/api/advising-students/64-77006/rules/bachelor-project", {
    season: "Spring",
    companionCodes: [...coreCodes.slice(0, 2), ...humanityCodes.slice(0, Math.min(2, humanityCodes.length))],
  });
  const savedView = viewOf(savedProject.payload);
  check("60 coordinator can save Spring with two cores", savedProject.status === 200 && savedView.schedule.hasBachelorProject === true && savedView.schedule.bachelorProjectSeason === "Spring", `${savedProject.status} ${savedProject.payload.error ?? ""}`);
  check("60 saved companions report unpublished offerings and missing slots", savedView.validation.issues.some((issue) => issue.code === "unpublished-offering") && savedView.validation.issues.some((issue) => issue.code === "missing-slot"), savedView.validation.issues.map((issue) => issue.code).join(", "));
  const companionHours = [...coreCodes.slice(0, 2), ...humanityCodes.slice(0, 1)]
    .reduce((sum, code) => sum + (shaped.find((course) => course.code === code)?.creditHours ?? 0), 0);
  check("60 two legal companions stay inside a 28-hour allowance", companionHours <= 28, String(companionHours));
  const removedProject = await api(advisor.cookie, "PUT", "/api/advising-students/64-77006/rules/bachelor-project", { remove: true });
  check("60 the project can be removed from the draft", removedProject.status === 200 && viewOf(removedProject.payload).schedule.hasBachelorProject === false, String(removedProject.status));

  const mandatoryCodes = hana.mandatoryCourses.map((course) => course.code);
  const selectedMandatory = await api(advisor.cookie, "PUT", "/api/advising-students/64-77005/rules/mandatory", { courseCodes: mandatoryCodes });
  const mandatoryView = viewOf(selectedMandatory.payload);
  check("63 mandatory courses consume the allowance", selectedMandatory.status === 200 && mandatoryView.schedule.mandatoryHours >= 21 && mandatoryView.schedule.remainingHours === 0 && mandatoryView.schedule.hoursBlocked === true, `used ${mandatoryView.schedule.mandatoryHours}, left ${mandatoryView.schedule.remainingHours}`);
  check("63 and 79 hours over a probation allowance cannot be increased", mandatoryView.validation.issues.some((issue) => issue.code === "credit-hours" && issue.message.includes("cannot be increased")), mandatoryView.validation.issues.map((issue) => issue.message).join(" | "));
  const unknownMandatory = await api(coordinator.cookie, "PUT", "/api/advising-students/64-77005/rules/mandatory", { courseCodes: ["NOT 999"] });
  check("63 a course that is not mandatory is refused", unknownMandatory.status === 422, String(unknownMandatory.status));

  const secondOnZero = await api(advisor.cookie, "POST", "/api/advising-students/64-77003/rules/removal-requests", { courseCode: "MATH 501", reason: "secondMakeup", explanation: "Layla has no failed courses." });
  check("64 second makeup is refused with zero failed courses", secondOnZero.status === 422, `${secondOnZero.status} ${secondOnZero.payload.error ?? ""}`);
  const hoursOnLayla = await api(advisor.cookie, "POST", "/api/advising-students/64-77003/rules/removal-requests", { courseCode: "MATH 501", reason: "completed157Hours", explanation: "Layla has only 90 completed hours." });
  check("64 the 157-hour reason is refused under 157 hours", hoursOnLayla.status === 422, `${hoursOnLayla.status} ${hoursOnLayla.payload.error ?? ""}`);
  const restricted = await api(advisor.cookie, "POST", "/api/advising-students/64-77003/rules/removal-requests", { courseCode: "MATH 501", reason: "restrictedCoursePair", explanation: "MATH 501 clashes with a restricted pair this term." });
  check("64 a restricted-pair request is accepted", restricted.status === 200, `${restricted.status} ${restricted.payload.error ?? ""}`);
  check("59 workflow becomes pending approval from the request", viewOf(restricted.payload).schedule.workflowStatus === "pendingApproval", viewOf(restricted.payload).schedule.workflowStatus);
  const storedWorkflow = await User.findOne({ studentId: "64-77003" }).select("workflowStatus").lean().exec();
  check("59 workflow is calculated rather than written onto the student", storedWorkflow?.workflowStatus === "notStarted", storedWorkflow?.workflowStatus ?? "");
  const duplicate = await api(advisor.cookie, "POST", "/api/advising-students/64-77003/rules/removal-requests", { courseCode: "MATH 501", reason: "firstMakeup", explanation: "A second request should not open." });
  check("64 one pending request per course", duplicate.status === 409, String(duplicate.status));
  const coordinatorRemoval = await api(coordinator.cookie, "POST", "/api/advising-students/64-77004/rules/removal-requests", { courseCode: heavy[0], reason: "firstMakeup", explanation: "Coordinators do not submit these." });
  check("64 a coordinator cannot submit a removal", coordinatorRemoval.status === 403, String(coordinatorRemoval.status));
  const secondOnThree = await api(advisor.cookie, "POST", "/api/advising-students/64-77004/rules/removal-requests", { courseCode: heavy[0], reason: "secondMakeup", explanation: "Omar has three failed courses." });
  check("64 second makeup is refused with three failed courses", secondOnThree.status === 422, `${secondOnThree.status} ${secondOnThree.payload.error ?? ""}`);
  const firstMakeup = await api(advisor.cookie, "POST", "/api/advising-students/64-77004/rules/removal-requests", { courseCode: heavy[0], reason: "firstMakeup", explanation: "Everyone receives a first makeup." });
  check("64 first makeup is always available", firstMakeup.status === 200, `${firstMakeup.status} ${firstMakeup.payload.error ?? ""}`);
  const adminWrite = await api(administrator.cookie, "PUT", "/api/advising-students/64-77005/rules/mandatory", { courseCodes: [] });
  check("administrator cannot edit the schedule", adminWrite.status === 403, String(adminWrite.status));

  const omarSaved = await api(advisor.cookie, "PUT", "/api/advising-students/64-77004/rules/mandatory", { courseCodes: heavy.slice(0, 3) });
  check("63 advisor can select the mandatory courses", omarSaved.status === 200 && viewOf(omarSaved.payload).mandatoryCourses.filter((course) => course.selected).length === 3, String(omarSaved.status));
  await Schedule.updateOne({ studentId: "64-77004" }, { $set: { status: "processed" } }).exec();
  const locked = await api(advisor.cookie, "PUT", "/api/advising-students/64-77004/rules/mandatory", { courseCodes: heavy.slice(0, 3) });
  check("edits stop once the schedule is processed", locked.status === 409, `${locked.status} ${locked.payload.error ?? ""}`);
  await Schedule.updateOne({ studentId: "64-77004" }, { $set: { status: "draft" } }).exec();

  const queue = await api(coordinator.cookie, "GET", "/api/mandatory-course-removals");
  const rows = (queue.payload.data?.rows ?? []) as Array<{ id: string; studentId: string; courseCode: string; advisorName: string; advisorEmail: string; status: string }>;
  const advisors = (queue.payload.data?.advisors ?? []) as Array<{ id: string; email: string }>;
  check("65 coordinator sees the removal list", queue.status === 200 && rows.some((row) => row.studentId === "64-77003") && rows.some((row) => row.studentId === "64-10001"), String(queue.status));
  const advisorQueue = await api(advisor.cookie, "GET", "/api/mandatory-course-removals");
  check("65 an advisor cannot open the coordinator queue", advisorQueue.status === 403, String(advisorQueue.status));
  const byStudent = await api(coordinator.cookie, "GET", "/api/mandatory-course-removals?search=64-77004");
  const byCourse = await api(coordinator.cookie, "GET", "/api/mandatory-course-removals?search=" + encodeURIComponent(heavy[0]));
  const byEmail = await api(coordinator.cookie, "GET", "/api/mandatory-course-removals?search=advisor@guc.edu.eg");
  check("66 search by student ID", (byStudent.payload.data?.rows ?? []).every((row: { studentId: string }) => row.studentId === "64-77004") && (byStudent.payload.data?.rows ?? []).length > 0);
  check("66 search by course code", (byCourse.payload.data?.rows ?? []).every((row: { courseCode: string }) => row.courseCode === heavy[0]) && (byCourse.payload.data?.rows ?? []).length > 0);
  check("66 search by advisor email", (byEmail.payload.data?.rows ?? []).length > 0 && (byEmail.payload.data?.rows ?? []).every((row: { advisorEmail: string }) => row.advisorEmail === "advisor@guc.edu.eg"));
  const advisorId = advisors.find((item) => item.email === "advisor@guc.edu.eg")?.id ?? "";
  const filtered = await api(coordinator.cookie, "GET", `/api/mandatory-course-removals?advisorId=${advisorId}&status=pending&fromDate=2026-11-10&toDate=2026-11-10`);
  const filteredRows = (filtered.payload.data?.rows ?? []) as Array<{ studentId: string; status: string; submittedAt: string }>;
  check("67 filter by advisor, pending status, and today", filtered.status === 200 && filteredRows.length > 0 && filteredRows.every((row) => row.status === "pending") && filteredRows.some((row) => row.studentId === "64-77003") && filteredRows.every((row) => row.studentId !== "64-10001"), filteredRows.map((row) => row.studentId).join(", "));
  const laylaRow = rows.find((row) => row.studentId === "64-77003");
  const details = await api(coordinator.cookie, "GET", `/api/mandatory-course-removals/${laylaRow?.id}`);
  check("68 details open from a listed request", details.status === 200 && details.payload.data?.courseCode === "MATH 501" && details.payload.data?.explanation?.includes("restricted"), `${details.status} ${details.payload.data?.courseCode ?? ""}`);
  const rejected = await api(coordinator.cookie, "PATCH", `/api/mandatory-course-removals/${laylaRow?.id}`, { status: "rejected", note: "The pair explanation is not enough." });
  const laylaAfterReject = viewOf((await api(advisor.cookie, "GET", "/api/advising-students/64-77003/rules")).payload);
  check("69 rejection leaves the course mandatory", rejected.status === 200 && rejected.payload.data?.status === "rejected" && laylaAfterReject.mandatoryCourses.some((course) => course.code === "MATH 501"), rejected.payload.data?.status ?? "");
  const decidedAgain = await api(coordinator.cookie, "PATCH", `/api/mandatory-course-removals/${laylaRow?.id}`, { status: "approved", note: "This request is already closed." });
  check("69 a closed request cannot be decided again", decidedAgain.status === 409, String(decidedAgain.status));
  const omarRow = rows.find((row) => row.studentId === "64-77004" && row.courseCode === heavy[0]);
  const approved = await api(coordinator.cookie, "PATCH", `/api/mandatory-course-removals/${omarRow?.id}`, { status: "approved", note: "First makeup removes this course." });
  const omarAfter = viewOf((await api(advisor.cookie, "GET", "/api/advising-students/64-77004/rules")).payload);
  const omarSchedule = await Schedule.findOne({ studentId: "64-77004" }).select("selectedCourses").lean().exec();
  check("69 approval removes the course from the mandatory list and the draft", approved.status === 200 && !omarAfter.mandatoryCourses.some((course) => course.code === heavy[0]) && !(omarSchedule?.selectedCourses ?? []).some((course: { courseCode: string }) => course.courseCode === heavy[0]), approved.payload.error ?? "");
  const mariam = await MandatoryCourseRemovalRequest.findById("6ae4c1252e0d707e21f47d58").select("status").lean().exec();
  check("Mariam's existing request is still pending", mariam?.status === "pending", mariam?.status ?? "missing");

  const karimEligible = viewOf((await api(advisor.cookie, "GET", "/api/advising-students/64-77006/rules")).payload);
  check("70 completed early courses are excluded", earlyCodes.every((code) => !karimEligible.eligibleCourses.some((course) => course.code === code)));
  check("70 eligible courses stay within semester progression", karimEligible.eligibleCourses.length > 0 && karimEligible.eligibleCourses.every((course) => (course.semester ?? 99) <= 8), `count ${karimEligible.eligibleCourses.length}`);
  check("70 eligible courses are not the mandatory list", karimEligible.eligibleCourses.every((course) => !karimEligible.mandatoryCourses.some((mandatory) => mandatory.code === course.code)));

  const omitted = hana.mandatoryCourses.map((course) => course.code).slice(1);
  const omittedSave = await api(advisor.cookie, "PUT", "/api/advising-students/64-77005/rules/mandatory", { courseCodes: omitted });
  check("79 a mandatory course left off the draft is reported", viewOf(omittedSave.payload).validation.issues.some((issue) => issue.code === "missing-mandatory"), viewOf(omittedSave.payload).validation.issues.map((issue) => issue.code).join(", "));

  const withPrereq = await Course.findOne({ prerequisites: { $elemMatch: { $nin: ["X", ...earlyCodes] } } }).select("code prerequisites").lean().exec();
  const karimSchedule = await Schedule.findOne({ studentId: "64-77006" }).exec();
  if (karimSchedule && withPrereq) {
    karimSchedule.set("selectedCourses", [{ courseCode: withPrereq.code, inclusion: "eligible" }]);
    karimSchedule.assignedSlots = [
      { courseCode: withPrereq.code, slotId: "not-a-published-slot", type: "lecture", day: "Saturday", startTime: "08:30", endTime: "10:00", room: "H1" },
      { courseCode: "CSEN 1002", slotId: "also-not-published", type: "lecture", day: "Saturday", startTime: "09:00", endTime: "10:30", room: "H2" },
    ] as never;
    await karimSchedule.save();
    const flagged = viewOf((await api(advisor.cookie, "GET", "/api/advising-students/64-77006/rules")).payload);
    check("79 unmet prerequisites are reported", flagged.validation.issues.some((issue) => issue.code === "prerequisite"), flagged.validation.issues.map((issue) => issue.message).join(" | "));
    check("79 a slot missing from the offering is reported", flagged.validation.issues.some((issue) => issue.message.includes("not-a-published-slot")));
    check("79 overlapping meetings are reported", flagged.validation.issues.some((issue) => issue.code === "clash"), flagged.validation.issues.map((issue) => issue.code).join(", "));
  } else {
    check("79 prerequisite fixture course exists", false, "no course with an unmet prerequisite");
  }

  const termId = karimSchedule?.term;
  const offering = termId
    ? await CourseOffering.findOne({ term: termId, isPublished: true, "slots.0": { $exists: true } }).exec()
    : null;
  const slot = offering?.slots?.[0];
  if (offering && slot && karimSchedule) {
    const originalRemaining = slot.remainingCapacity;
    await CourseOffering.updateOne(
      { _id: offering._id },
      { $set: { "slots.$[slot].remainingCapacity": -1 } },
      { arrayFilters: [{ "slot.slotId": slot.slotId }] }
    ).exec();
    try {
      karimSchedule.assignedSlots = [{
        courseCode: offering.courseCode,
        slotId: slot.slotId,
        type: String(slot.type).toLowerCase(),
        day: slot.day,
        startTime: slot.startTime,
        endTime: slot.endTime,
        room: slot.room,
      }] as never;
      karimSchedule.set("selectedCourses", [{ courseCode: offering.courseCode, inclusion: "eligible" }]);
      await karimSchedule.save();
      const capacityView = viewOf((await api(advisor.cookie, "GET", `/api/advising-students/64-77006/rules?termId=${String(termId)}`)).payload);
      check("79 an over-capacity slot is reported", capacityView.validation.issues.some((issue) => issue.code === "capacity"), capacityView.validation.issues.map((issue) => `${issue.code}: ${issue.message}`).join(" | "));
    } finally {
      await CourseOffering.updateOne(
        { _id: offering._id },
        { $set: { "slots.$[slot].remainingCapacity": originalRemaining } },
        { arrayFilters: [{ "slot.slotId": slot.slotId }] }
      ).exec();
    }
  } else {
    check("79 capacity fixture offering exists", false);
  }

  console.log(`Passed ${passes.length}`);
  for (const failure of failures) console.log(`FAILED ${failure}`);
  if (humanityCodes.length < 2) console.log(`NOTE only ${humanityCodes.length} unfinished humanity companion exists, so two humanities could not be saved together.`);
  process.exit(failures.length === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : error);
  process.exit(1);
});
