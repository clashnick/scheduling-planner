/** True once the user has navigated inside the app, so history.back() stays in the app. */
let movedInApp = false;
export function markInAppNavigation() {
  movedInApp = true;
}

/** Back arrow / Android back button: return to the previous screen, or to the goals list. */
export function goBack() {
  if (movedInApp && window.history.length > 1) window.history.back();
  else window.location.hash = '#goals';
}
