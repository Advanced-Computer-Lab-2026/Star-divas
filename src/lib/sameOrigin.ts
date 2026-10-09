/** Compare the browser's Origin with its actual Host, never forwarded-host input. */
export function isSameOriginMutation(request: Request): boolean {
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = request.headers.get("origin");
  if (!origin || origin === "null") return false;
  const requestUrl = new URL(request.url);
  const host = request.headers.get("host") ?? requestUrl.host;
  try {
    return origin === new URL(requestUrl.protocol + "//" + host).origin;
  } catch {
    return false;
  }
}
