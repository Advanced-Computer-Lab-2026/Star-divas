/** Limits for the editable profile card (bio, photo, room, free hours) in `user_profiles`. */
export const PROFILE_BIO_MAX = 300;
export const PROFILE_ROOM_MAX = 20;
export const PROFILE_FREE_HOURS_MAX = 12;
/** A 256px JPEG data URL is ~30–60KB; this caps the stored string. */
export const PROFILE_PHOTO_MAX_CHARS = 200_000;
export const PROFILE_PHOTO_SIZE_PX = 256;
export const PROFILE_PHOTO_PATTERN = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;
/** Roles that can publish free hours and a room number. */
export const PROFILE_STAFF_ROLES = ["advisor", "coordinator", "administrator"] as const;
