import type { WebNormalizeProps } from "@pureform/binding-web";

export const identityNormalize: WebNormalizeProps = (props) => props;

let instanceCounter = 0;

export function nextStoryId(prefix: string): string {
    instanceCounter += 1;
    return `${prefix}-${instanceCounter}`;
}

export type Cleanup = () => void;

type RefFn = (node: HTMLElement | null) => void;

interface NodeMeta {
    props: Record<string, unknown>;
    ref?: RefFn;
    attachedRef?: RefFn;
    listenerCleanups: Cleanup[];
}

const nodeMetaMap = new WeakMap<HTMLElement, NodeMeta>();

function isEventProp(key: string, value: unknown): value is EventListener {
    return (
        key.startsWith("on") &&
        key.length > 2 &&
        key[2] === key[2]?.toUpperCase() &&
        typeof value === "function"
    );
}

function getEventConfig(key: string): { eventName: string; capture: boolean } {
    const eventName = key.slice(2).toLowerCase();
    // Native focus/blur do not bubble; listen in capture phase so container-level
    // onFocus/onBlur handlers receive descendant focus changes while direct
    // fireEvent.focus()/blur() calls also trigger them.
    const capture = eventName === "focus" || eventName === "blur";
    return { eventName, capture };
}

function applyNonEventProp(
    element: HTMLElement,
    key: string,
    rawValue: unknown,
): void {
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
                    (element.style as unknown as Record<string, string>)[prop] =
                        String(val);
                }
            }
        }
        return;
    }

    if (key === "hidden") {
        element.hidden = Boolean(rawValue);
        return;
    }

    if (key === "disabled") {
        (element as HTMLButtonElement).disabled = Boolean(rawValue);
        return;
    }

    if (key === "tabIndex") {
        element.tabIndex = Number(rawValue);
        return;
    }

    if (key === "defaultValue" && element instanceof HTMLInputElement) {
        element.defaultValue = String(rawValue);
        element.value = String(rawValue);
        return;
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
        return;
    }

    if (key === "checked" && element instanceof HTMLInputElement) {
        element.checked = Boolean(rawValue);
        return;
    }

    if (key === "contentEditable") {
        element.setAttribute("contenteditable", String(rawValue));
        return;
    }

    if (key === "className") {
        element.className = String(rawValue);
        return;
    }

    if (key === "htmlFor") {
        element.setAttribute("for", String(rawValue));
        return;
    }

    if (key.startsWith("aria-")) {
        element.setAttribute(key, String(rawValue));
        return;
    }

    if (rawValue === false) {
        element.removeAttribute(key);
        return;
    }

    if (rawValue === true) {
        element.setAttribute(key, "");
        return;
    }

    element.setAttribute(key, String(rawValue));
}

function removeStaleProps(
    element: HTMLElement,
    prevProps: Record<string, unknown>,
    nextProps: Record<string, unknown>,
): void {
    for (const [key, prevVal] of Object.entries(prevProps)) {
        if (
            key === "ref" ||
            prevVal === undefined ||
            prevVal === null ||
            isEventProp(key, prevVal)
        ) {
            continue;
        }
        const nextVal = nextProps[key];
        if (key === "style") {
            if (nextVal === undefined || nextVal === null) {
                element.removeAttribute("style");
            } else if (
                typeof prevVal === "object" &&
                typeof nextVal === "object"
            ) {
                const nextStyle = nextVal as Record<string, unknown>;
                for (const prop of Object.keys(
                    prevVal as Record<string, unknown>,
                )) {
                    if (
                        nextStyle[prop] === undefined ||
                        nextStyle[prop] === null
                    ) {
                        if (prop.startsWith("--")) {
                            element.style.removeProperty(prop);
                        } else {
                            (
                                element.style as unknown as Record<
                                    string,
                                    string
                                >
                            )[prop] = "";
                        }
                    }
                }
            }
            continue;
        }
        if (nextVal !== undefined && nextVal !== null) continue;

        if (key === "hidden") {
            element.hidden = false;
        } else if (key === "disabled") {
            (element as HTMLButtonElement).disabled = false;
        } else if (key === "checked" && element instanceof HTMLInputElement) {
            element.checked = false;
        } else if (key === "tabIndex") {
            element.removeAttribute("tabindex");
        } else if (key === "className") {
            element.className = "";
        } else if (key === "htmlFor") {
            element.removeAttribute("for");
        } else if (key === "contentEditable") {
            element.removeAttribute("contenteditable");
        } else if (
            key === "value" &&
            (element instanceof HTMLInputElement ||
                element instanceof HTMLSelectElement ||
                element instanceof HTMLTextAreaElement)
        ) {
            element.value = "";
        } else {
            element.removeAttribute(key);
        }
    }
}

