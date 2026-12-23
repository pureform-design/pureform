// Focus management & focus trap host driver for @pureform/fsm-web (Shadow DOM safe).

import type { PartRegistry } from "@pureform/fsm-core";
import type { Focus, PartTarget } from "@pureform/fsm-host";

const FOCUSABLE_SELECTOR = [
    "a[href]",
    "area[href]",
    "button:not([disabled])",
    "input:not([disabled]):not([type='hidden'])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    "iframe",
    "[tabindex]:not([tabindex='-1'])",
    "[contenteditable='true']",
].join(",");

function getActiveElement(node: Node): Element | null {
    const root = node.getRootNode();
    if (root instanceof Document || root instanceof ShadowRoot) {
        let active = root.activeElement;
        while (active?.shadowRoot?.activeElement) {
            active = active.shadowRoot.activeElement;
        }
        return active;
    }
    return node.ownerDocument?.activeElement ?? null;
}

function getFocusableElements(container: Element): HTMLElement[] {
    return Array.from(
        container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
    ).filter((el) => el.tabIndex >= 0 && !el.hasAttribute("inert"));
}

export function createWebFocus(parts: PartRegistry): Focus {
    const resolve = (partOrTarget: PartTarget): HTMLElement | null => {
        const target =
            typeof partOrTarget === "string"
                ? parts.get(partOrTarget)
                : partOrTarget;
        return target instanceof HTMLElement ? target : null;
    };

    return {
        focus(partOrTarget, options) {
            const el = resolve(partOrTarget);
            el?.focus(
                options?.preventScroll !== undefined
                    ? { preventScroll: options.preventScroll }
                    : undefined,
            );
        },
        blur(partOrTarget) {
            const el = resolve(partOrTarget);
            el?.blur();
        },
        isFocusWithin(partOrTarget) {
            const el = resolve(partOrTarget);
            if (!el) return false;
            const active = getActiveElement(el);
            return active !== null && (active === el || el.contains(active));
        },
        trap(partOrTarget, options) {
            const container = resolve(partOrTarget);
            if (!container) return () => {};

            const doc = container.ownerDocument;
            const previouslyFocused = getActiveElement(
                container,
            ) as HTMLElement | null;

            if (options?.initialFocus !== undefined) {
                const initial = resolve(options.initialFocus);
                initial?.focus();
            } else {
                const focusables = getFocusableElements(container);
                (focusables[0] ?? container).focus();
            }

            const onKeyDown = (event: KeyboardEvent) => {
                if (event.key !== "Tab") return;
                const focusables = getFocusableElements(container);
                if (focusables.length === 0) {
                    event.preventDefault();
                    return;
                }
                const first = focusables[0]!;
                const last = focusables[focusables.length - 1]!;
                const active = getActiveElement(container);

                if (event.shiftKey) {
                    if (active === first || !container.contains(active)) {
                        event.preventDefault();
                        last.focus();
                    }
                } else {
                    if (active === last || !container.contains(active)) {
                        event.preventDefault();
                        first.focus();
                    }
                }
            };

            doc.addEventListener("keydown", onKeyDown, true);
            return () => {
                doc.removeEventListener("keydown", onKeyDown, true);
                if (
                    options?.returnFocus !== false &&
                    previouslyFocused?.isConnected
                ) {
                    previouslyFocused.focus();
                }
            };
        },
    };
}
