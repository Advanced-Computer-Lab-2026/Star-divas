import type { ICourseOffering } from "@/types/courseOffering.types";

export interface MockTerm {
    id: string;
    name: string;
    season: "Winter" | "Spring" | "Summer";
    year: string;
}

export const DUMMY_TERMS: MockTerm[] = [
    {
        id: "6701a2b3c4d5e6f7a8b9c0d1",
        name: "Winter 2026 (Active)",
        season: "Winter",
        year: "2026/2027",
    },
    {
        id: "6701a2b3c4d5e6f7a8b9c0d3",
        name: "Summer 2026",
        season: "Summer",
        year: "2025/2026",
    },
    {
        id: "6701a2b3c4d5e6f7a8b9c0d4",
        name: "Winter 2027 (Upcoming)",
        season: "Winter",
        year: "2027/2028",
    },
];

export const DUMMY_OFFERINGS_BY_TERM: Record<string, ICourseOffering[]> = {
    // Winter 2026
    "6701a2b3c4d5e6f7a8b9c0d1": [
        {
            _id: "6701a2b3c4d5e6f7a8b9c701",
            academicYear: "2026/2027",
            term: "6701a2b3c4d5e6f7a8b9c0d1",
            season: "Winter",
            courseId: "6701a2b3c4d5e6f7a8b9c0ad",
            courseCode: "CSEN 701 - Embedded Systems",
            isPublished: true,
            instructors: ["Dr. Mohamed Ashour"],
            eligibleCohorts: [{ major: "CS", semester: 7 }],
            slots: [
                {
                    slotId: "CSEN701-LEC-G1",
                    type: "lecture",
                    groupNumber: 1,
                    day: "Saturday",
                    startTime: "08:15",
                    endTime: "09:45",
                    room: "Hall H15",
                    maxCapacity: 90,
                    assignedCount: 60,
                    remainingCapacity: 30,
                },
                {
                    slotId: "CSEN701-LAB-G1",
                    type: "lab",
                    groupNumber: 1,
                    day: "Monday",
                    startTime: "11:45",
                    endTime: "13:15",
                    room: "Lab C3.104",
                    maxCapacity: 28,
                    assignedCount: 20,
                    remainingCapacity: 8,
                },
            ],
        },
        {
            _id: "6701a2b3c4d5e6f7a8b9c703",
            academicYear: "2026/2027",
            term: "6701a2b3c4d5e6f7a8b9c0d1",
            season: "Winter",
            courseId: "6701a2b3c4d5e6f7a8b9c0ae",
            courseCode: "CSEN 703 - Analysis and Design of Algorithms",
            isPublished: true,
            instructors: ["Dr. Slim Abdennadher"],
            eligibleCohorts: [
                { major: "CS", semester: 7 },
                { major: "DMET", semester: 7 },
            ],
            slots: [
                {
                    slotId: "CSEN703-LEC-G1",
                    type: "lecture",
                    groupNumber: 1,
                    day: "Sunday",
                    startTime: "10:00",
                    endTime: "11:30",
                    room: "Hall H12",
                    maxCapacity: 110,
                    assignedCount: 85,
                    remainingCapacity: 25,
                },
                {
                    slotId: "CSEN703-TUT-G1",
                    type: "tutorial",
                    groupNumber: 1,
                    day: "Wednesday",
                    startTime: "08:15",
                    endTime: "09:45",
                    room: "Room C5.101",
                    maxCapacity: 30,
                    assignedCount: 25,
                    remainingCapacity: 5,
                },
            ],
        },
    ],
};
