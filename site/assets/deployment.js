export const LIVE_GAME_URL = "https://robertvandermolen.github.io/game/";

export function isCanonicalGameLocation(pageUrl) {
  try {
    const page = new URL(pageUrl);
    const live = new URL(LIVE_GAME_URL);
    return page.origin === live.origin && !page.username && !page.password &&
      [live.pathname, live.pathname + "index.html"].includes(page.pathname);
  } catch { return false; }
}

// Check the page before loading configuration or constructing any API client.
// Source copies remain readable, but only the existing published game can play.
export async function bootstrapGame({ pageUrl, loadConfig, makeApi, makeSession }) {
  if (!isCanonicalGameLocation(pageUrl)) return { kind: "canonical-link", href: LIVE_GAME_URL };
  const config = await loadConfig();
  const api = makeApi(config.apiUrl);
  const session = makeSession(api);
  return { kind: "ready", api, session };
}
