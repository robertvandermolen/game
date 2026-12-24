import { escapeText as esc } from "./athletic-type.js?v=20261221-week2";

// Use the saved completion fact, including during a revision. Older projections
// and read-only views can use the assignment's own saved confirmation instead.
export function renderWeekStatus(week, { completedWeeks, confirmed, draft, detail, nextStep }) {
  const complete = (completedWeeks?.["week" + week] ?? confirmed) === true;
  if (!complete && !draft) return "";
  const label = "Week " + week + (complete ? " complete" : " in progress");
  const mark = complete ? '<path d="m5 12 5 5L20 7"/>' : '<path d="M12 6v6l4 2"/>';
  return '<div class="week-status" data-week-' + (complete ? "complete" : "draft") + '="' + week +
    '" role="status" aria-label="' + label + '" tabindex="-1">' +
    '<svg viewBox="0 0 24 24" aria-hidden="true">' + mark + '</svg>' +
    '<div><h3>' + label.toUpperCase() + '</h3><p>' + esc(complete ? detail : nextStep) + '</p></div></div>';
}
