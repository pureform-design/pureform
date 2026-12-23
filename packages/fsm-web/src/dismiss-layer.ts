// JS-stack dismissable layer host driver for @pureform/fsm-web.
// Tracks open overlay layers in JS without calling getComputedStyle() or mutating body.style.

import type { PartRegistry } from "@pureform/fsm-core";
import type { DismissLayerOptions, DismissLayer } from "@pureform/fsm-host";

interface LayerEntry {
    readonly options: DismissLayerOptions;
    readonly parts: PartRegistry;
    readonly doc: Document;
}

const layerStack: LayerEntry[] = [];
const attachedDocs = new WeakMap<Document, () => void>();

function isInsideElement(el: Element | null, event: Event): boolean {
    if (!el) return false;
    const path = event.composedPath?.() ?? [];
    if (path.length > 0) {
        return path.includes(el);
    }
    return event.target instanceof Node ? el.contains(event.target) : false;
}

function isInsideLayer(entry: LayerEntry, event: Event): boolean {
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

function ensureDocListeners(doc: Document) {
    if (attachedDocs.has(doc)) return;

    const onKeyDown = (event: KeyboardEvent) => {
        if (event.key !== "Escape" || event.defaultPrevented) return;
        const top = getTopLayerForDoc(doc);
        if (!top) return;
        if (top.options.closeOnEscape === false) return;
        event.preventDefault();
        top.options.onEscape?.();
        top.options.onDismiss?.();
    };

    const onPointerDown = (event: PointerEvent) => {
        const top = getTopLayerForDoc(doc);
        if (!top) return;
        if (top.options.closeOnInteractOutside === false) return;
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

export function createWebDismissLayer(
    parts: PartRegistry,
    getDocument: () => Document | null = () =>
        typeof document !== "undefined" ? document : null,
): DismissLayer {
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
