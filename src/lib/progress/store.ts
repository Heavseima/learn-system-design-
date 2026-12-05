"use client";

import { useSyncExternalStore } from "react";
import { mergeProgress, parseProgress } from "./merge";
import { EMPTY_PROGRESS, type ExerciseAnswer, type ProgressState } from "./types";

const STORAGE_KEY = "loadbearing.progress.v1";

let cache: ProgressState | null = null;
const listeners = new Set<() => void>();

function read(): ProgressState {
  if (cache) return cache;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    cache = raw ? parseProgress(JSON.parse(raw)) : EMPTY_PROGRESS;
  } catch {
    cache = EMPTY_PROGRESS;
  }
  return cache;
}

function write(next: ProgressState) {
  cache = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage can be full or blocked; progress then lasts for this tab only.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      cache = null;
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Subscribe outside React, e.g. the account sync. Returns an unsubscribe. */
export function subscribeProgress(listener: (state: ProgressState) => void) {
  return subscribe(() => listener(read()));
}

/** Current state. Browser only. */
export function getProgress(): ProgressState {
  return read();
}

/** The live progress state. Empty on the server and during hydration. */
export function useProgress(): ProgressState {
  return useSyncExternalStore(subscribe, read, () => EMPTY_PROGRESS);
}

export function markLesson(id: string, status: "started" | "done") {
  const state = read();
  const existing = state.lessons[id];
  if (existing?.status === status) return;
  // Opening a finished lesson again never downgrades it to "started".
  if (existing?.status === "done" && status === "started") return;
  write({ ...state, lessons: { ...state.lessons, [id]: { status, updatedAt: Date.now() } } });
}

export function clearLesson(id: string) {
  const state = read();
  if (!state.lessons[id]) return;
  write({ ...state, lessons: { ...state.lessons, [id]: { status: "started", updatedAt: Date.now() } } });
}

export function saveQuiz(id: string, score: number, total: number) {
  const state = read();
  write({ ...state, quizzes: { ...state.quizzes, [id]: { score, total, updatedAt: Date.now() } } });
}

export function saveExercise(id: string, data: Pick<ExerciseAnswer, "answer" | "rubric">) {
  const state = read();
  write({ ...state, exercises: { ...state.exercises, [id]: { ...data, updatedAt: Date.now() } } });
}

/** Fold a copy from elsewhere (the server) into local state. */
export function mergeIntoLocal(incoming: ProgressState) {
  write(mergeProgress(read(), incoming));
}

/** Wipe local progress, e.g. on sign-out when the learner asks for it. */
export function resetProgress() {
  write(EMPTY_PROGRESS);
}