function attachEventListeners(
    element: HTMLElement,
    props: Record<string, unknown>,
    cleanups: Cleanup[],
): void {
    for (const [key, rawValue] of Object.entries(props)) {
        if (!isEventProp(key, rawValue)) continue;
        const { eventName, capture } = getEventConfig(key);
        element.addEventListener(eventName, rawValue, capture);
        cleanups.push(() =>
            element.removeEventListener(eventName, rawValue, capture),
        );
    }
}

export function applyProps(
    element: HTMLElement,
    props: Record<string, unknown>,
    cleanups?: Cleanup[],
): void {
    for (const [key, rawValue] of Object.entries(props)) {
        if (rawValue === undefined || rawValue === null) continue;

        if (key === "ref") {
            if (typeof rawValue === "function") {
                const refFn = rawValue as RefFn;
                refFn(element);
                cleanups?.push(() => refFn(null));
            }
            continue;
        }

        if (isEventProp(key, rawValue)) {
            const { eventName, capture } = getEventConfig(key);
            element.addEventListener(eventName, rawValue, capture);
            cleanups?.push(() =>
                element.removeEventListener(eventName, rawValue, capture),
            );
            continue;
        }

        applyNonEventProp(element, key, rawValue);
    }
}

export function h<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    props?: Record<string, unknown>,
    children?: readonly (Node | string | number | null | undefined | false)[],
    _cleanups?: Cleanup[],
): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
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
    const storedProps = props ? { ...props } : {};
    for (const [key, rawValue] of Object.entries(storedProps)) {
        if (
            rawValue === undefined ||
            rawValue === null ||
            key === "ref" ||
            isEventProp(key, rawValue)
        ) {
            continue;
        }
        applyNonEventProp(node, key, rawValue);
    }
    nodeMetaMap.set(node, {
        props: storedProps,
        ref:
            typeof storedProps.ref === "function"
                ? (storedProps.ref as RefFn)
                : undefined,
        listenerCleanups: [],
    });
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

interface PendingRef {
    el: HTMLElement;
    ref: RefFn;
}

function getElementKey(el: HTMLElement): string | null {
    return (
        el.getAttribute("data-focus-key") ??
        el.getAttribute("data-testid") ??
        (el.id ? `#${el.id}` : null)
    );
}

function runListenerCleanups(meta: NodeMeta): void {
    const list = meta.listenerCleanups;
    meta.listenerCleanups = [];
    for (const fn of list) {
        try {
            fn();
        } catch {
            // Ignore cleanup errors during reconciliation/teardown.
        }
    }
}

function mountSubtree(node: Node, pendingRefs: PendingRef[]): void {
    if (!(node instanceof HTMLElement)) return;
    const meta = nodeMetaMap.get(node);
    if (meta) {
        runListenerCleanups(meta);
        attachEventListeners(node, meta.props, meta.listenerCleanups);
    }
    for (const child of Array.from(node.childNodes)) {
        mountSubtree(child, pendingRefs);
    }
    if (meta?.ref && meta.attachedRef !== meta.ref) {
        pendingRefs.push({ el: node, ref: meta.ref });
    }
}

function unmountSubtree(node: Node): void {
    if (!(node instanceof HTMLElement)) return;
    for (const child of Array.from(node.childNodes)) {
        unmountSubtree(child);
    }
    const meta = nodeMetaMap.get(node);
    if (!meta) return;
    runListenerCleanups(meta);
    if (meta.attachedRef) {
        const refFn = meta.attachedRef;
        meta.attachedRef = undefined;
        try {
            refFn(null);
        } catch {
            // Ignore ref cleanup errors during teardown.
        }
    }
}

function patchElement(
    existingEl: HTMLElement,
    nextEl: HTMLElement,
    pendingRefs: PendingRef[],
): void {
    const nextMeta = nodeMetaMap.get(nextEl);
    let existingMeta = nodeMetaMap.get(existingEl);
    if (!existingMeta) {
        existingMeta = { props: {}, listenerCleanups: [] };
        nodeMetaMap.set(existingEl, existingMeta);
    }

    const prevProps = existingMeta.props;
    const nextProps = nextMeta?.props ?? {};

    runListenerCleanups(existingMeta);
    removeStaleProps(existingEl, prevProps, nextProps);
    for (const [key, rawValue] of Object.entries(nextProps)) {
        if (
            rawValue === undefined ||
            rawValue === null ||
            key === "ref" ||
            isEventProp(key, rawValue)
        ) {
            continue;
        }
        applyNonEventProp(existingEl, key, rawValue);
    }
    attachEventListeners(existingEl, nextProps, existingMeta.listenerCleanups);
    existingMeta.props = nextProps;

    reconcileChildren(existingEl, Array.from(nextEl.childNodes), pendingRefs);

    const prevRef = existingMeta.attachedRef;
    const nextRef = nextMeta?.ref;
    existingMeta.ref = nextRef;
    if (prevRef && prevRef !== nextRef) {
        existingMeta.attachedRef = undefined;
        try {
            prevRef(null);
        } catch {
            // Ignore ref cleanup errors during patch.
        }
    }
    if (nextRef && existingMeta.attachedRef !== nextRef) {
        pendingRefs.push({ el: existingEl, ref: nextRef });
    }
}

