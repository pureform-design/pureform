// Web DOM prop connector and native constraint validation driver for @pureform/machines/text-field.

import { dataAttr } from "@pureform/fsm-web";
import * as textField from "@pureform/machines/text-field";

import type { WebNormalizeProps } from "./button";

const identityNormalize: WebNormalizeProps = (props) => props;

export interface TextFieldWebApi extends textField.Api {
    readonly supportingTextId: string;
    readonly counterId: string;
    readonly getRootProps: () => Record<string, unknown>;
    readonly getLabelProps: () => Record<string, unknown>;
    readonly getInputProps: () => Record<string, unknown>;
    readonly getTextAreaProps: () => Record<string, unknown>;
    readonly getSupportingTextProps: () => Record<string, unknown>;
    readonly getCounterProps: () => Record<string, unknown>;
    readonly getPrefixTextProps: () => Record<string, unknown>;
    readonly getSuffixTextProps: () => Record<string, unknown>;
    readonly getVisibilityTriggerProps: () => Record<string, unknown>;
}

function isTextControl(
    el: unknown,
): el is HTMLInputElement | HTMLTextAreaElement {
    return (
        (typeof HTMLInputElement !== "undefined" &&
            el instanceof HTMLInputElement) ||
        (typeof HTMLTextAreaElement !== "undefined" &&
            el instanceof HTMLTextAreaElement)
    );
}

function syncValidity(
    el: HTMLInputElement | HTMLTextAreaElement,
    service: textField.Service,
): void {
    el.setCustomValidity(service.prop("error") ?? "");
    const message = el.validationMessage;
    if (service.context.get("validationMessage") !== message) {
        service.send({
            type: "VALIDITY.SYNC",
            validationMessage: message,
        });
    }
}

function syncElement(
    el: HTMLInputElement | HTMLTextAreaElement,
    service: textField.Service,
): void {
    const value = service.context.get("value");
    if (el.value !== value) {
        el.value = value;
    }
    syncValidity(el, service);
}

/** Attaches native input/textarea DOM syncing (`value`, `setCustomValidity`, `validationMessage`,
 *  `change`, and `invalid` events) to the `"input"` part registered on `service.parts`. */
export function attachTextFieldWeb(service: textField.Service): () => void {
    let cleanupElement: (() => void) | undefined;

    const mount = (el: unknown) => {
        cleanupElement?.();
        cleanupElement = undefined;

        if (!isTextControl(el)) {
            return;
        }

        syncElement(el, service);

        // Only sync validity in native target-phase listeners; overwriting `el.value` here
        // would clobber pending values before bubbling/delegated listeners (e.g. React's
        // root-level `onChange`) read `event.target.value`.
        const onChange = () => {
            service.send({ type: "COMMIT" });
            syncValidity(el, service);
        };
        const onInvalid = () => {
            service.send({ type: "INVALID" });
            syncValidity(el, service);
        };
        const onBlur = () => {
            syncValidity(el, service);
        };

        el.addEventListener("change", onChange);
        el.addEventListener("invalid", onInvalid);
        el.addEventListener("blur", onBlur);

        cleanupElement = () => {
            el.removeEventListener("change", onChange);
            el.removeEventListener("invalid", onInvalid);
            el.removeEventListener("blur", onBlur);
        };
    };

    mount(service.parts.get("input"));
    const unsubPart = service.parts.subscribe("input", mount);

    return () => {
        unsubPart();
        cleanupElement?.();
        cleanupElement = undefined;
    };
}

/** Synchronizes the attached DOM input's value and custom validity with the service state. */
export function syncTextFieldWeb(service: textField.Service): void {
    const raw = service.parts.get("input");
    if (!isTextControl(raw)) return;
    syncElement(raw, service);
}

