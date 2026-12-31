// JS-stack dismissable layer host driver for @pureform/fsm-web.
// Tracks open overlay layers in JS without calling getComputedStyle() or mutating body.style.

import type { PartRegistry } from "@pureform/fsm-core";
import type { DismissLayerOptions, DismissLayer } from "@pureform/fsm-host";

export interface WebDismissLayerOptions extends DismissLayerOptions {
    readonly shouldCloseOnEscape?: (() => boolean) | undefined;
    readonly isInside?: ((event: Event) => boolean) | undefined;
}

export interface WebDismissLayer {
    register(options: WebDismissLayerOptions): () => void;
}

interface LayerEntry {
    readonly options: WebDismissLayerOptions;
    readonly parts: PartRegistry;
    readonly doc: Document;
}

const layerStack: LayerEntry[] = [];
const attachedDocs = new WeakMap<Document, () => void>();
const dismissableBranches = new WeakMap<Document, Set<Element>>();

function isInsideElement(el: Element | null, event: Event): boolean {
    if (!el) return false;
    const path = event.composedPath?.() ?? [];
    if (path.length > 0) {
        return path.includes(el);
    }
    return event.target instanceof Node ? el.contains(event.target) : false;
}

export function registerDismissableBranch(element: Element): () => void {
    const doc = element.ownerDocument;
    if (!doc) return () => {};
    let branches = dismissableBranches.get(doc);
    if (!branches) {
        branches = new Set<Element>();
        dismissableBranches.set(doc, branches);
    }
    branches.add(element);
    let released = false;
    return () => {
        if (released) return;
        released = true;
        const current = dismissableBranches.get(doc);
        current?.delete(element);
        if (current && current.size === 0) {
            dismissableBranches.delete(doc);
        }
    };
}

export function isInsideDismissableBranch(
    doc: Document,
    event: Event,
): boolean {
    const branches = dismissableBranches.get(doc);
    if (!branches || branches.size === 0) return false;
    for (const branch of branches) {
        if (isInsideElement(branch, event)) return true;
    }
    return false;
}

export function isNodeInDismissableBranch(
    doc: Document,
    target: Node | null,
): boolean {
    if (!target) return false;
    const branches = dismissableBranches.get(doc);
    if (!branches || branches.size === 0) return false;
    for (const branch of branches) {
        if (branch.contains(target)) return true;
    }
    return false;
}

function isInsideLayer(entry: LayerEntry, event: Event): boolean {
    if (entry.options.isInside) {
        return entry.options.isInside(event);
    }
    const main = entry.options.part
        ? entry.parts.get<Element>(entry.options.part)
        : null;
    if (isInsideElement(main, event)) return true;

    if (entry.options.excludeParts) {
        for (const part of entry.options.excludeParts) {
            if (isInsideElement(entry.parts.get<Element>(part), event)) {
                return true;
            }
        }
    }
    return false;
}

function getTopLayerForDoc(doc: Document): LayerEntry | undefined {
    for (let i = layerStack.length - 1; i >= 0; i--) {
        if (layerStack[i]!.doc === doc) return layerStack[i];
    }
    return undefined;
}

function getTopEscapeLayerForDoc(doc: Document): LayerEntry | undefined {
    for (let i = layerStack.length - 1; i >= 0; i--) {
        const entry = layerStack[i]!;
        if (entry.doc !== doc) continue;
        if (entry.options.closeOnEscape === false) continue;
        if (entry.options.shouldCloseOnEscape?.() === false) continue;
        return entry;
    }
    return undefined;
}

function ensureDocListeners(doc: Document) {
    if (attachedDocs.has(doc)) return;

    const onKeyDown = (event: KeyboardEvent) => {
        if (event.key !== "Escape" || event.defaultPrevented) return;
        const top = getTopEscapeLayerForDoc(doc);
        if (!top) return;
        event.preventDefault();
        top.options.onEscape?.();
        top.options.onDismiss?.();
    };

    const onPointerDown = (event: PointerEvent) => {
        const top = getTopLayerForDoc(doc);
        if (!top) return;
        if (top.options.closeOnInteractOutside === false) return;
        if (isInsideDismissableBranch(doc, event)) return;
        if (isInsideLayer(top, event)) return;
        top.options.onInteractOutside?.();
        top.options.onDismiss?.();
    };

    doc.addEventListener("keydown", onKeyDown, true);
    doc.addEventListener("pointerdown", onPointerDown, true);

    attachedDocs.set(doc, () => {
        doc.removeEventListener("keydown", onKeyDown, true);
        doc.removeEventListener("pointerdown", onPointerDown, true);
        attachedDocs.delete(doc);
    });
}

function cleanupDocIfEmpty(doc: Document) {
    if (!layerStack.some((entry) => entry.doc === doc)) {
        attachedDocs.get(doc)?.();
    }
}

export function isTopDismissLayer(doc: Document, parts: PartRegistry): boolean {
    for (let i = layerStack.length - 1; i >= 0; i--) {
        const entry = layerStack[i]!;
        if (entry.doc === doc) {
            return entry.parts === parts;
        }
    }
    return false;
}

export function createWebDismissLayer(
    parts: PartRegistry,
    getDocument: () => Document | null = () =>
        typeof document !== "undefined" ? document : null,
): WebDismissLayer & DismissLayer {
    return {
        register(options) {
            const partEl = options.part
                ? parts.get<Element>(options.part)
                : null;
            const doc = partEl?.ownerDocument ?? getDocument();
            if (!doc) return () => {};

            const entry: LayerEntry = { options, parts, doc };
            layerStack.push(entry);
            ensureDocListeners(doc);

            return () => {
                const idx = layerStack.indexOf(entry);
                if (idx !== -1) layerStack.splice(idx, 1);
                cleanupDocIfEmpty(doc);
            };
        },
    };
}
