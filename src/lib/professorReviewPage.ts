import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getActorFromSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { LOGIN_PATH } from "@/constants/auth";

export const getReviewPageActor = cache(async () => {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const actor = token ? await getActorFromSessionToken(token) : null;
  if (!actor) redirect(LOGIN_PATH);
  return actor;
});
