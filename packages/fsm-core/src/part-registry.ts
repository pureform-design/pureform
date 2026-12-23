// Ref-based part registry mapping semantic part names to platform view/element handles.

import type { PartRegistry } from "./types";

/** Ref-based part registry: maps semantic part names ("trigger", "content", "input") to
 *  platform view/element handles without DOM ID lookups. */
export function createPartRegistry<
    P extends string = string,
>(): PartRegistry<P> {
    const targets = new Map<string, unknown>();
    const listeners = new Map<string, Set<(target: unknown) => void>>();

    const notify = (part: string, target: unknown) => {
        const set = listeners.get(part);
        if (!set) return;
        for (const listener of [...set]) {
            listener(target);
        }
    };

    return {
        bind(part, target) {
            if (target == null) {
                if (targets.has(part)) {
                    targets.delete(part);
                    notify(part, null);
                }
                return;
            }
            const prev = targets.get(part);
            if (Object.is(prev, target)) return;
            targets.set(part, target);
            notify(part, target);
        },
        unbind(part, target) {
            if (!targets.has(part)) return;
            if (target !== undefined && !Object.is(targets.get(part), target)) {
                return;
            }
            targets.delete(part);
            notify(part, null);
        },
        get<E = unknown>(part: string): E | null {
            return (targets.get(part) as E | undefined) ?? null;
        },
        has(part) {
            return targets.has(part);
        },
        subscribe(part, listener) {
            let set = listeners.get(part);
            if (!set) {
                set = new Set();
                listeners.set(part, set);
            }
            set.add(listener);
            return () => {
                set?.delete(listener);
                if (set && set.size === 0) listeners.delete(part);
            };
        },
    };
}
