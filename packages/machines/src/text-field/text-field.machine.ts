import { createMachine } from "@pureform/fsm-core";

import type {
    ResolvedTextFieldProps,
    TextFieldMachine,
    TextFieldProps,
    TextFieldSchema,
} from "./text-field.types";

/** Material's text field and text area machine (platform-agnostic, zero-DOM). */
export const machine: TextFieldMachine = createMachine<TextFieldSchema>({
    id: "text-field",

    props({ props }) {
        return {
            ...props,
            id: props.id ?? "text-field",
            defaultValue: props.defaultValue ?? "",
            defaultVisible: props.defaultVisible ?? false,
            placeholder: props.placeholder ?? " ",
            revealLabel: props.revealLabel ?? "Show password",
        };
    },

    initialState: () => "idle",

    context({ prop, bindable }) {
        return {
            value: bindable<string>(() => ({
                defaultValue: prop("defaultValue"),
                value: prop("value"),
                onChange(value) {
                    prop("onValueChange")?.({ value });
                },
            })),
            fieldsetDisabled: bindable<boolean>(() => ({
                defaultValue: false,
            })),
            interacted: bindable<boolean>(() => ({ defaultValue: false })),
            validationMessage: bindable<string>(() => ({ defaultValue: "" })),
            revealed: bindable<boolean>(() => ({
                defaultValue: prop("maskedForMount")
                    ? false
                    : prop("defaultVisible"),
                value: prop("visible"),
                onChange(visible) {
                    prop("onVisibilityChange")?.({ visible });
                },
            })),
        };
    },

    computed: {
        disabled: ({ prop, context }) =>
            Boolean(prop("disabled")) || context.get("fieldsetDisabled"),
        filled: ({ context }) => context.get("value") !== "",
        errorText: ({ prop, context }) => {
            const error = prop("error");
            if (error) return error;
            if (prop("validate") !== "native" || !context.get("interacted")) {
                return undefined;
            }
            return context.get("validationMessage") || undefined;
        },
        overflow: ({ prop, context }) => {
            const max = prop("counterMax");
            return max !== undefined && context.get("value").length > max;
        },
        invalid: ({ prop, computed }) =>
            Boolean(prop("invalid")) ||
            computed("errorText") !== undefined ||
            computed("overflow"),
    },

    effects: ["trackFormControl", "enforceMaskedForMount"],

    on: {
        "VALUE.SET": { actions: ["setValue"] },
        "REVEALED.SET": { actions: ["setRevealed"] },
        "VISIBILITY.TOGGLE": { actions: ["toggleVisible"] },
        RESET: { actions: ["clearInteracted", "setValue"] },
        COMMIT: { actions: ["markInteracted"] },
        INVALID: { actions: ["markInteracted"] },
        "VALIDITY.SYNC": { actions: ["setValidationMessage"] },
    },

    states: {
        idle: {
            on: { FOCUS: { target: "focused" } },
        },
        focused: {
            on: { BLUR: { target: "idle" } },
        },
    },

    implementations: {
        effects: {
            trackFormControl({ context, host }) {
                return host.formControl?.track({
                    part: "input",
                    onFieldsetDisabledChange(disabled) {
                        context.set("fieldsetDisabled", disabled);
                    },
                });
            },
            enforceMaskedForMount({ context, prop }) {
                if (
                    prop("maskedForMount") &&
                    prop("visible") === undefined &&
                    context.get("revealed")
                ) {
                    context.set("revealed", false);
                }
            },
        },

        actions: {
            setValue({ context, event }) {
                if (event.type !== "VALUE.SET" && event.type !== "RESET") {
                    return;
                }
                context.set("value", String(event.value ?? ""));
            },
            setRevealed({ context, event }) {
                if (event.type !== "REVEALED.SET") return;
                context.set("revealed", Boolean(event.revealed));
            },
            toggleVisible({ context }) {
                context.set("revealed", !context.get("revealed"));
            },
            markInteracted({ context }) {
                context.set("interacted", true);
            },
            clearInteracted({ context }) {
                context.set("interacted", false);
            },
            setValidationMessage({ context, event }) {
                if (event.type !== "VALIDITY.SYNC") return;
                context.set("validationMessage", event.validationMessage);
            },
        },
    },
});
