// Spec-compliant <fieldset disabled><legend> and form reset host driver for @pureform/fsm-web.

import type { PartRegistry } from "@pureform/fsm-core";
import type { FormControl, PartTarget } from "@pureform/fsm-host";

const firstLegend = (fieldset: HTMLFieldSetElement) => {
    for (const child of fieldset.children) {
        if (child.localName === "legend") return child;
    }
    return null;
};

const fieldsetsAround = (element: Element) => {
    const fieldsets: HTMLFieldSetElement[] = [];
    let current = element.parentElement?.closest("fieldset");
    while (current) {
        fieldsets.push(current);
        current = current.parentElement?.closest("fieldset");
    }
    return fieldsets;
};

/** True when any ancestor `<fieldset disabled>` disables `element` (respecting first `<legend>`). */
export function isFieldsetDisabled(
    element: Element | null | undefined,
): boolean {
    if (!element) return false;
    return fieldsetsAround(element).some(
        (fieldset) =>
            fieldset.disabled && !firstLegend(fieldset)?.contains(element),
    );
}

/** Observes ancestor `<fieldset>` disabled changes and invokes `onChange` immediately + on updates. */
export function trackFieldsetDisabled(
    element: Element | null | undefined,
    onChange: (disabled: boolean) => void,
): () => void {
    if (!element) return () => {};
    const fieldsets = fieldsetsAround(element);
    let disabled = isFieldsetDisabled(element);
    onChange(disabled);
    if (fieldsets.length === 0) return () => {};

    const win = element.ownerDocument.defaultView ?? globalThis;
    const observer = new win.MutationObserver(() => {
        const next = isFieldsetDisabled(element);
        if (next === disabled) return;
        disabled = next;
        onChange(next);
    });
    for (const fieldset of fieldsets) {
        observer.observe(fieldset, {
            attributes: true,
            attributeFilter: ["disabled"],
            childList: true,
            subtree: true,
        });
    }
    return () => observer.disconnect();
}

export function getFormOf(
    element: Element | null | undefined,
): HTMLFormElement | null {
    if (!element) return null;
    if ("form" in element) {
        const form = (element as HTMLInputElement).form;
        return form && form.localName === "form" ? form : null;
    }
    return element.closest("form");
}

export interface TrackFormResetOptions {
    readonly onBeforeReset?: (() => void) | undefined;
    readonly onReset: () => void;
}

export function trackFormReset(
    element: Element | null | undefined,
    options: TrackFormResetOptions,
): () => void {
    const form = getFormOf(element);
    if (!form) return () => {};
    const win = form.ownerDocument.defaultView ?? globalThis;
    const timers = new Set<ReturnType<typeof setTimeout>>();

    const onResetEvent = (event: Event) => {
        options.onBeforeReset?.();
        const timer = win.setTimeout(() => {
            timers.delete(timer);
            if (!event.defaultPrevented) options.onReset();
        });
        timers.add(timer);
    };

    form.addEventListener("reset", onResetEvent, { capture: true });
    return () => {
        form.removeEventListener("reset", onResetEvent, { capture: true });
        for (const timer of timers) win.clearTimeout(timer);
        timers.clear();
    };
}

/** A component's `default*` value, in any shape a native control resets to. */
export type NativeDefault =
    | boolean
    | string
    | number
    | readonly string[]
    | null
    | undefined;

const toValues = (value: NativeDefault): string[] => {
    if (Array.isArray(value)) return [...value];
    if (value === null || value === undefined || typeof value === "boolean")
        return [];
    return [String(value)];
};

const writeTextDefault = (
    element: HTMLInputElement | HTMLTextAreaElement,
    value: string,
) => {
    if (element.defaultValue === value) return;
    const shown = element.value;
    element.defaultValue = value;
    if (element.value !== shown) element.value = shown;
};

/**
 * Sets what a native control resets to, from a component's `default*` prop rather than its
 * current state, while keeping the currently shown value intact.
 */
