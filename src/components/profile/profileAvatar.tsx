import React from "react";
import { cx } from "@/utils/classNames";

export function profileInitials(fullName: string) {
    const parts = fullName.trim().split(/\s+/).filter((part) => !/^(dr|prof|eng|mr|mrs|ms)\.?$/i.test(part));
    return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

/** Round profile photo, or initials on primary when there is no photo. */
export default function ProfileAvatar({ fullName, photo, size = 96, className }: {
    fullName: string; photo: string | null; size?: number; className?: string;
}) {
    const style = { width: size, height: size, fontSize: Math.round(size * 0.36) };
    return photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- small data-URL photo, nothing for next/image to optimise
        <img src={photo} alt={`${fullName}'s profile photo`} style={style} className={cx("shrink-0 rounded-full object-cover", className)} />
    ) : (
        <span aria-hidden="true" style={style} className={cx("flex shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-on-primary", className)}>
            {profileInitials(fullName)}
        </span>
    );
}

export { ProfileAvatar };
