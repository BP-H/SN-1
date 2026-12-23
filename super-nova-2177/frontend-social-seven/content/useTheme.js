"use client";

import { useSyncExternalStore } from "react";

const key = "supernova-theme";
function current() {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function display(value) {
  const mode = value === "dark" ? "dark" : "light";
  document.documentElement.dataset.theme = mode;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = mode === "dark" ? "#05070a" : "#f7f9fd";
}

function subscribe(refresh) {
  const system = matchMedia("(prefers-color-scheme: dark)");
  const sync = (event) => {
    if (event.type === "storage" && event.key && event.key !== key) return;
    try {
      const saved = localStorage.getItem(key);
      display(saved === "dark" || saved === "light" ? saved : system.matches ? "dark" : "light");
    } catch { /* Keep the active tab's selection. */ }
    refresh();
  };
  system.addEventListener?.("change", sync);
  window.addEventListener("storage", sync);
  window.addEventListener("pageshow", sync);
  window.addEventListener("supernova:theme", refresh);
  return () => {
    system.removeEventListener?.("change", sync);
    window.removeEventListener("storage", sync);
    window.removeEventListener("pageshow", sync);
    window.removeEventListener("supernova:theme", refresh);
  };
}

function applyTheme(value) {
  display(value);
  try { localStorage.setItem(key, current()); } catch { /* Storage may be disabled. */ }
  window.dispatchEvent(new Event("supernova:theme"));
}

export function useTheme() {
  return [useSyncExternalStore(subscribe, current, () => "light"), applyTheme];
}
