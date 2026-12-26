// What a generated story file calls: one component's meta and stories from its case, its
// renderers, and the hooks at each level (see `hooks.ts` for the order).

import type { ArgTypes, Decorator, StoryObj } from "@storybook/html-vite";
import { fn } from "storybook/test";

import { summarizeEvent } from "./event-summary";
import { extendWith, type StoryHooks } from "./hooks";
import { type Impls, multiRender } from "./multi-render";
import { caseFor, defaultProp, keyPlay, statePlay } from "./plays";
import type { Args } from "./types";

/** A renderer's narrow exceptions for one story, from the component's
 *  `parameters.pureform.skip[renderer][story]` (`story` is the export name, or `"*"` for every
 *  story), each with its reason: `play` skips the story's play test there, and `a11y` turns off
 *  those axe rules there. For what a platform can't do, never to hide a bug. */
export interface RendererSkip {
    readonly play?: string;
    readonly a11y?: Readonly<Record<string, string>>;
}

type Skips = Readonly<
    Record<string, Readonly<Record<string, RendererSkip>> | undefined>
>;

/** The play test a story gets from the case: the state's, or the key's at that index. */
export type PlayKind = "state" | { readonly key: number };

export interface ComposeInput {
    /** The component's export name, which names its case (`Switch`). */
    readonly component: string;
    readonly renderers: Impls;
    /** The shared hooks, in order. */
    readonly shared: readonly StoryHooks[];
    /** The component's hooks from `stories.config.ts`, in order. */
    readonly hooks: readonly StoryHooks[];
    /** The component's args and arg types from `stories.config.ts`. */
    readonly args: Args;
    readonly argTypes: Partial<ArgTypes>;
    /** Pins every story of the component to a scheme. */
    readonly scheme?: "light" | "dark" | undefined;
    /** The canvas's minimum height in pixels (an overlay's room), `parameters.pureform.height`. */
    readonly height?: number | undefined;
    /** The component's parameters from `stories.config.ts`. */
    readonly parameters?: Readonly<Record<string, unknown>> | undefined;
    /** The component's globals from `stories.config.ts` (a viewport). */
    readonly globals?: Readonly<Record<string, unknown>> | undefined;
}

