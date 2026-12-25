// Composable widget behavior modules: highlight and typeahead. Zero DOM or framework dependencies.

import type { ListCollection } from "@pureform/fsm-collections";
import type { Timer } from "@pureform/fsm-host";

type VoidFn = () => void;

// ---------------------------------------------------------------------------
// withHighlight — collection highlight navigation
// ---------------------------------------------------------------------------

export interface HighlightOptions<T> {
    readonly collection: ListCollection<T>;
    readonly current: string | null;
    readonly loop?: boolean | undefined;
}

export function withHighlight<T>(options: HighlightOptions<T>) {
    const { collection, current, loop = false } = options;
    return {
        first(): string | null {
            return collection.firstValue;
        },
        last(): string | null {
            return collection.lastValue;
        },
        next(step = 1): string | null {
            if (current === null) return collection.firstValue;
            const next = collection.getNextValue(current, step, false);
            if (next !== null) return next;
            return loop ? collection.firstValue : current;
        },
        prev(step = 1): string | null {
            if (current === null) return collection.lastValue;
            const prev = collection.getPreviousValue(current, step, false);
            if (prev !== null) return prev;
            return loop ? collection.lastValue : current;
        },
    };
}

// ---------------------------------------------------------------------------
// withTypeahead — buffered character search with timer host
// ---------------------------------------------------------------------------

export interface TypeaheadController {
    push<T>(
        char: string,
        collection: ListCollection<T>,
        currentValue: string | null,
    ): string | null;
    clear(): void;
}

export function withTypeahead(options?: {
    readonly timer?: Timer | undefined;
    readonly timeoutMs?: number | undefined;
}): TypeaheadController {
    const timeoutMs = options?.timeoutMs ?? 350;
    let buffer = "";
    let cancelTimer: VoidFn | undefined;
    let lastTime = 0;

    const clear = () => {
        buffer = "";
        cancelTimer?.();
        cancelTimer = undefined;
    };

    return {
        push(char, collection, currentValue) {
            if (char.length !== 1) return null;
            const now = options?.timer?.now() ?? 0;
            if (!options?.timer) {
                // Without a timer host, keep buffer until explicitly cleared.
            } else if (now - lastTime > timeoutMs) {
                buffer = "";
            }
            lastTime = now;
            buffer += char;

            cancelTimer?.();
            if (options?.timer) {
                cancelTimer = options.timer.setTimeout(() => {
                    buffer = "";
                    cancelTimer = undefined;
                }, timeoutMs);
            }

            return collection.getByTypeahead(buffer, currentValue);
        },
        clear,
    };
}
