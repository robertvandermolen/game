import { renderPortrait } from "./portraits/index.mjs?v=20261225-analytics";

// Keep onboarding's saved selection keys explicit; additional approved variants
// can be enabled by sport configuration without renaming persisted portrait IDs.
const SPORT_KEYS = Object.freeze({
  basketball: "womens-basketball", soccer: "womens-soccer",
  volleyball: "womens-volleyball", football: "football",
  "mens-basketball": "mens-basketball", "womens-basketball": "womens-basketball",
  "mens-soccer": "mens-soccer", "womens-soccer": "womens-soccer",
  "mens-volleyball": "mens-volleyball", "womens-volleyball": "womens-volleyball",
  baseball: "baseball", softball: "softball",
});

export function portraitSportFor(sportKey) {
  return Object.hasOwn(SPORT_KEYS, sportKey) ? SPORT_KEYS[sportKey] : null;
}

const fallbackTeam = { name: "Team", primary: "#183D82", secondary: "#78C5FC" };
const validColor = value => /^#[0-9a-f]{6}$/i.test(value);

function safeFallback(args = {}) {
  const team = args.team || {};
  return {
    sport: args.sport, portraitId: null,
    number: /^[0-9]{1,2}$/.test(String(args.number)) ? String(args.number) : "00",
    team: {
      name: typeof team.name === "string" && team.name.trim() ? team.name : fallbackTeam.name,
      primary: validColor(team.primary) ? team.primary : fallbackTeam.primary,
      secondary: validColor(team.secondary) ? team.secondary : fallbackTeam.secondary,
    },
  };
}

/**
 * Observe a completed view. resolveArgs(canvas) returns the approved runtime
 * arguments, plus optional playerName for the fictional-record image label.
 * Dispose before replacing the view, changing team/session, or reusing canvases.
 * A detached staging canvas prevents late decodes from painting disposed views.
 */
export function createPortraitObserver(root, resolveArgs) {
  if (!root || typeof resolveArgs !== "function") throw new TypeError("Supply a portrait view and resolver");
  const canvases = [...root.querySelectorAll("canvas[data-player-id]")];
  const view = root.ownerDocument?.defaultView || globalThis;
  const visible = new Set();
  const states = new WeakMap();
  let disposed = false;
  let observer;
  let frame;
  const current = canvas => !disposed && canvas.isConnected !== false && root.contains(canvas);

  async function paint(canvas) {
    if (!current(canvas) || !visible.has(canvas)) return;
    let state = states.get(canvas);
    if (state?.pending || state?.done) return;
    state = { pending: true, done: false };
    states.set(canvas, state);
    let args;
    const staging = root.ownerDocument.createElement("canvas");
    let status;
    try {
      args = resolveArgs(canvas);
      if (!args) return;
      status = await renderPortrait(staging, args);
    } catch {
      if (!current(canvas)) return;
      status = await renderPortrait(staging, safeFallback(args));
    } finally {
      state.pending = false;
    }
    if (!current(canvas) || !visible.has(canvas) || status === "superseded") return;
    canvas.width = staging.width;
    canvas.height = staging.height;
    canvas.getContext("2d").drawImage(staging, 0, 0);
    const fictionalName = args?.playerName || canvas.dataset.playerName || "player";
    const label = `Fictional player ${fictionalName}, ${args?.team?.name || fallbackTeam.name} jersey ${args?.number ?? "00"}`;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", label);
    canvas.title = label;
    canvas.dataset.portraitStatus = status;
    state.done = true;
  }

  function setVisible(canvas, isVisible) {
    if (isVisible) {
      visible.add(canvas);
      // Errors in a missing canvas implementation must not become unhandled
      // rejections or interfere with the saved game; the caption remains usable.
      void paint(canvas).catch(() => { if (current(canvas)) canvas.dataset.portraitStatus = "unavailable"; });
    } else visible.delete(canvas);
  }

  if (typeof view.IntersectionObserver === "function") {
    observer = new view.IntersectionObserver(entries => {
      for (const entry of entries) setVisible(entry.target, entry.isIntersecting && entry.intersectionRatio > 0);
    }, { root: null, rootMargin: "0px", threshold: 0 });
    for (const canvas of canvases) observer.observe(canvas);
  } else {
    // The fallback also checks the viewport, rather than decoding the entire
    // roster on browsers without IntersectionObserver.
    const scan = () => {
      frame = undefined;
      const width = view.innerWidth || root.ownerDocument.documentElement?.clientWidth || Infinity;
      const height = view.innerHeight || root.ownerDocument.documentElement?.clientHeight || Infinity;
      for (const canvas of canvases) {
        const box = canvas.getBoundingClientRect();
        setVisible(canvas, box.width > 0 && box.height > 0 && box.bottom > 0 && box.right > 0 && box.top < height && box.left < width);
      }
    };
    const schedule = () => { if (frame === undefined) frame = view.requestAnimationFrame(scan); };
    view.addEventListener("scroll", schedule, true);
    view.addEventListener("resize", schedule);
    observer = { disconnect() {
      view.removeEventListener("scroll", schedule, true);
      view.removeEventListener("resize", schedule);
      if (frame !== undefined) view.cancelAnimationFrame(frame);
    } };
    scan();
  }

  return function dispose() {
    disposed = true;
    observer.disconnect();
    visible.clear();
  };
}
