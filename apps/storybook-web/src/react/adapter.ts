// No JSX, like the Solid adapter: the stories import it. React Native Web renders through
// React's DOM too, so its adapter is this one over another registry.

import type { AnyRegistry } from "@pureform/binding-core";
import { createElement } from "react";
import type { ComponentType, ReactNode } from "react";
import { createRoot } from "react-dom/client";

import { registry } from "../../.pureform";
import { resolveStoryIcons, type StoryIconFactory } from "../renderers/icons";
import type { Args, MountContext, RendererAdapter } from "../renderers/types";

const renderReactIcon: StoryIconFactory = (_glyph, d) =>
    createElement(
        "svg",
        {
            viewBox: "0 0 24 24",
            width: "1em",
            height: "1em",
            fill: "currentColor",
            "aria-hidden": true,
        },
        createElement("path", { d }),
    );

/** An adapter that renders with React's DOM: the component under the hook's decorators, the
 *  provider first. */
export const reactDomAdapter = (
    name: string,
    title: string,
    registry: AnyRegistry,
    renderIcon: StoryIconFactory = renderReactIcon,
): RendererAdapter<ComponentType<any>> => ({
    name,
    title,
    mount(el, Comp, args, context) {
        const root = createRoot(el);
        const draw = (
            props: Args,
            { theme, globals, decorators }: MountContext,
        ) => {
            const ctx = { registry, theme, globals };
            const resolved = resolveStoryIcons(props, renderIcon);
            root.render(
                decorators.reduce<() => ReactNode>(
                    (story, decorate) => () => decorate(story, ctx),
                    () => createElement(Comp, resolved),
                )(),
            );
        };
        draw(args, context);
        return { update: draw, unmount: () => root.unmount() };
    },
});

export const reactAdapter = reactDomAdapter("react", "React", registry);