export function connectTextFieldWeb(
    service: textField.Service,
    normalize: WebNormalizeProps = identityNormalize,
): TextFieldWebApi {
    const api = textField.createApi(service);
    const id = service.prop("id");
    const ids = service.prop("ids");
    const dir = service.prop("dir");
    const readOnly = Boolean(service.prop("readOnly"));
    const secure = Boolean(service.prop("secure"));
    const ignorePasswordManagers = Boolean(
        service.prop("ignorePasswordManagers"),
    );
    const autoComplete =
        service.prop("autoComplete") ??
        (secure ? "current-password" : undefined);

    const rootId = ids?.root ?? `text-field:${id}`;
    const inputId = ids?.input ?? `text-field:${id}:input`;
    const labelId = ids?.label ?? `text-field:${id}:label`;
    const supportingTextId =
        ids?.supportingText ?? `text-field:${id}:supporting-text`;
    const counterId = ids?.counter ?? `text-field:${id}:counter`;
    const visibilityTriggerId =
        ids?.visibilityTrigger ?? `text-field:${id}:visibility-trigger`;

    const dataAttrs = {
        "data-disabled": dataAttr(api.disabled),
        "data-focus": dataAttr(api.focused),
        "data-invalid": dataAttr(api.invalid),
        "data-readonly": dataAttr(readOnly),
    };

    const control = {
        "data-scope": "text-field",
        "data-part": "input",
        ...dataAttrs,
        id: inputId,
        dir,
        name: service.prop("name"),
        form: service.prop("form"),
        defaultValue: api.value,
        placeholder: service.prop("placeholder"),
        autoComplete,
        ...(secure ? { type: api.visible ? "text" : "password" } : {}),
        ...(ignorePasswordManagers
            ? {
                  "data-1p-ignore": "",
                  "data-lpignore": "true",
                  "data-bwignore": "",
                  "data-form-type": "other",
              }
            : {}),
        disabled: api.disabled,
        readOnly,
        required: service.prop("required"),
        "aria-invalid": api.invalid ? true : undefined,
        onFocus() {
            service.send({ type: "FOCUS" });
        },
        onBlur() {
            service.send({ type: "BLUR" });
        },
        onChange(event: { currentTarget: { value: string } }) {
            service.send({
                type: "VALUE.SET",
                value: event.currentTarget.value,
            });
        },
    };

    return {
        ...api,
        supportingTextId,
        counterId,

        getRootProps() {
            return normalize({
                "data-scope": "text-field",
                "data-part": "root",
                ...dataAttrs,
                id: rootId,
                dir,
            });
        },

        getLabelProps() {
            return normalize({
                "data-scope": "text-field",
                "data-part": "label",
                ...dataAttrs,
                id: labelId,
                htmlFor: inputId,
                dir,
            });
        },

        getInputProps() {
            return normalize(control);
        },

        getTextAreaProps() {
            return normalize(control);
        },

        getSupportingTextProps() {
            return normalize({
                "data-scope": "text-field",
                "data-part": "supporting-text",
                ...dataAttrs,
                id: supportingTextId,
                dir,
            });
        },

        getCounterProps() {
            return normalize({
                "data-scope": "text-field",
                "data-part": "counter",
                ...dataAttrs,
                "data-overflow": dataAttr(api.overflow),
                id: counterId,
                dir,
            });
        },

        getPrefixTextProps() {
            return normalize({
                "data-scope": "text-field",
                "data-part": "prefix-text",
                ...dataAttrs,
                dir,
            });
        },

        getSuffixTextProps() {
            return normalize({
                "data-scope": "text-field",
                "data-part": "suffix-text",
                ...dataAttrs,
                dir,
            });
        },

        getVisibilityTriggerProps() {
            const translations = service.prop("translations");
            const ariaLabel =
                translations?.visibilityTrigger?.(api.visible) ??
                service.prop("revealLabel");
            return normalize({
                "data-scope": "text-field",
                "data-part": "trailing-icon",
                ...dataAttrs,
                id: visibilityTriggerId,
                type: "button",
                dir,
                disabled: api.disabled,
                "aria-label": ariaLabel,
                "aria-pressed": api.visible,
                "aria-controls": inputId,
                onClick() {
                    if (api.disabled) return;
                    api.toggleVisible();
                },
            });
        },
    };
}
