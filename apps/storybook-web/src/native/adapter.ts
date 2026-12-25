import { Glyph, useEngine, useIconStyle } from "@pureform/react-native";
import { createElement, type ReactNode } from "react";

import { registry } from "../../.pureform";
import { reactDomAdapter } from "../react/adapter";
import type { StoryIconFactory } from "../renderers/icons";

function NativeStoryIcon(props: {
    readonly glyph: string;
    readonly path: string;
}): ReactNode {
    const engine = useEngine();
    const { size, color } = useIconStyle();
    if (engine.svg && engine.Icon) {
        return createElement(engine.Icon, {
            viewBox: "0 0 24 24",
            paths: [props.path],
            size,
            color,
        });
    }
    return createElement(Glyph, { glyph: props.glyph });
}

const renderNativeIcon: StoryIconFactory = (glyph, path) =>
    createElement(NativeStoryIcon, { glyph, path });

// The bundler plugin resolves `.pureform/` to the native target here (its `include` in
// `pureform.codegen.ts`): factories over React Native's generated styles, as an app gets them.
export const nativeAdapter = reactDomAdapter(
    "native",
    "React Native",
    registry,
    renderNativeIcon,
);
