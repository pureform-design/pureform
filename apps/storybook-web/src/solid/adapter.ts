// No JSX here: the stories import this file, and a type check from the app's root config (React's
// JSX) would read Solid's JSX with React's types. The provider comes from the binding's
// `storybook` hook, as a decorator.

import { render } from "@solidjs/web";
import type { JSX } from "@solidjs/web";
import {
    createComponent,
    createSignal,
    createStore,
    flush,
    untrack,
} from "solid-js";
import type { Component } from "solid-js";

import { registry } from "../../.pureform";
import { resolveStoryIcons } from "../renderers/icons";
import type { Args, MountContext, RendererAdapter } from "../renderers/types";

const SVG_NS = "http://www.w3.org/2000/svg";

const renderSolidIcon = (_glyph: string, d: string): SVGSVGElement => {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "1em");
    svg.setAttribute("height", "1em");
    svg.setAttribute("fill", "currentColor");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", d);
    svg.appendChild(path);
    return svg;
};

export const solidAdapter: RendererAdapter<Component<any>> = {
    name: "solid",
    title: "Solid",
    mount(el, Comp, args, context) {
        // The args in a signal behind getters, not a store: a store hands out its arrays and
        // objects as proxies, which a machine keeping a default (a chip set's `["vegan"]`) then
        // reads through, so its own changes never show.
        const [current, setCurrent] = createSignal<Args>(
            resolveStoryIcons({ ...args }, renderSolidIcon),
        );
        // Which keys the props have is read where Solid's `omit` and `mergeProps` ask in a
        // component's body, outside tracking, and can't follow a change. So it's a snapshot, and
        // a change in the set of keys remounts; the values behind the getters stay reactive.
        const keysOf = (value: Args) => Reflect.ownKeys(value).join("\0");
        let keys = keysOf(args);
        const snapshot = () => untrack(current);
        const props = new Proxy({} as Args, {
            get: (_, key) => current()[key as string],
            has: (_, key) => key in snapshot(),
            ownKeys: () => Reflect.ownKeys(snapshot()),
            getOwnPropertyDescriptor: (_, key) =>
                key in snapshot()
                    ? {
                          configurable: true,
                          enumerable: true,
                          get: () => current()[key as string],
                      }
                    : undefined,
        });
        // Reactive, so a theme change reaches the provider without a remount.
        const [ctx, setCtx] = createStore({
            registry,
            theme: { ...context.theme },
            globals: { ...context.globals },
        });
        const draw = () => {
            // Commit pending signal/store writes before mounting: Solid 2's `render()` flushes
            // after building the tree, so mounting while `current` or `ctx` is still pending
            // immediately invalidates the newly mounted tree and cascades re-renders down it.
            flush();
            return render(
                () =>
                    context.decorators.reduce<() => JSX.Element>(
                        (story, decorate) => () => decorate(story, ctx),
                        () => createComponent(Comp, props),
                    )(),
                el,
            );
        };
        // Storybook puts the story's element in the document only after the story (and its
        // decorators) return it. Solid runs a machine's effects as it renders, and those that
        // find their parts by id (the ripple's layer) would find nothing in a detached element,
        // so it draws once the element is in.
        let dispose: (() => void) | undefined;
        let disposed = false;
        let drawn = false;
        const drawOnce = () => {
            if (drawn || disposed) return;
            drawn = true;
            dispose = draw();
        };
        if (el.isConnected) drawOnce();
        else queueMicrotask(drawOnce);
        return {
            update: (next: Args, nextContext: MountContext) => {
                const nextKeys = keysOf(next);
                const remount = nextKeys !== keys;
                if (remount) {
                    keys = nextKeys;
                    if (drawn && !disposed) {
                        const prev = dispose;
                        dispose = undefined;
                        prev?.();
                    }
                }
                setCurrent(resolveStoryIcons({ ...next }, renderSolidIcon));
                // Leaves, not fresh objects: only what changed notifies its readers.
                setCtx((draft) => {
                    assignLeaves(draft.theme, nextContext.theme);
                    assignLeaves(draft.globals, nextContext.globals);
                });
                if (drawn && !disposed && (remount || !dispose)) {
                    dispose = draw();
                }
            },
            unmount: () => {
                disposed = true;
                const prev = dispose;
                dispose = undefined;
                prev?.();
            },
        };
    },
};

/** Writes `source`'s entries onto `target` where they differ, and drops the keys it no longer has. */
export function assignLeaves(target: object, source: object): void {
    const into = target as Record<string, unknown>;
    for (const key of Object.keys(into)) {
        if (!(key in source)) delete into[key];
    }
    for (const [key, value] of Object.entries(source)) {
        if (into[key] !== value) into[key] = value;
    }
}
