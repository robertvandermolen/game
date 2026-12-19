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
