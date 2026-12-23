// Shared report contract. The server resolves each selection against this league.
export const meeting1 = Object.freeze({
  id: "meeting1", title: "Board Meeting 1", pages: 2,
  recruiting: { scouting: "Scouting report", history: "Historical production", cost: "Position and cost", comparison: "Available alternative" },
  playingTime: { games: "Game by game", spread: "Consistency", distribution: "Distribution", target: "Threshold" },
  sections: [
    { id: "recruiting", title: "Recruiting", page: 1 },
    { id: "lineup", title: "Starting lineup", page: 1 },
    { id: "decision", title: "Playing time", page: 2 },
  ],
});

export function validTarget(value) {
  return Number.isFinite(value) && Math.abs(value) <= 1000000 && Number(value.toFixed(3)) === value;
}

// Send only the fields students can change.
export function reportSelection(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const result = {};
  for (const field of ["recruitId", "recruiting", "alternativeId", "slotId", "rateId", "statisticId", "playingTime"]) {
    const value = raw[field] ?? null;
    if (value !== null && (typeof value !== "string" || !/^[\w:-]{1,64}$/.test(value))) return null;
    if (value && (field === "recruiting" || field === "playingTime") && !Object.hasOwn(meeting1[field], value)) return null;
    result[field] = value;
  }
  result.target = raw.target ?? null;
  if (result.target !== null && (!validTarget(result.target) || result.playingTime !== "target")) return null;
  if (result.alternativeId && (!result.recruitId || result.recruiting !== "comparison")) return null;
  if (result.rateId && !result.slotId) return null;
  return result;
}

export function selectedEvidence(evidence, selection) {
  const recruit = evidence.recruits.find(item => item.id === selection.recruitId);
  const alternative = recruit?.alternatives.find(item => item.id === selection.alternativeId);
  const lineup = evidence.lineups.find(item => item.slotId === selection.slotId);
  const rate = lineup?.rates.find(item => item.id === selection.rateId);
  const statistic = evidence.decision.statistics.find(item => item.id === selection.statisticId);
  const ready = {
    recruiting: !!(recruit && Object.hasOwn(meeting1.recruiting, selection.recruiting) && (selection.recruiting !== "comparison" || alternative)),
    lineup: !!rate,
    decision: !!(statistic && Object.hasOwn(meeting1.playingTime, selection.playingTime) && (selection.playingTime !== "target" || validTarget(selection.target))),
  };
  return { recruit, alternative, lineup, rate, statistic, ready, complete: meeting1.sections.every(section => ready[section.id]) };
}
