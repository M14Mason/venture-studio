// Global action registry (separate module to avoid import cycles between app.js and views).
// Elements with data-a="name" call actions[name](el, event) on click;
// elements with data-change="name" call it on change.
export const actions = {};
export function on(name, fn) { actions[name] = fn; }
