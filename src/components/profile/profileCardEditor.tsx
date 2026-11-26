"use client";

/**
 * The editable top card of /profile: photo, name, role, bio and, for staff, room and
 * free hours. A pencil FAB switches to edit mode with Material 3 filled fields and a
 * Save / Cancel row. Data lives in `user_profiles` via /api/profile/me/details.
 */
import React, { useEffect, useRef, useState } from "react";
import Alert from "@/components/ui/alert";
import FilledTextField from "@/components/ui/filledTextField";
import {
    PROFILE_BIO_MAX, PROFILE_FREE_HOURS_MAX, PROFILE_PHOTO_SIZE_PX, PROFILE_ROOM_MAX, TIMETABLE_DAYS, USER_ROLE_LABELS,
    type TimetableDay, type UserRole,
} from "@/constants";
import type { FreeHourSlot, OwnProfileCard } from "@/types/userProfile.types";
import { cx } from "@/utils/classNames";
import ProfileAvatar from "./profileAvatar";
import ProfileFreeHours from "./profileFreeHours";

interface Draft { bio: string; photo: string | null; roomNumber: string; freeHours: FreeHourSlot[] }

const toDraft = (card: OwnProfileCard): Draft => ({
    bio: card.bio, photo: card.photo, roomNumber: card.roomNumber ?? "", freeHours: card.freeHours ?? [],
});

const filledButton = "inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-medium text-on-primary active:bg-primary-active disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring";
const textButton = "inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-full px-3 text-sm font-medium text-primary active:bg-primary-container disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring";
const tonalButton = "inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-full bg-secondary-container px-4 text-sm font-medium text-on-secondary-container active:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring";

/** Center-crop and resize to a square JPEG so the stored photo stays small. */
async function resizePhoto(file: File): Promise<string> {
    const bitmap = await createImageBitmap(file);
    const side = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = PROFILE_PHOTO_SIZE_PX;
    canvas.height = PROFILE_PHOTO_SIZE_PX;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("no canvas");
    context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, PROFILE_PHOTO_SIZE_PX, PROFILE_PHOTO_SIZE_PX);
    bitmap.close();
    return canvas.toDataURL("image/jpeg", 0.85);
}

function slotError(slots: FreeHourSlot[], index: number): string | null {
    const slot = slots[index];
    if (!slot.start || !slot.end) return "Pick a start and end time";
    if (slot.start >= slot.end) return "End time must be after start time";
    const clash = slots.some((other, i) => i !== index && other.day === slot.day && other.start < slot.end && slot.start < other.end);
    return clash ? `Overlaps another slot on ${slot.day}` : null;
}

