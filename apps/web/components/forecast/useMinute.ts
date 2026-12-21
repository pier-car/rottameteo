"use client";

import { useSyncExternalStore } from "react";

const subscribe = (notify: () => void) => {
  const timer = setInterval(notify, 30_000);
  document.addEventListener("visibilitychange", notify);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", notify);
  };
};
const minute = () => Math.floor(Date.now() / 60_000) * 60_000;

export function useMinute(generated: number) {
  return useSyncExternalStore(subscribe, minute, () => generated);
}