export function setNativeDefault(
    element: Element | null | undefined,
    value: NativeDefault,
): void {
    if (!element) return;
    switch (element.localName) {
        case "input": {
            const input = element as HTMLInputElement;
            if (input.type === "checkbox" || input.type === "radio") {
                input.defaultChecked = value === true;
            } else {
                writeTextDefault(input, toValues(value)[0] ?? "");
            }
            return;
        }
        case "textarea":
            writeTextDefault(
                element as HTMLTextAreaElement,
                toValues(value)[0] ?? "",
            );
            return;
        case "select": {
            const select = element as HTMLSelectElement;
            const values = new Set(toValues(value));
            const shown = [...select.options].map((option) => option.selected);
            for (const option of select.options) {
                option.defaultSelected = values.has(option.value);
            }
            if (!shown.includes(true)) select.selectedIndex = -1;
            else
                [...select.options].forEach((option, index) => {
                    if (option.selected !== shown[index])
                        option.selected = shown[index]!;
                });
            return;
        }
    }
}

export interface TrackFormControlOptions {
    /** Called with whether a disabled fieldset disables the control: once at the start,
     *  then on every change. */
    onFieldsetDisabledChange?: ((disabled: boolean) => void) | undefined;
    /** Called during the form's `reset` event, before the browser resets its controls. */
    onBeforeFormReset?: (() => void) | undefined;
    /** Called once the browser's reset of the control's form has run. */
    onFormReset?: (() => void) | undefined;
}

/** Tracks both ancestor `<fieldset disabled>` state and form reset on `element`, re-attaching on
 *  a microtask if `element` is initially disconnected. */
export function trackFormControl(
    element: Element | null | undefined,
    options: TrackFormControlOptions,
): () => void {
    if (!element) return () => {};
    const { onFieldsetDisabledChange, onBeforeFormReset, onFormReset } =
        options;
    let fieldsetCleanup: (() => void) | undefined;
    let resetCleanup: (() => void) | undefined;
    let trackedForm: HTMLFormElement | null = null;
    let lastFieldsetDisabled: boolean | undefined;
    let disposed = false;

    const handleFieldsetDisabledChange = onFieldsetDisabledChange
        ? (disabled: boolean) => {
              if (disabled === lastFieldsetDisabled) return;
              lastFieldsetDisabled = disabled;
              onFieldsetDisabledChange(disabled);
          }
        : undefined;

    const attach = () => {
        if (handleFieldsetDisabledChange) {
            fieldsetCleanup?.();
            fieldsetCleanup = trackFieldsetDisabled(
                element,
                handleFieldsetDisabledChange,
            );
        }
        if (onFormReset || onBeforeFormReset) {
            const form = getFormOf(element);
            if (form !== trackedForm) {
                resetCleanup?.();
                trackedForm = form;
                resetCleanup = form
                    ? trackFormReset(element, {
                          onBeforeReset: onBeforeFormReset,
                          onReset: () => onFormReset?.(),
                      })
                    : undefined;
            }
        }
    };

    attach();
    if (!element.isConnected) {
        queueMicrotask(() => {
            if (!disposed && element.isConnected) {
                attach();
            }
        });
    }

    return () => {
        disposed = true;
        fieldsetCleanup?.();
        fieldsetCleanup = undefined;
        resetCleanup?.();
        resetCleanup = undefined;
        trackedForm = null;
    };
}

export function createWebFormControl(parts: PartRegistry): FormControl {
    const resolve = (partOrTarget: PartTarget): Element | null => {
        if (typeof partOrTarget === "string") {
            return parts.get<Element>(partOrTarget);
        }
        return partOrTarget instanceof Element ? partOrTarget : null;
    };

    return {
        isFieldsetDisabled(partOrTarget) {
            return isFieldsetDisabled(resolve(partOrTarget));
        },
        track(options) {
            let cleanups: Array<() => void> = [];

            const attach = (target: unknown) => {
                for (const fn of cleanups) fn();
                cleanups = [];
                if (!(target instanceof Element)) return;
                if (options.onFieldsetDisabledChange) {
                    cleanups.push(
                        trackFieldsetDisabled(
                            target,
                            options.onFieldsetDisabledChange,
                        ),
                    );
                }
                if (options.onReset) {
                    cleanups.push(
                        trackFormReset(target, { onReset: options.onReset }),
                    );
                }
            };

            attach(parts.get(options.part));
            const unsub = parts.subscribe(options.part, attach);

            return () => {
                unsub();
                for (const fn of cleanups) fn();
                cleanups = [];
            };
        },
    };
}
