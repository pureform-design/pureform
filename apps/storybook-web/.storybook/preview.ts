import type { Preview } from "@storybook/html-vite";

import { reachesWindow } from "../src/renderers/reaches-window";
import { systemTheme } from "./system-theme";

import "../src/index.css";

export default {
    globalTypes: {
        renderer: {
            description: "The binding the story renders with",
            toolbar: {
                title: "Renderer",
                icon: "component",
                items: [
                    { value: "solid", title: "Solid" },
                    { value: "react", title: "React" },
                    { value: "native", title: "React Native" },
                ],
                dynamicTitle: true,
            },
        },
        // `system` forces nothing: the web's CSS follows `prefers-color-scheme` and React
        // Native's provider `useColorScheme()`, live. Light and dark set the page's class (web)
        // or the provider's `scheme` (React Native).
        scheme: {
            description: "The color scheme the story renders with",
            toolbar: {
                title: "Scheme",
                icon: "contrast",
                items: [
                    { value: "system", title: "System" },
                    { value: "light", title: "Light" },
                    { value: "dark", title: "Dark" },
                ],
                dynamicTitle: true,
            },
        },
        // React Native's motion engine (`storyEngine` in `@pureform/react-native/storybook`);
        // the web renderers ignore it.
        engine: {
            description: "The motion engine React Native renders with",
            toolbar: {
                title: "Engine",
                icon: "lightning",
                items: [
                    { value: "svg", title: "Animated + SVG" },
                    { value: "animated", title: "Animated" },
                    { value: "reanimated", title: "Reanimated" },
                    { value: "reanimated-svg", title: "Reanimated + SVG" },
                ],
                dynamicTitle: true,
            },
        },
        // Each renderer's hook maps it to its provider's `theme`.
        theme: {
            description: "The theme the story renders with",
            toolbar: {
                title: "Theme",
                icon: "paintbrush",
                items: [
                    { value: "default", title: "Default" },
                    // The named themes in `pureform.config.ts`.
                    { value: "teal", title: "Teal" },
                    { value: "squircle", title: "Squircle" },
                    { value: "sharp", title: "Sharp" },
                    { value: "compact", title: "Compact" },
                ],
                dynamicTitle: true,
            },
        },
        dir: {
            description: "The text direction the story renders with",
            toolbar: {
                title: "Direction",
                icon: "transfer",
                items: [
                    { value: "ltr", title: "LTR" },
                    { value: "rtl", title: "RTL" },
                ],
                dynamicTitle: true,
            },
        },
    },
    // The Actions panel sends every call of a spy arg across the channel, and serializing a
    // `window` in one (a click event's `view`) reads every global, which Storybook answers with
    // "Accessing the Story Store is deprecated". A spy arg must not record one.
    afterEach: ({ args }) => {
        for (const [name, arg] of Object.entries(args)) {
            const calls = (arg as { mock?: { calls?: unknown[] } } | undefined)
                ?.mock?.calls;
            if (calls && reachesWindow(calls)) {
                throw new Error(
                    `the "${name}" spy recorded a call that reaches window (an event?): Storybook's Actions panel would serialize every global, including the deprecated story store. Record the event's type or data instead.`,
                );
            }
        }
    },
    initialGlobals: {
        renderer: "solid",
        scheme: "system",
        theme: "default",
        dir: "ltr",
        engine: "svg",
    },
    // The a11y addon's violations fail the story's test (in Vitest and in the panel's runs).
    parameters: {
        a11y: { test: "error" },
        // The canvas is the theme's surface (`index.css`), not a backgrounds swatch.
        backgrounds: { disable: true },
        // Docs pages follow the system as the manager does (read once, when the page loads).
        docs: { theme: systemTheme() },
    },
} satisfies Preview;
