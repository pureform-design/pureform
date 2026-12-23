// Focus management & focus trap host driver for @pureform/fsm-web (Shadow DOM safe).

import type { PartRegistry } from "@pureform/fsm-core";
import type { Focus, PartTarget } from "@pureform/fsm-host";

import { isFieldsetDisabled } from "./form-control";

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

function getDeepActiveElement(
    root: Document | ShadowRoot | null | undefined,
): Element | null {
    let active = root?.activeElement ?? null;
    while (active?.shadowRoot?.activeElement) {
        active = active.shadowRoot.activeElement;
    }
    return active;
}

function getActiveElement(node: Node): Element | null {
    const root = node.getRootNode();
    if (root instanceof Document || root instanceof ShadowRoot) {
        return getDeepActiveElement(root);
    }
    return getDeepActiveElement(node.ownerDocument);
}

function isComposedDescendant(container: Node, target: Node | null): boolean {
    let current: Node | null = target;
    while (current) {
        if (current === container) return true;
        current =
            current.parentNode ??
            (current instanceof ShadowRoot ? current.host : null);
    }
    return false;
}

function isElementHiddenOrInert(el: HTMLElement): boolean {
    if (el.hidden || el.hasAttribute("inert")) return true;
    const win = el.ownerDocument?.defaultView;
    if (win && typeof win.getComputedStyle === "function") {
        const style = win.getComputedStyle(el);
        if (style.display === "none" || style.visibility === "hidden") {
            return true;
        }
    }
    return false;
}

function collectFocusableElements(root: ParentNode, out: HTMLElement[]): void {
    for (const child of root.children) {
        if (child instanceof HTMLElement) {
            if (isElementHiddenOrInert(child)) continue;
            if (
                child.matches(FOCUSABLE_SELECTOR) &&
                child.tabIndex >= 0 &&
                !isFieldsetDisabled(child)
            ) {
                out.push(child);
            }
            if (child.shadowRoot) {
                collectFocusableElements(child.shadowRoot, out);
            }
            collectFocusableElements(child, out);
        }
    }
}

function getFocusableElements(container: Element): HTMLElement[] {
    const out: HTMLElement[] = [];
    if (container.shadowRoot) {
        collectFocusableElements(container.shadowRoot, out);
    }
    collectFocusableElements(container, out);
    return out;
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
            const active = getDeepActiveElement(el.ownerDocument);
            return isComposedDescendant(el, active);
        },
        trap(partOrTarget, options) {
            const container = resolve(partOrTarget);
            if (!container) return () => {};

            const doc = container.ownerDocument;
            const previouslyFocused = getDeepActiveElement(
                doc,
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
                    if (
                        active === first ||
                        !isComposedDescendant(container, active)
                    ) {
                        event.preventDefault();
                        last.focus();
                    }
                } else {
                    if (
                        active === last ||
                        !isComposedDescendant(container, active)
                    ) {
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