export default function ProfileCardEditor({ fullName, email, role, children, aside }: {
    fullName: string; email: string; role: UserRole;
    /** Read-only sections under About in view mode (e.g. a student's academic details). */
    children?: React.ReactNode;
    /** Read-only sections for the right column in view mode (e.g. schedule and advisor). */
    aside?: React.ReactNode;
}) {
    const [card, setCard] = useState<OwnProfileCard | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState<Draft | null>(null);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [photoError, setPhotoError] = useState<string | null>(null);
    const [savedNotice, setSavedNotice] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const fileRef = useRef<HTMLInputElement>(null);
    const firstFieldRef = useRef<HTMLTextAreaElement>(null);

    useEffect(() => {
        const controller = new AbortController();
        fetch("/api/profile/me/details", { credentials: "same-origin", cache: "no-store", signal: controller.signal })
            .then(async (response) => {
                const result = await response.json().catch(() => ({}));
                if (controller.signal.aborted) return;
                if (response.ok) { setCard(result.data); setLoadError(null); }
                else setLoadError(result.error ?? "Unable to load your profile details.");
            })
            .catch(() => { if (!controller.signal.aborted) setLoadError("Unable to load your profile details. Check your connection."); });
        return () => controller.abort();
    }, [attempt]);

    useEffect(() => {
        if (!savedNotice) return;
        const timer = window.setTimeout(() => setSavedNotice(false), 3000);
        return () => window.clearTimeout(timer);
    }, [savedNotice]);

    useEffect(() => { if (editing) firstFieldRef.current?.focus(); }, [editing]);

    const startEditing = () => {
        if (!card) return;
        setDraft(toDraft(card));
        setSaveError(null);
        setPhotoError(null);
        setEditing(true);
    };
    const cancel = () => { setEditing(false); setDraft(null); setSaveError(null); setPhotoError(null); };

    const staff = card?.canSetOfficeDetails ?? false;
    const slotErrors = draft ? draft.freeHours.map((_, index) => slotError(draft.freeHours, index)) : [];
    const dirty = Boolean(card && draft && JSON.stringify(toDraft(card)) !== JSON.stringify(draft));
    const invalid = slotErrors.some(Boolean);

    const update = (patch: Partial<Draft>) => setDraft((current) => current ? { ...current, ...patch } : current);
    const updateSlot = (index: number, patch: Partial<FreeHourSlot>) =>
        update({ freeHours: draft!.freeHours.map((slot, i) => i === index ? { ...slot, ...patch } : slot) });

    const onPhoto = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { setPhotoError("Choose a JPEG, PNG or WebP image."); return; }
        try { update({ photo: await resizePhoto(file) }); setPhotoError(null); }
        catch { setPhotoError("We couldn't read that image. Try another one."); }
    };

    const save = async () => {
        if (!draft || !dirty || invalid || saving) return;
        setSaving(true);
        setSaveError(null);
        const body: Record<string, unknown> = { bio: draft.bio.trim(), photo: draft.photo };
        if (staff) { body.roomNumber = draft.roomNumber.trim() || null; body.freeHours = draft.freeHours; }
        const response = await fetch("/api/profile/me/details", {
            method: "PATCH", credentials: "same-origin",
            headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
        }).catch(() => null);
        const result = response ? await response.json().catch(() => ({})) : {};
        setSaving(false);
        if (!response?.ok) {
            if (response?.status === 401) { window.location.replace("/api/auth/logout"); return; }
            setSaveError(result.error ?? "We couldn't save your profile. Check your connection and try again.");
            return;
        }
        setCard(result.data);
        setEditing(false);
        setDraft(null);
        setSavedNotice(true);
    };

    const shown = editing && draft ? draft : card ? toDraft(card) : null;

    return (
        <section aria-labelledby="profile-card-name" className="relative rounded-lg border border-hairline bg-canvas">
            {/* Tonal banner behind the avatar gives the card a "real profile" header. */}
            <div aria-hidden="true" className="h-24 rounded-t-lg bg-gradient-to-r from-primary-container via-secondary-container to-tertiary-container sm:h-28" />

            {card && !editing ? (
                <button
                    type="button"
                    onClick={startEditing}
                    aria-label="Edit profile"
                    title="Edit profile"
                    className="absolute right-4 top-16 flex h-14 w-14 cursor-pointer items-center justify-center rounded-2xl bg-primary-container text-on-primary-container shadow-[var(--shadow-popover)] transition-transform duration-[var(--motion-fast)] active:scale-95 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring sm:right-6 sm:top-20"
                >
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zm17.71-10.21a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" /></svg>
                </button>
            ) : null}

            <div className="px-4 pb-6 sm:px-6">
                <div className="-mt-12 flex flex-col gap-4 sm:-mt-14 sm:flex-row sm:items-start sm:gap-6">
                    <div className="relative w-fit">
                        <ProfileAvatar fullName={fullName} photo={shown?.photo ?? null} size={112} className="ring-4 ring-canvas" />
                        {editing ? (
                            <button
                                type="button"
                                onClick={() => fileRef.current?.click()}
                                aria-label="Change profile photo"
                                className="absolute bottom-0 right-0 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-primary text-on-primary ring-4 ring-canvas active:bg-primary-active focus-visible:outline-none focus-visible:ring-focus-ring"
                            >
                                <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
                            </button>
                        ) : null}
                        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} onChange={onPhoto} />
                    </div>
                    <div className="min-w-0 pr-16 sm:pt-[68px]">
                        <h2 id="profile-card-name" className="truncate text-display-md font-semibold text-ink">{fullName}</h2>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                            <span className="inline-flex h-8 items-center rounded-lg bg-primary-container px-3 text-sm font-medium text-on-primary-container">{USER_ROLE_LABELS[role]}</span>
                            <span className="break-all text-sm text-body">{email}</span>
                        </div>
                    </div>
                </div>

                {savedNotice ? <div className="mt-6"><Alert tone="success">Profile saved.</Alert></div> : null}
                {loadError ? (
                    <div className="mt-6 flex flex-wrap items-center gap-3">
                        <Alert tone="error">{loadError}</Alert>
                        <button type="button" className={textButton} onClick={() => { setLoadError(null); setAttempt((value) => value + 1); }}>Retry</button>
                    </div>
                ) : null}
                {!card && !loadError ? <p className="mt-6 text-sm text-muted" role="status">Loading your profile…</p> : null}

                {card && !editing ? (
                    <div className={cx(
                        "mt-8 grid gap-8 border-t border-hairline pt-8",
                        (staff || Boolean(aside)) && "lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]",
                    )}>
                        <div className="min-w-0 space-y-8">
                            <div className="space-y-2">
                                <h3 className="text-caption font-medium uppercase tracking-wide text-muted">About</h3>
                                <p className={cx("whitespace-pre-line text-base", card.bio ? "text-ink" : "text-muted")}>
                                    {card.bio || "No bio yet. Tap the pencil to tell people a little about yourself."}
                                </p>
                            </div>
                            {children}
                        </div>
                        {staff || aside ? (
                            <div className="min-w-0 space-y-8 border-t border-hairline pt-8 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
                                {staff ? (
                                    <>
                                        <div className="space-y-2">
                                            <h3 className="text-caption font-medium uppercase tracking-wide text-muted">Office room</h3>
                                            <p className="flex items-center gap-2 text-base text-ink">
                                                <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 text-primary" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></svg>
                                                {card.roomNumber ?? <span className="text-muted">Not set</span>}
                                            </p>
                                        </div>
                                        <div className="space-y-2">
                                            <h3 className="text-caption font-medium uppercase tracking-wide text-muted">Free hours</h3>
                                            <ProfileFreeHours slots={card.freeHours ?? []} emptyText="No free hours added yet." />
                                        </div>
                                    </>
                                ) : null}
                                {aside}
                            </div>
                        ) : null}
                    </div>
                ) : null}

                {editing && draft ? (
                    <form className="mt-6 space-y-6" onSubmit={(event) => { event.preventDefault(); void save(); }}>
                        {draft.photo || photoError ? (
                            <div className="flex flex-wrap items-center gap-3">
                                {draft.photo ? <button type="button" className={textButton} onClick={() => update({ photo: null })}>Remove photo</button> : null}
                                {photoError ? <p className="text-caption text-error" role="alert">{photoError}</p> : null}
                            </div>
                        ) : null}

                        <FilledTextField
                            label="Bio"
                            multiline
                            value={draft.bio}
                            maxLength={PROFILE_BIO_MAX}
                            supportingText="A short line about you, your interests or how to reach you."
                            onChange={(event) => update({ bio: event.target.value })}
                            controlRef={firstFieldRef}
                        />

                        {staff ? (
                            <>
                                <FilledTextField
                                    label="Office room"
                                    value={draft.roomNumber}
                                    maxLength={PROFILE_ROOM_MAX}
                                    supportingText="e.g. C7.203"
                                    onChange={(event) => update({ roomNumber: event.target.value })}
                                    leadingIcon={<svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></svg>}
                                />

                                <fieldset className="space-y-3">
                                    <legend className="text-title-md font-semibold text-ink">Free hours</legend>
                                    <p className="text-sm text-body">Students see these on their profile so they know when to find you.</p>
                                    {draft.freeHours.length === 0 ? <p className="text-sm text-muted">No free hours yet.</p> : null}
                                    <ul className="space-y-3">
                                        {draft.freeHours.map((slot, index) => (
                                            <li key={index} className="grid gap-3 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-start">
                                                <FilledTextField as="select" label="Day" value={slot.day} onChange={(event) => updateSlot(index, { day: event.target.value as TimetableDay })}>
                                                    {TIMETABLE_DAYS.map((day) => <option key={day} value={day}>{day}</option>)}
                                                </FilledTextField>
                                                <FilledTextField label="From" type="time" step={300} value={slot.start} onChange={(event) => updateSlot(index, { start: event.target.value })} error={slotErrors[index]} />
                                                <FilledTextField label="To" type="time" step={300} value={slot.end} onChange={(event) => updateSlot(index, { end: event.target.value })} />
                                                <button
                                                    type="button"
                                                    onClick={() => update({ freeHours: draft.freeHours.filter((_, i) => i !== index) })}
                                                    aria-label={`Remove ${slot.day} ${slot.start}–${slot.end}`}
                                                    className="flex h-12 w-12 cursor-pointer items-center justify-center self-center rounded-full text-body active:bg-surface-strong focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring sm:mt-1"
                                                >
                                                    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></svg>
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                    <button
                                        type="button"
                                        className={tonalButton}
                                        disabled={draft.freeHours.length >= PROFILE_FREE_HOURS_MAX}
                                        onClick={() => update({ freeHours: [...draft.freeHours, { day: "Sunday", start: "10:00", end: "11:30" }] })}
                                    >
                                        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
                                        Add free hours
                                    </button>
                                </fieldset>
                            </>
                        ) : null}

                        {saveError ? <Alert tone="error">{saveError}</Alert> : null}

                        <div className="flex justify-end gap-2 border-t border-hairline pt-4">
                            <button type="button" className={textButton} onClick={cancel} disabled={saving}>Cancel</button>
                            <button type="submit" className={filledButton} disabled={!dirty || invalid || saving}>
                                {saving ? <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-on-primary border-t-transparent" /> : null}
                                {saving ? "Saving…" : "Save"}
                            </button>
                        </div>
                    </form>
                ) : null}
            </div>
        </section>
    );
}

export { ProfileCardEditor };
