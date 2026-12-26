import { tuning } from "./tuning.js";

const KEYS = {
  KeyJ: "jab", KeyZ: "jab", KeyK: "hook", KeyX: "hook", KeyL: "shove", KeyC: "shove", KeyE: "shove",
  KeyA: "dodgeL", ArrowLeft: "dodgeL", KeyD: "dodgeR", ArrowRight: "dodgeR", KeyS: "duck", ArrowDown: "duck",
};
const ITEMS = { Digit1: "pie", Digit2: "vegemite", Digit3: "thong", Digit4: "esky" };

// Keep physical bindings on hardware keyboards. Some virtual keyboards
// report only `key`, including on keyup when releasing the guard.
export function inputCode({ code, key }) {
  if (code && code !== "Unidentified") return code;
  if (key === " ") return "Space";
  if (/^[a-z]$/i.test(key)) return "Key" + key.toUpperCase();
  if (/^[0-9]$/.test(key)) return "Digit" + key;
  return key;
}

export function bindFightInput(canvas, player, sampleInput, useItem) {
  const release = id => {
    if (!player.guards.has(id)) return;
    sampleInput();
    player.guards.delete(id);
  };
  addEventListener("keydown", (e) => {
    const code = inputCode(e);
    const guard = code === "Space" || code.startsWith("Shift");
    if (!guard && !KEYS[code] && !ITEMS[code]) return;
    const offset = sampleInput();
    if (offset === null) return;
    e.preventDefault();
    if (e.repeat) return;
    if (guard) player.guards.add(code);
    else if (KEYS[code]) player.press(KEYS[code], offset);
    else useItem(ITEMS[code], offset);
  });
  addEventListener("keyup", (e) => release(inputCode(e)));
  addEventListener("blur", () => player.clearInput());

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("pointerdown", (e) => {
    const offset = sampleInput();
    if (offset === null) return;
    if (e.pointerType === "mouse") {
      player.press(e.button === 0 ? "jab" : e.button === 2 ? "hook" : "shove", offset);
    } else {
      canvas.setPointerCapture(e.pointerId);
      player.startTouch(e.pointerId, e.clientX, e.clientY);
    }
  });
  for (const event of ["pointermove", "pointerup"]) canvas.addEventListener(event, (e) => {
    if (!player.fingers.has(e.pointerId)) return;
    const offset = sampleInput();
    if (offset !== null) player.moveTouch(e.pointerId, e.clientX, e.clientY, event === "pointerup", offset);
  });
  for (const event of ["pointercancel", "lostpointercapture"]) {
    canvas.addEventListener(event, (e) => player.fingers.delete(e.pointerId));
  }

  for (const b of document.querySelectorAll("[data-act], [data-item]")) {
    const { act, item } = b.dataset;
    b.addEventListener("pointerdown", (e) => {
      const offset = sampleInput();
      if (offset === null) return;
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      if (act === "block") player.guards.add(e.pointerId);
      else if (act) player.press(act, offset);
      else useItem(item, offset);
    });
    if (act === "block") for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) {
      b.addEventListener(event, (e) => release(e.pointerId));
    }
  }

  // Safari can ignore the viewport lock. Keep native single-finger scrolling
  // and synthesised clicks on menus, pause/resume and the Labs dialog.
  const active = { passive: false };
  for (const event of ["gesturestart", "gesturechange", "gestureend"]) {
    document.addEventListener(event, (e) => e.preventDefault(), active);
  }
  const preventPinch = (e) => { if (e.touches.length > 1) e.preventDefault(); };
  document.addEventListener("touchmove", preventPinch, active);
  let lastTapSec = -Infinity;
  for (const surface of [canvas, document.querySelector("#touch"), document.querySelector("#items")]) {
    surface.addEventListener("touchstart", preventPinch, active);
    surface.addEventListener("touchend", (e) => {
      const nowSec = e.timeStamp / 1000;
      if (nowSec - lastTapSec < tuning.doubleTapSec) e.preventDefault();
      lastTapSec = nowSec;
    }, active);
  }
}
