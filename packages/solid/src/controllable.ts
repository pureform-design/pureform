// Controlled and uncontrolled state mapped onto a machine's props (`checked`, `defaultChecked`,
// `onCheckedChange`); reads the default once, warns in development when the value prop switches
// between defined and `undefined`, and adds `reason: "reset"` to callbacks caused by a reset.

import {
    controllableNames,
    createChangeReason,
    createControlTracker,
} from "@pureform/binding-core";
import type {
    ChangeReason,
    Controllable,
    ControllableMachineProps,
} from "@pureform/binding-core";
import {
    type Accessor,
    createEffect,
    createMemo,
    DEV,
    untrack,
} from "solid-js";

export type { ControllableMachineProps } from "@pureform/binding-core";

const sameArray = (a: unknown, b: unknown): boolean => {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
        return false;
    }
    for (let i = 0; i < a.length; i++) {
        if (i in a !== i in b || !Object.is(a[i], b[i])) return false;
    }
    return true;
};

const sameValue = <T>(prev: T | undefined, next: T | undefined): boolean =>
    Object.is(prev, next) || sameArray(prev, next);

/** One controllable value of a component. */
export interface ControllableState<N extends string, T, D extends object> {
    /** The controlled value prop (retaining the previous reference for shallow-equal arrays);
     *  `undefined` when uncontrolled. */
    readonly value: Accessor<T | undefined>;
    /** The `default*` prop, read once at creation. */
    readonly defaultValue: T | undefined;
    /** Whether the value prop is defined now. */
    readonly controlled: Accessor<boolean>;
    /** What a reset should show: the controlled value, else the default. */
    readonly resetsTo: Accessor<T | undefined>;
    /** The machine's props, to spread into `useMachine`'s: the value, the default read once, and
     *  the callback with `reason` added during a reset. */
    readonly machineProps: Accessor<ControllableMachineProps<N, T, D>>;
    /** Marks callbacks caused by an upcoming reset until the next task as `reason: "reset"` when
     *  uncontrolled, or drops them when controlled. */
    readonly beforeReset: () => void;
    /** Runs `update` so callbacks it causes report `reason: "reset"`. */
    readonly reset: (update: () => void) => void;
}

/** Maps a component's controllable props onto its machine. `component` names it in the
 *  development warning: `useControllable("Checkbox", "checked", props)`. */
export function useControllable<
    N extends string,
    T,
    D extends object = { readonly [K in N]: T },
>(
    component: string,
    name: N,
    props: Controllable<N, T, D & { readonly reason?: ChangeReason }>,
): ControllableState<N, T, D> {
    const names = controllableNames(name);
    const source = props as unknown as Record<string, unknown>;
    // Shallow-equal arrays keep inline `value={[active()]}` props from invalidating downstream
    // machine memos when the elements did not change.
    const value = createMemo(() => source[names.value] as T | undefined, {
        equals: sameValue,
    });
    const defaultValue = untrack(
        () => source[names.defaultValue] as T | undefined,
    );
    const controlled = () => value() !== undefined;
    const reason = createChangeReason();

    if (DEV) {
        const track = createControlTracker(
            component,
            name,
            untrack(controlled),
            (message) => console.warn(message),
        );
        createEffect(controlled, track);
    }

    const onChange = (details: D) =>
        reason.report(
            source[names.onChange] as ((details: D) => void) | undefined,
            details,
        );

    return {
        value,
        defaultValue,
        controlled,
        resetsTo: () => (controlled() ? value() : defaultValue),
        machineProps: () =>
            ({
                [names.value]: value(),
                [names.defaultValue]: defaultValue,
                [names.onChange]: onChange,
            }) as ControllableMachineProps<N, T, D>,
        beforeReset: () => reason.untilNextTask({ drop: untrack(controlled) }),
        reset: (update) => reason.during(update),
    };
}
