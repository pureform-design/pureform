// Solid 2 Web FSM runner wired to @pureform/fsm-web and Solid DOM JSX prop normalizer.

import type {
    Machine,
    MachineProps,
    MachineSchema,
    SchemaHost,
    Service,
} from "@pureform/fsm-core";
import { partRef, useBaseMachine } from "@pureform/fsm-solid";
import { createWebHost, mergeWebProps } from "@pureform/fsm-web";
import type { Accessor } from "solid-js";

export { partRef };

/** Runs an `@pureform/fsm-core` machine in Solid Web with `fsm-web` browser host. */
export function useMachine<T extends MachineSchema>(
    machine: Machine<T>,
    userProps: MachineProps<T> | Accessor<MachineProps<T>> = {},
): Service<T> {
    return useBaseMachine(machine, userProps, {
        createHost: (parts) =>
            createWebHost(parts) as unknown as Partial<SchemaHost<T>>,
    });
}

/** Normalizes generic web prop names (like `className` -> `class`, `htmlFor` -> `for`) for Solid JSX. */
export function normalizeSolidProps<T extends Record<string, unknown>>(
    props: T,
    consumer?: Record<string, unknown> | undefined,
): Record<string, unknown> {
    const normalized: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(props)) {
        if (value === undefined) continue;
        if (key === "className") {
            normalized.class = value;
        } else if (key === "htmlFor") {
            normalized.for = value;
        } else if (key.startsWith("aria-") && typeof value === "boolean") {
            normalized[key] = String(value);
        } else {
            normalized[key] = value;
        }
    }
    return consumer ? mergeWebProps(normalized, consumer) : normalized;
}
