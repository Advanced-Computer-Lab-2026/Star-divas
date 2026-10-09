"use client";

import React, { useId, useRef, useState } from "react";
import {
    SLOT_TYPES,
    SlotType,
    TIMETABLE_DAYS,
    TimetableDay,
} from "@/constants";
import TextField from "@/components/ui/textField";
import DropDown from "@/components/ui/dropDown";
import FilterChip, { ChipGroup } from "@/components/ui/filterChip";
import SecondaryButton from "@/components/ui/secondaryButton";
import SlotTypeBadge from "@/components/shared/slotTypeBadge";
import { cx } from "@/utils/classNames";
import {
    validateTimeFormat,
    timeToMinutes,
    checkSlotCollisions,
} from "@/utils/slot.utils";

/**
 * Data shape captured by the SlotBuilderCard when creating or configuring a slot.
 * 
 * NOTE: `assignedCount` and `remainingCapacity` (per Requirement 22 & 23) are deliberately
 * excluded as user inputs here:
 * 1. At creation time (Req 22), `assignedCount` is initialized to 0 by the backend/database,
 *    as no students are enrolled in a new offering.
 * 2. `remainingCapacity` is strictly system-calculated (`maxCapacity - assignedCount`) via
 *    the pre-save hook in `src/models/CourseOffering.ts` and must not be manually entered by the admin.
 */
export interface SlotFormData {
    id: string;
    slotId?: string;
    type: SlotType;
    groupNumber: number;
    day: TimetableDay;
    startTime: string;
    endTime: string;
    room: string;
    maxCapacity: number;
    assignedCount?: number;
    remainingCapacity?: number;
}

export interface SlotBuilderCardProps {
    /**
     * Callback triggered when a valid slot is created.
     */
    onAddSlot?: (slot: SlotFormData) => void;

    /**
     * Optional pre-filled slot data for editing an existing slot.
     */
    initialData?: Partial<SlotFormData>;

    /**
     * List of existing slots in the offering used to validate timetable & room collisions.
     */
    existingSlots?: SlotFormData[];

    /**
     * Optional cancel or close callback.
     */
    onCancel?: () => void;

    /**
     * Additional CSS classes for outer container.
     */
    className?: string;
}

const COMMON_GUC_TIME_SLOTS = [
    { label: "Slot 1 (08:15 - 09:45)", start: "08:15", end: "09:45" },
    { label: "Slot 2 (10:00 - 11:30)", start: "10:00", end: "11:30" },
    { label: "Slot 3 (11:45 - 13:15)", start: "11:45", end: "13:15" },
    { label: "Slot 4 (13:45 - 15:15)", start: "13:45", end: "15:15" },
    { label: "Slot 5 (15:45 - 17:15)", start: "15:45", end: "17:15" },
];

/**
 * Reusable Slot Builder Card (Requirement 22 & 23).
 * Used inside course offering creation to configure lecture, tutorial, and lab slots.
 * Features:
 * - Comprehensive time validation (hours <= 23, minutes <= 59, start < end)
 * - Group schedule collision detection (same group at overlapping day/time)
 * - Room conflict detection (same room booked at overlapping day/time)
 * - Type selection (Lecture, Tutorial, Lab) with neutral badge styling
 * - Standard GUC time presets
 */