function reconcileChildren(
    parent: HTMLElement,
    nextChildren: readonly Node[],
    pendingRefs: PendingRef[],
): void {
    const keyedExisting = new Map<string, HTMLElement>();
    for (const child of Array.from(parent.childNodes)) {
        if (child instanceof HTMLElement) {
            const key = getElementKey(child);
            if (key && !keyedExisting.has(key)) {
                keyedExisting.set(key, child);
            }
        }
    }

    for (let i = 0; i < nextChildren.length; i += 1) {
        const nextChild = nextChildren[i]!;
        const currentAtIndex = parent.childNodes[i] ?? null;

        if (nextChild instanceof Text) {
            if (currentAtIndex instanceof Text) {
                if (currentAtIndex.textContent !== nextChild.textContent) {
                    currentAtIndex.textContent = nextChild.textContent;
                }
            } else {
                parent.insertBefore(nextChild, currentAtIndex);
            }
            continue;
        }

        if (nextChild instanceof HTMLElement) {
            const nextKey = getElementKey(nextChild);
            let match: HTMLElement | null = null;

            if (nextKey) {
                const candidate = keyedExisting.get(nextKey);
                if (candidate && candidate.tagName === nextChild.tagName) {
                    match = candidate;
                    keyedExisting.delete(nextKey);
                }
            } else if (
                currentAtIndex instanceof HTMLElement &&
                currentAtIndex.tagName === nextChild.tagName &&
                !getElementKey(currentAtIndex)
            ) {
                match = currentAtIndex;
            }

            if (match) {
                if (match !== currentAtIndex) {
                    parent.insertBefore(match, currentAtIndex);
                }
                patchElement(match, nextChild, pendingRefs);
            } else {
                parent.insertBefore(nextChild, currentAtIndex);
                mountSubtree(nextChild, pendingRefs);
            }
            continue;
        }

        parent.insertBefore(nextChild, currentAtIndex);
    }

    while (parent.childNodes.length > nextChildren.length) {
        const trailing = parent.lastChild;
        if (!trailing) break;
        parent.removeChild(trailing);
        unmountSubtree(trailing);
    }
}

/** Creates a story container with DOM reconciliation, post-commit ref attachment,
 *  focus preservation, and teardown when removed from the DOM. */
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
    let deferredRefs: PendingRef[] = [];
    let tornDown = false;

    const flushRefs = (refs: PendingRef[]) => {
        for (const { el, ref } of refs) {
            if (tornDown || !el.isConnected) continue;
            const meta = nodeMetaMap.get(el);
            if (!meta || meta.attachedRef === ref) continue;
            meta.attachedRef = ref;
            ref(el);
        }
    };

    const flushDeferredRefs = () => {
        if (tornDown || !root.isConnected || deferredRefs.length === 0) return;
        const list = deferredRefs;
        deferredRefs = [];
        flushRefs(list);
    };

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
        deferredRefs = [];
        runRenderCleanups();
        unmountSubtree(root);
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
        const nextNodes = Array.isArray(content) ? content : [content];
        const pendingRefs: PendingRef[] = [];
        reconcileChildren(root, nextNodes, pendingRefs);

        if (root.isConnected) {
            flushRefs(pendingRefs);
        } else if (pendingRefs.length > 0) {
            deferredRefs.push(...pendingRefs);
        }

        if (
            focusSelector &&
            (!document.activeElement || !root.contains(document.activeElement))
        ) {
            const target = root.querySelector<HTMLElement>(focusSelector);
            if (target && document.activeElement !== target) {
                target.focus();
            }
        }
    };

    mount(render, (fn) => teardowns.push(fn), root);

    // Flush deferred refs once connected and watch for removal from the document.
    if (
        typeof MutationObserver !== "undefined" &&
        typeof document !== "undefined"
    ) {
        let wasConnected = root.isConnected;
        const observer = new MutationObserver(() => {
            if (root.isConnected) {
                wasConnected = true;
                flushDeferredRefs();
            } else if (wasConnected) {
                observer.disconnect();
                teardown();
            }
        });
        queueMicrotask(() => {
            if (tornDown) return;
            if (root.isConnected) {
                wasConnected = true;
                flushDeferredRefs();
            }
            if (document.body) {
                observer.observe(document.body, {
                    childList: true,
                    subtree: true,
                });
            }
        });
    }

    return root;
}
