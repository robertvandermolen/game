import { escapeText } from "./athletic-type.js?v=20261221-week2";

// Keep progress visible even when the triggering control scrolls off screen.
// Inside a modal, put the status in the dialog so it stays in the active layer.
export function workingNotice(label) {
  return '<div class="working-notice" role="status" aria-atomic="true">' +
    '<span class="work-spinner" aria-hidden="true"></span>' + escapeText(label) + '</div>';
}

// For controls which survive a request, call the returned function in finally.
// A full rerender can simply replace the pending button with its new state.
export function workingButton(button, label) {
  const markup = button.innerHTML;
  const disabled = button.disabled;
  button.disabled = true;
  button.classList.toggle("is-working", true);
  button.setAttribute("aria-busy", "true");
  button.textContent = label;
  return () => {
    button.innerHTML = markup;
    button.disabled = disabled;
    button.classList.toggle("is-working", false);
    button.setAttribute("aria-busy", "false");
  };
}