export default function SlotBuilderCard({
    onAddSlot,
    initialData,
    existingSlots = [],
    onCancel,
    className = "",
}: SlotBuilderCardProps) {
    const [type, setType] = useState<SlotType>(initialData?.type ?? "lecture");
    const [groupNumber, setGroupNumber] = useState<number | string>(initialData?.groupNumber ?? 1);
    const [day, setDay] = useState<TimetableDay>(initialData?.day ?? "Saturday");
    const [startTime, setStartTime] = useState<string>(initialData?.startTime ?? "08:15");
    const [endTime, setEndTime] = useState<string>(initialData?.endTime ?? "09:45");
    const [room, setRoom] = useState<string>(initialData?.room ?? "");
    const [maxCapacity, setMaxCapacity] = useState<number | string>(initialData?.maxCapacity ?? 30);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const presetsLabelId = useId();
    const formRef = useRef<HTMLFormElement>(null);

    const scrollToBuilderError = () => {
        setTimeout(() => {
            if (!formRef.current) return;
            const errorElement = formRef.current.querySelector<HTMLElement>(
                ".border-error-border, .text-error"
            );
            if (errorElement) {
                errorElement.scrollIntoView({ behavior: "smooth", block: "center" });
            }
        }, 50);
    };

    const handleQuickTimeSelect = (start: string, end: string) => {
        setStartTime(start);
        setEndTime(end);
    };

    const validate = (): { isValid: boolean; parsedGroup: number; parsedCapacity: number } => {
        const newErrors: Record<string, string> = {};

        // 1. Room field basic check
        const normalizedRoom = room.trim().toUpperCase();
        if (!normalizedRoom) {
            newErrors.room = "Room is required (e.g. H12, C3.201)";
        }

        // 2. Numerical values check (allowing backspacing during typing, validating on submit)
        const parsedGroup = typeof groupNumber === "string" ? parseInt(groupNumber.trim(), 10) : groupNumber;
        if (isNaN(parsedGroup) || parsedGroup < 1) {
            newErrors.groupNumber = "Group number must be >= 1";
        }

        const parsedCapacity = typeof maxCapacity === "string" ? parseInt(String(maxCapacity).trim(), 10) : maxCapacity;
        if (isNaN(parsedCapacity) || parsedCapacity < 1) {
            newErrors.maxCapacity = "Max capacity must be >= 1";
        } else if (initialData?.assignedCount !== undefined && parsedCapacity < initialData.assignedCount) {
            newErrors.maxCapacity = `Capacity cannot be reduced below assigned students count (${initialData.assignedCount})`;
        }

        // 3. Precise 24h Time checks (hours > 23 or mins > 59)
        const startTimeError = validateTimeFormat(startTime);
        if (startTimeError) {
            newErrors.startTime = startTimeError;
        }

        const endTimeError = validateTimeFormat(endTime);
        if (endTimeError) {
            newErrors.endTime = endTimeError;
        }

        // 4. Time ordering check
        let isTimeRangeValid = false;
        let startMin = 0;
        let endMin = 0;

        if (!startTimeError && !endTimeError) {
            startMin = timeToMinutes(startTime);
            endMin = timeToMinutes(endTime);

            if (startMin >= endMin) {
                newErrors.endTime = "End time must be after start time";
            } else {
                isTimeRangeValid = true;
            }
        }

        // 5. Collision checks against existing slots in this offering
        if (isTimeRangeValid && !isNaN(parsedGroup) && parsedGroup >= 1) {
            const collisionResult = checkSlotCollisions(
                {
                    id: initialData?.id,
                    type,
                    groupNumber: parsedGroup,
                    day,
                    startTime,
                    endTime,
                    room: normalizedRoom,
                },
                existingSlots
            );

            if (collisionResult.groupConflict) {
                newErrors.groupNumber = collisionResult.groupConflict.message;
            }
            if (collisionResult.roomConflict) {
                newErrors.room = collisionResult.roomConflict.message;
            }
        }

        setErrors(newErrors);
        return {
            isValid: Object.keys(newErrors).length === 0,
            parsedGroup: isNaN(parsedGroup) ? 1 : parsedGroup,
            parsedCapacity: isNaN(parsedCapacity) ? 30 : parsedCapacity,
        };
    };

    const handleSave = () => {
        const { isValid, parsedGroup, parsedCapacity } = validate();
        if (!isValid) {
            scrollToBuilderError();
            return;
        }

        const newSlot: SlotFormData = {
            id: initialData?.id ?? `slot-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            slotId: initialData?.slotId,
            type,
            groupNumber: parsedGroup,
            day,
            startTime: startTime.trim(),
            endTime: endTime.trim(),
            room: room.trim().toUpperCase(),
            maxCapacity: parsedCapacity,
            assignedCount: initialData?.assignedCount ?? 0,
            remainingCapacity: parsedCapacity - (initialData?.assignedCount ?? 0),
        };

        onAddSlot?.(newSlot);

        // Reset form for next slot if creating new
        if (!initialData) {
            setGroupNumber((prev) => (typeof prev === "number" ? prev + 1 : 1));
            setRoom("");
            setErrors({});
        }
    };

    return (
        <form
            ref={formRef}
            onSubmit={(e) => {
                e.preventDefault();
                handleSave();
            }}
            className={cx(
                "bg-canvas border border-hairline rounded-md p-6 text-left",
                className
            )}
        >
            <div className="flex items-center justify-between gap-3 pb-3 mb-4 border-b border-hairline">
                <div className="flex items-center gap-3">
                    <h4 className="text-base font-medium text-ink">
                        {initialData ? "Edit slot" : "Configure new slot"}
                    </h4>
                    <SlotTypeBadge type={type} dot />
                </div>
            </div>

            {/* Form Fields Grid */}
            <div className="space-y-4">
                {/* Row 1: Type, Group Number, Day */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <DropDown
                        label="Slot type"
                        value={type}
                        onChange={(e) => setType(e.target.value as SlotType)}
                        options={SLOT_TYPES.map((t) => ({
                            label: t.charAt(0).toUpperCase() + t.slice(1),
                            value: t,
                        }))}
                    />

                    <TextField
                        label="Group number"
                        type="number"
                        min={1}
                        value={groupNumber}
                        error={errors.groupNumber}
                        onChange={(e) => setGroupNumber(e.target.value)}
                    />

                    <DropDown
                        label="Day of week"
                        value={day}
                        onChange={(e) => setDay(e.target.value as TimetableDay)}
                        options={TIMETABLE_DAYS.map((d) => ({ label: d, value: d }))}
                    />
                </div>

                {/* Quick Time Preset Buttons */}
                <div>
                    <span id={presetsLabelId} className="block text-sm font-medium text-ink mb-2">
                        Standard GUC time slots
                    </span>
                    <ChipGroup role="group" aria-labelledby={presetsLabelId}>
                        {COMMON_GUC_TIME_SLOTS.map((slot) => {
                            const isSelected = startTime === slot.start && endTime === slot.end;
                            return (
                                <FilterChip
                                    key={slot.start}
                                    selected={isSelected}
                                    aria-pressed={isSelected}
                                    onClick={() => handleQuickTimeSelect(slot.start, slot.end)}
                                >
                                    {slot.label}
                                </FilterChip>
                            );
                        })}
                    </ChipGroup>
                </div>

                {/* Row 2: Start Time, End Time, Room, Max Capacity */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <TextField
                        label="Start time (24h)"
                        placeholder="08:15"
                        value={startTime}
                        error={errors.startTime}
                        onChange={(e) => setStartTime(e.target.value)}
                    />

                    <TextField
                        label="End time (24h)"
                        placeholder="09:45"
                        value={endTime}
                        error={errors.endTime}
                        onChange={(e) => setEndTime(e.target.value)}
                    />

                    <TextField
                        label="Room or hall"
                        placeholder="e.g. H12 / C3.201"
                        value={room}
                        error={errors.room}
                        onChange={(e) => setRoom(e.target.value)}
                    />

                    <TextField
                        label="Max capacity"
                        type="number"
                        min={initialData?.assignedCount !== undefined && initialData.assignedCount > 0 ? initialData.assignedCount : 1}
                        placeholder="e.g. 30"
                        value={maxCapacity}
                        error={errors.maxCapacity}
                        helperText={
                            initialData?.assignedCount !== undefined && initialData.assignedCount > 0
                                ? `Assigned students: ${initialData.assignedCount} (minimum limit)`
                                : undefined
                        }
                        onChange={(e) => setMaxCapacity(e.target.value)}
                    />
                </div>
            </div>

            {/* Action Bar */}
            <div className="flex flex-wrap items-center justify-end gap-2 mt-6 pt-4 border-t border-hairline">
                {onCancel ? (
                    <SecondaryButton size="md" onClick={onCancel}>Cancel</SecondaryButton>
                ) : null}
                <SecondaryButton size="md" type="submit">
                    {initialData ? "Update slot" : "Add slot to offering"}
                </SecondaryButton>
            </div>
        </form>
    );
}

export { SlotBuilderCard };
