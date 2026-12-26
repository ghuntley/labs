// Capture also covers lazy dialogs. Never cancel pointer events or synthesized clicks.
const options = { capture: true, passive: false };
const editable = 'input, textarea, select, [contenteditable="true"]';
const interactive = `${editable}, button, a, label, summary, [role="button"], [role="link"]`;

function onPath(event, selector) {
  if (event.composedPath) return event.composedPath().some(node => node.matches?.(selector));
  // Older WebViews can target a text node, including inside an SVG button.
  for (let node = event.target; node; node = node.parentNode) {
    if (node.matches?.(selector)) return true;
  }
  return false;
}

for (const type of ['selectstart', 'contextmenu', 'dragstart']) {
  document.addEventListener(type, event => {
    if (!onPath(event, editable)) event.preventDefault();
  }, options);
}

// Safari can ignore user-scalable=no. Consume its proprietary gestures, not
// the individual touches that the game's pointer handlers need.
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(type, event => {
    event.preventDefault();
    event.stopPropagation();
  }, options);
}
document.addEventListener('wheel', event => {
  if (event.ctrlKey) event.preventDefault(); // trackpad pinch
}, options);

for (const type of ['touchstart', 'touchmove']) {
  document.addEventListener(type, event => {
    const scaling = event.scale && event.scale !== 1;
    if (!scaling && event.touches.length < 2) return;
    if (type === 'touchstart' && onPath(event, interactive)) return;
    if (!scaling && onPath(event, '[data-game-controls]')) return;
    event.preventDefault();
  }, options);
}

let lastTap = -Infinity;
document.addEventListener('touchend', event => {
  if (event.touches.length || onPath(event, interactive)) return;
  if (event.timeStamp - lastTap < 350) event.preventDefault();
  lastTap = event.timeStamp;
}, options);
document.addEventListener('dblclick', event => {
  if (!onPath(event, interactive)) event.preventDefault();
}, options);
