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

export function trackFormReset(
    element: Element | null | undefined,
    options: {
        readonly onBeforeReset?: (() => void) | undefined;
        readonly onReset: () => void;
    },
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
