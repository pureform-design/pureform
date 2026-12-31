import type { WebNormalizeProps } from "@pureform/binding-web";

export const identityNormalize: WebNormalizeProps = (props) => props;

let instanceCounter = 0;

export function nextStoryId(prefix: string): string {
    instanceCounter += 1;
    return `${prefix}-${instanceCounter}`;
}

export type Cleanup = () => void;

export function applyProps(
    element: HTMLElement,
    props: Record<string, unknown>,
    cleanups?: Cleanup[],
): void {
    for (const [key, rawValue] of Object.entries(props)) {
        if (rawValue === undefined || rawValue === null) continue;

        if (key === "ref") {
            if (typeof rawValue === "function") {
                const refFn = rawValue as (node: HTMLElement | null) => void;
                refFn(element);
                cleanups?.push(() => refFn(null));
            }
            continue;
        }

        if (key === "style") {
            if (typeof rawValue === "string") {
                element.setAttribute("style", rawValue);
            } else if (typeof rawValue === "object") {
                for (const [prop, val] of Object.entries(
                    rawValue as Record<string, unknown>,
                )) {
                    if (val === undefined || val === null) continue;
                    if (prop.startsWith("--")) {
                        element.style.setProperty(prop, String(val));
                    } else {
                        (element.style as unknown as Record<string, string>)[
                            prop
                        ] = String(val);
                    }
                }
            }
            continue;
        }

        if (
            key.startsWith("on") &&
            key.length > 2 &&
            key[2] === key[2]?.toUpperCase() &&
            typeof rawValue === "function"
        ) {
            const eventName = key.slice(2).toLowerCase();
            const handler = rawValue as EventListener;
            element.addEventListener(eventName, handler);
            cleanups?.push(() =>
                element.removeEventListener(eventName, handler),
            );
            continue;
        }

        if (key === "hidden") {
            element.hidden = Boolean(rawValue);
            continue;
        }

        if (key === "disabled") {
            (element as HTMLButtonElement).disabled = Boolean(rawValue);
            continue;
        }

        if (key === "tabIndex") {
            element.tabIndex = Number(rawValue);
            continue;
        }

        if (key === "defaultValue" && element instanceof HTMLInputElement) {
            element.defaultValue = String(rawValue);
            element.value = String(rawValue);
            continue;
        }

        if (
            key === "value" &&
            (element instanceof HTMLInputElement ||
                element instanceof HTMLSelectElement ||
                element instanceof HTMLTextAreaElement)
        ) {
            const strVal = String(rawValue);
            if (element.value !== strVal) {
                element.value = strVal;
            }
            continue;
        }

        if (key === "checked" && element instanceof HTMLInputElement) {
            element.checked = Boolean(rawValue);
            continue;
        }

        if (key === "contentEditable") {
            element.setAttribute("contenteditable", String(rawValue));
            continue;
        }

        if (key === "className") {
            element.className = String(rawValue);
            continue;
        }

        if (key === "htmlFor") {
            element.setAttribute("for", String(rawValue));
            continue;
        }

        if (key.startsWith("aria-")) {
            element.setAttribute(key, String(rawValue));
            continue;
        }

        if (rawValue === false) {
            continue;
        }

        if (rawValue === true) {
            element.setAttribute(key, "");
            continue;
        }

        element.setAttribute(key, String(rawValue));
    }
}

export function h<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    props?: Record<string, unknown>,
    children?: readonly (Node | string | number | null | undefined | false)[],
    cleanups?: Cleanup[],
): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    if (props) {
        applyProps(node, props, cleanups);
    }
    if (children) {
        for (const child of children) {
            if (child === null || child === undefined || child === false) {
                continue;
            }
            node.append(
                typeof child === "string" || typeof child === "number"
                    ? document.createTextNode(String(child))
                    : child,
            );
        }
    }
    return node;
}

