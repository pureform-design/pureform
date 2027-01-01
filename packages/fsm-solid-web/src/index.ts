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

const SOLID_RENAMED: Record<string, string> = {
    onFocus: "onFocusIn",
    onBlur: "onFocusOut",
    onDoubleClick: "onDblClick",
    onChange: "onInput",
    defaultChecked: "checked",
    defaultValue: "value",
    htmlFor: "for",
    className: "class",
    tabIndex: "tabindex",
    readOnly: "readonly",
    autoComplete: "autocomplete",
    autoCorrect: "autocorrect",
    autoCapitalize: "autocapitalize",
    autoFocus: "autofocus",
    spellCheck: "spellcheck",
    maxLength: "maxlength",
    minLength: "minlength",
    inputMode: "inputmode",
    enterKeyHint: "enterkeyhint",
    contentEditable: "contenteditable",
    dateTime: "datetime",
    crossOrigin: "crossorigin",
    referrerPolicy: "referrerpolicy",
    accessKey: "accesskey",
};

const hyphenatedCache = new Map<string, string>();

function hyphenateStyleKey(name: string): string {
    let result = hyphenatedCache.get(name);
    if (result === undefined) {
        result = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
        if (result.startsWith("ms-")) result = `-${result}`;
        hyphenatedCache.set(name, result);
    }
    return result;
}

function normalizeStyleObject(
    style: Record<string, unknown>,
): Record<string, string | number> {
    const css: Record<string, string | number> = {};
    for (const [property, value] of Object.entries(style)) {
        if (typeof value !== "string" && typeof value !== "number") continue;
        css[
            property.startsWith("--") ? property : hyphenateStyleKey(property)
        ] = value;
    }
    return css;
}

/** Normalizes generic React-shaped web prop names (events, attributes, styles) for Solid 2 JSX. */
export function normalizeSolidProps<T extends Record<string, unknown>>(
    props: T,
    consumer?: Record<string, unknown> | undefined,
): Record<string, unknown> {
    const normalized: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(props)) {
        if (value === undefined) continue;
        if (key === "readOnly" && value === false) continue;
        if (key === "style" && typeof value === "object" && value !== null) {
            normalized.style = normalizeStyleObject(
                value as Record<string, unknown>,
            );
            continue;
        }
        if (
            (key.startsWith("aria-") || key === "spellCheck") &&
            typeof value === "boolean"
        ) {
            normalized[SOLID_RENAMED[key] ?? key] = String(value);
            continue;
        }
        normalized[SOLID_RENAMED[key] ?? key] = value;
    }
    return consumer ? mergeWebProps(normalized, consumer) : normalized;
}
