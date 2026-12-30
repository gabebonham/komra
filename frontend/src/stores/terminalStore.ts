import { useSyncExternalStore } from "react";

export type Block = { id: string; command: string; output: string };
export type ShellKind = "ps" | "bash";
export type Session = { draft: string; blocks: Block[]; shell: ShellKind; cwd: string; history: string[] };

const EMPTY: Session = { draft: "", blocks: [], shell: "ps", cwd: "", history: [] };
const sessions = new Map<string, Session>();
const listeners = new Set<() => void>();

const subscribe = (fn: () => void) => {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
};

export function updateSession(id: string, fn: (s: Session) => Session) {
    sessions.set(id, fn(sessions.get(id) ?? EMPTY));
    listeners.forEach(l => l());
}

export function useSession(id: string) {
    return useSyncExternalStore(subscribe, () => sessions.get(id) ?? EMPTY);
}

let activeId = "";

export function setActive(id: string) {
    activeId = id;
    listeners.forEach(l => l());
}

export function useActiveSession() {
    return useSyncExternalStore(subscribe, () => sessions.get(activeId) ?? EMPTY);
}