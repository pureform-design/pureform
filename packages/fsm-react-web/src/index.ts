// React Web FSM runner wired to @pureform/fsm-web and React DOM JSX prop normalizer.

import type {
    Machine,
    MachineProps,
    MachineSchema,
    SchemaHost,
    Service,
} from "@pureform/fsm-core";
import { useBaseMachine, usePartRef } from "@pureform/fsm-react";
import { createWebHost, mergeWebProps } from "@pureform/fsm-web";

export { usePartRef };

/** Runs an `@pureform/fsm-core` machine in React Web with `fsm-web` browser host. */
export function useMachine<T extends MachineSchema>(
    machine: Machine<T>,
    props: MachineProps<T> = {},
): Service<T> {
    return useBaseMachine(machine, props, {
        createHost: (parts, { afterCommit }) =>
            createWebHost(parts, {
                afterCommit,
            }) as unknown as Partial<SchemaHost<T>>,
    });
}

const REACT_ATTR_MAP: Record<string, string> = {
    class: "className",
    for: "htmlFor",
    tabindex: "tabIndex",
    readonly: "readOnly",
    autocomplete: "autoComplete",
    autofocus: "autoFocus",
    maxlength: "maxLength",
    minlength: "minLength",
    colspan: "colSpan",
    rowspan: "rowSpan",
    contenteditable: "contentEditable",
};

/** Normalizes generic web prop names (`class` -> `className`, `for` -> `htmlFor`, etc.)
 *  for React DOM JSX and merges consumer props with consumer-first `preventDefault()` support. */
export function normalizeReactProps<T extends Record<string, unknown>>(
    props: T,
    consumer?: Record<string, unknown> | undefined,
): Record<string, unknown> {
    const normalized: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(props)) {
        if (value === undefined) continue;
        const mapped = REACT_ATTR_MAP[key] ?? key;
        normalized[mapped] = value;
    }
    return consumer ? mergeWebProps(normalized, consumer) : normalized;
}
