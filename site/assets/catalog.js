// IDs are stable storage values. Every URL remains inside the /game/ project site.
export const SPORTS = Object.freeze([
  ["basketball", "Basketball"],
  ["soccer", "Soccer"],
  ["volleyball", "Volleyball"],
  ["baseball", "Baseball"],
  ["softball", "Softball"],
  ["football", "Football"],
].map(([id, label]) => Object.freeze({
  id, label, iconUrl: `./assets/sports/svg/${id}.svg`,
})));

export const SPORT_IDS = Object.freeze([
  ...SPORTS.map(({ id }) => id),
  "mens-basketball", "womens-basketball",
  "mens-soccer", "womens-soccer",
  "mens-volleyball", "womens-volleyball",
]);

export function sportFamily(id) {
  return typeof id === "string" ? id.replace(/^(?:mens|womens)-/, "") : id;
}

export function sportLabel(id) {
  const label = SPORTS.find((sport) => sport.id === sportFamily(id))?.label;
  if (!label) return typeof id === "string" ? id : "";
  return (id.startsWith("mens-") ? "Men's " : id.startsWith("womens-") ? "Women's " : "") + label;
}

export const LOGOS = Object.freeze([
  ["foxes", "Foxes"], ["comets", "Comets"], ["summit", "Summit"],
  ["tempest", "Tempest"], ["wings", "Wings"], ["breakers", "Breakers"],
  ["royals", "Royals"], ["pilots", "Pilots"], ["mustangs", "Mustangs"],
  ["anchors", "Anchors"], ["guardians", "Guardians"], ["inferno", "Inferno"],
].map(([id, label]) => Object.freeze({
  id, label, url: `./assets/logos/svg/${id}.svg`,
})));

export const DEFAULT_COLORS = Object.freeze({
  primaryColor: "#0D2C6C",
  secondaryColor: "#61AEE1",
});