export const STORY_STYLES = {
    card: {
        fontFamily:
            'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        fontSize: "14px",
        lineHeight: "1.5",
        color: "#111827",
        backgroundColor: "#ffffff",
        border: "1px solid #d1d5db",
        borderRadius: "10px",
        padding: "16px",
        maxWidth: "760px",
        display: "flex",
        flexDirection: "column",
        gap: "12px",
    },
    heading: {
        margin: "0",
        fontSize: "15px",
        fontWeight: "600",
        color: "#111827",
    },
    muted: {
        color: "#4b5563",
        fontSize: "13px",
    },
    row: {
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: "8px",
    },
    button: {
        padding: "6px 12px",
        fontSize: "13px",
        fontWeight: "500",
        color: "#111827",
        backgroundColor: "#f3f4f6",
        border: "1px solid #9ca3af",
        borderRadius: "6px",
        cursor: "pointer",
    },
    primaryButton: {
        padding: "6px 12px",
        fontSize: "13px",
        fontWeight: "500",
        color: "#ffffff",
        backgroundColor: "#1d4ed8",
        border: "1px solid #1d4ed8",
        borderRadius: "6px",
        cursor: "pointer",
    },
    badge: {
        display: "inline-flex",
        alignItems: "center",
        padding: "2px 8px",
        fontSize: "12px",
        fontWeight: "500",
        color: "#1e3a8a",
        backgroundColor: "#dbeafe",
        borderRadius: "9999px",
    },
} as const;

function captureFocusSelector(container: HTMLElement): string | null {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement) || !container.contains(active)) {
        return null;
    }
    const focusKey = active.getAttribute("data-focus-key");
    if (focusKey) {
        return `[data-focus-key="${CSS.escape(focusKey)}"]`;
    }
    if (active.id) {
        return `#${CSS.escape(active.id)}`;
    }
    const part = active.getAttribute("data-part");
    const type = active.getAttribute("data-type");
    const value = active.getAttribute("data-value");
    if (part && type) {
        return `[data-part="${CSS.escape(part)}"][data-type="${CSS.escape(type)}"]`;
    }
    if (part && value) {
        return `[data-part="${CSS.escape(part)}"][data-value="${CSS.escape(value)}"]`;
    }
    return null;
}

/** Creates a story container with automatic render-cycle cleanup, focus preservation, and
 *  teardown when removed from the DOM. */
export function createMachineStory(
    mount: (
        render: (
            build: (cleanups: Cleanup[]) => HTMLElement | readonly Node[],
        ) => void,
        onTeardown: (fn: Cleanup) => void,
        root: HTMLElement,
    ) => void,
): HTMLElement {
    const root = h("div", { style: STORY_STYLES.card });
    const teardowns: Cleanup[] = [];
    let renderCleanups: Cleanup[] = [];
    let tornDown = false;

    const runRenderCleanups = () => {
        const list = renderCleanups;
        renderCleanups = [];
        for (const fn of list) {
            try {
                fn();
            } catch {
                // Ignore cleanup errors during teardown.
            }
        }
    };

    const teardown = () => {
        if (tornDown) return;
        tornDown = true;
        runRenderCleanups();
        while (teardowns.length > 0) {
            const fn = teardowns.pop()!;
            try {
                fn();
            } catch {
                // Ignore teardown errors.
            }
        }
    };

    const render = (
        build: (cleanups: Cleanup[]) => HTMLElement | readonly Node[],
    ) => {
        if (tornDown) return;
        const focusSelector = captureFocusSelector(root);
        runRenderCleanups();
        const nextCleanups: Cleanup[] = [];
        const content = build(nextCleanups);
        renderCleanups = nextCleanups;
        root.replaceChildren(...(Array.isArray(content) ? content : [content]));
        if (focusSelector) {
            const target = root.querySelector<HTMLElement>(focusSelector);
            if (target && document.activeElement !== target) {
                target.focus();
            }
        }
    };

    mount(render, (fn) => teardowns.push(fn), root);

    // Watch for removal from the document once attached.
    if (
        typeof MutationObserver !== "undefined" &&
        typeof document !== "undefined"
    ) {
        const observer = new MutationObserver(() => {
            if (!root.isConnected) {
                observer.disconnect();
                teardown();
            }
        });
        queueMicrotask(() => {
            if (root.isConnected) {
                observer.observe(document.body, {
                    childList: true,
                    subtree: true,
                });
            }
        });
    }

    return root;
}
