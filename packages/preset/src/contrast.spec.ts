import { defineComponent, meta } from "@pureform/core";
import { oklchPalette } from "@pureform/theme";
import { describe, expect, it } from "vitest";

import { TEXT_CONTRAST, componentContrastFailures } from "./contrast";
import { COLOR_GROUPS, componentTokens, sys } from "./index";
import { pureform } from "./pureform";

// A palette whose surface variant content is far too light to read.
const washedOut = oklchPalette({
    groups: Object.fromEntries(
        COLOR_GROUPS.map((group, i) => [group, { hue: i * 50 }]),
    ) as Record<(typeof COLOR_GROUPS)[number], { hue: number }>,
    tones: { onSurfaceVariant: { light: 0.8, dark: 0.3 } },
});

describe("requireComponentContrast", () => {
    it("accepts the default theme", () => {
        expect(() =>
            pureform({ requireComponentContrast: true }),
        ).not.toThrow();
    });

    it("names the component, the pair, and the scheme that fall short", () => {
        expect(() =>
            pureform({ color: washedOut, requireComponentContrast: true }),
        ).toThrow(/chip content on surface \(light\)/);
    });

    it("checks named themes too", () => {
        expect(() =>
            pureform({
                requireComponentContrast: true,
                themes: { washed: { color: washedOut } },
            }),
        ).toThrow(/theme "washed"/);
    });
});

describe("componentContrastFailures", () => {
    it("skips a component replaced under the same name", () => {
        const config = pureform({
            color: washedOut,
            components: ({ defaults }) => ({
                ...defaults,
                chip: defineComponent({ name: "chip", recipe: { base: {} } }),
            }),
        });
        const sources = componentContrastFailures(
            config.theme.color,
            config.components,
        ).map((f) => f.source);
        expect(sources).not.toContain("chip");
    });

    it("checks custom componentContrast pairs when requireComponentContrast is enabled", () => {
        const { tokens } = componentTokens("banner", {
            content: sys("onSurfaceVariant"),
            container: sys("surface"),
        });
        const banner = defineComponent({
            name: "banner",
            tokens,
            recipe: { base: {} },
        });
        expect(() =>
            pureform({
                color: washedOut,
                requireComponentContrast: true,
                components: ({ defaults }) => ({
                    ...defaults,
                    banner,
                }),
                componentContrast: {
                    banner: [
                        {
                            draw: { token: "content" },
                            on: { token: "container" },
                            minimum: TEXT_CONTRAST,
                        },
                    ],
                },
            }),
        ).toThrow(/banner content on container \(light\)/);
    });

    it("resolves direct alias and metadata-wrapped custom tokens in extraPairs", () => {
        const config = pureform();
        const badge = defineComponent({
            name: "flatBadge",
            tokens: {
                content: meta(sys("surface"), { description: "Text color" }),
                container: sys("surface"),
            },
            recipe: { base: {} },
        });
        const failures = componentContrastFailures(
            config.theme.color,
            { flatBadge: badge },
            {
                flatBadge: [
                    {
                        draw: { token: "content" },
                        on: { token: "container" },
                        minimum: TEXT_CONTRAST,
                    },
                ],
            },
        );
        expect(failures.map((f) => f.source)).toContain("flatBadge");
    });
});