export const composeStories = (input: ComposeInput) => {
    const shared = Object.assign({}, ...input.shared.map((h) => h.args));
    const c = caseFor(input.component);
    // The case's props (an accessible name), and a handler for a key that clicks. The spy isn't
    // an arg: the Actions panel logs every spy arg's calls and sends the click event across the
    // channel, whose `view` is `window`, so serializing it reads every global (Storybook's
    // deprecated `__STORYBOOK_STORY_STORE__` among them; from a React synthetic event it also
    // walks the fiber tree, ~200ms a click, which made a split button's menu open late). The spy
    // gets a plain summary of the event instead (`summarizeEvent`).
    const clicks = fn().mockName("onClick");
    const component = Object.assign(
        {},
        c.props,
        c.keyboard?.keys.some((key) => key.does === "click")
            ? {
                  // A link's click would navigate the story's frame away (a list's
                  // `href="#inbox"`), so the handler keeps it in place. Only a link's: a
                  // component skips its own action on a prevented click (the copy button's
                  // copy).
                  onClick: (event?: {
                      preventDefault?: () => void;
                      target?: unknown;
                  }) => {
                      if (
                          event?.target instanceof Element &&
                          event.target.closest("a[href]")
                      ) {
                          event.preventDefault?.();
                      }
                      clicks(summarizeEvent(event));
                  },
              }
            : {},
        ...input.hooks.map((h) => h.args),
        input.args,
    );
    // Renderers whose DOM the cases can't read (see `RendererConfig.casePlays`).
    const without = new Set(
        Object.entries(input.renderers)
            .filter(([, impl]) => impl.casePlays === false)
            .map(([name]) => name),
    );
    const skipping =
        (play: NonNullable<StoryObj["play"]>): NonNullable<StoryObj["play"]> =>
        (context) =>
            without.has(String(context.globals["renderer"]))
                ? undefined
                : play(context);
    /** A story with the case's play. A play that reads the state starts it at `from`,
     *  uncontrolled; a key that clicks leaves the state alone (a button stays a plain button). */
    const withPlay = (base: StoryObj, play: PlayKind | undefined): StoryObj => {
        if (play === undefined) return base;
        const key =
            typeof play === "object" ? c.keyboard?.keys[play.key] : undefined;
        const reads = c.state && key?.does !== "click";
        // A `null` the key's props give means "left out" (Storybook drops null args).
        const args = Object.fromEntries(
            Object.entries({
                ...(reads
                    ? {
                          ...c.state!.props,
                          [defaultProp(c.state!.prop)]: c.state!.from,
                      }
                    : {}),
                ...key?.props,
                ...base.args,
            }).filter(([, value]) => value !== null),
        );
        return {
            ...base,
            args,
            play: skipping(key ? keyPlay(c, key, clicks) : statePlay(c)),
        };
    };
    const skips = (
        input.parameters?.["pureform"] as { skip?: Skips } | undefined
    )?.skip;
    const skipOf = (renderer: string, story: string): RendererSkip => ({
        ...skips?.[renderer]?.["*"],
        ...skips?.[renderer]?.[story],
        a11y: {
            ...skips?.[renderer]?.["*"]?.a11y,
            ...skips?.[renderer]?.[story]?.a11y,
        },
    });
    /** Waits for finite entrance animations (e.g. an opened modal dialog fading in from opacity 0)
     *  so axe sees the settled surface when it runs in `afterEach`. */
    const settleAnimations = async (): Promise<void> => {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        const finite = document
            .getAnimations()
            .filter(
                (animation) =>
                    animation.effect?.getComputedTiming().iterations !==
                    Infinity,
            );
        await Promise.allSettled(finite.map((animation) => animation.finished));
    };
    /** The story with its renderer exceptions: no play where the renderer has no such component
     *  (it draws "not implemented") or the config skips it, and the config's axe rules off. */
    const excepted = (story: string, base: StoryObj): StoryObj => {
        const play = base.play;
        const settles = base.args?.["defaultOpen"] === true;
        return {
            ...base,
            ...(play || settles
                ? {
                      play: async (context) => {
                          const renderer = String(context.globals["renderer"]);
                          if (
                              play &&
                              input.renderers[renderer]?.component !==
                                  undefined &&
                              !skipOf(renderer, story).play
                          ) {
                              await play(context);
                          }
                          if (settles) await settleAnimations();
                      },
                  }
                : {}),
            beforeEach: (context) => {
                const rules = Object.keys(
                    skipOf(String(context.globals["renderer"]), story).a11y ??
                        {},
                );
                if (rules.length === 0) return;
                // The a11y addon reads this after the play, from the same context.
                const a11y = (context.parameters["a11y"] ?? {}) as {
                    config?: { rules?: readonly object[] };
                };
                context.parameters["a11y"] = {
                    ...a11y,
                    config: {
                        ...a11y.config,
                        rules: [
                            ...(a11y.config?.rules ?? []),
                            ...rules.map((id) => ({ id, enabled: false })),
                        ],
                    },
                };
            },
        };
    };
    const decorators: Decorator[] = [...input.shared, ...input.hooks].flatMap(
        (h) => h.decorators ?? [],
    );
    const extend = extendWith([
        ...input.shared,
        ...Object.values(input.renderers).map((r) => r.hooks),
        ...input.hooks,
    ]);
    const controlNames = Object.entries(input.argTypes)
        .filter(([, t]) => t && t.control !== false && !t.table?.disable)
        .map(([name]) => name);
    return {
        meta: {
            render: multiRender(input.renderers, { shared, component }),
            args: { ...shared, ...component },
            argTypes: input.argTypes,
            decorators,
            parameters: {
                ...input.parameters,
                controls: {
                    include: controlNames,
                    ...(input.parameters?.["controls"] as object | undefined),
                },
                ...(input.height
                    ? {
                          pureform: {
                              ...(input.parameters?.["pureform"] as
                                  | object
                                  | undefined),
                              height: input.height,
                          },
                      }
                    : {}),
            },
            ...(input.scheme || input.globals
                ? {
                      globals: {
                          ...input.globals,
                          ...(input.scheme ? { scheme: input.scheme } : {}),
                      },
                  }
                : {}),
        },
        /** A story; `base.globals.scheme` pins its scheme over the toolbar's, and `play` gives
         *  it a play test from the case. */
        story: (
            story: string,
            base: StoryObj = {},
            play?: PlayKind,
        ): StoryObj => {
            const scheme = base.globals?.["scheme"];
            const extended = extend(
                {
                    component: input.component,
                    story,
                    scheme:
                        scheme === "light" || scheme === "dark"
                            ? scheme
                            : undefined,
                },
                withPlay(base, play),
            );
            return excepted(story, extended);
        },
    };
};
