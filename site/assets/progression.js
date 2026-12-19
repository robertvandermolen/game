// Onboarding progression is independent of presentation and future simulations.
export function stageForRecord(record) {
  if (record.organization?.creationStatus === "created") return "team-home";
  return record.sport ? "team-creation" : "sport-selection";
}

export function normalizeTeamName(value) {
  return value.normalize("NFKC").replace(/\s+/gu, " ").trim();
}

export function validTeamName(value, maximum, required = false) {
  return Array.from(value).length <= maximum && (!required || !!value) && /^[\p{L}\p{M}\p{N} .'’&-]*$/u.test(value);
}

export function canChangeSport(record) { return !record.organization; }
