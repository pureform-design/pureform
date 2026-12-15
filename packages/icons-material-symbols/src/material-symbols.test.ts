import { IconSlot } from "@pureform/react-native";
import { cleanup, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it } from "vitest";

import {
    MaterialSymbol as ReactMaterialSymbol,
    adaptMaterialSymbol as adaptReactMaterialSymbol,
} from "./react";
import {
    MaterialSymbol as RnMaterialSymbol,
    MaterialSymbolProvider,
    adaptMaterialSymbol as adaptRnMaterialSymbol,
    useMaterialSymbolConfig,
} from "./react-native";
import { buildFontVariationSettings, materialSymbolClassName } from "./shared";

afterEach(cleanup);

describe("shared helpers", () => {
    it("returns undefined when no axes are passed", () => {
        expect(buildFontVariationSettings({})).toBeUndefined();
    });

    it("combines only the provided variation axes", () => {
        expect(buildFontVariationSettings({ filled: true })).toBe('"FILL" 1');
        expect(buildFontVariationSettings({ filled: false, weight: 500 })).toBe(
            '"FILL" 0, "wght" 500',
        );
        expect(
            buildFontVariationSettings({
                filled: true,
                weight: 400,
                grade: 25,
                opticalSize: 24,
            }),
        ).toBe('"FILL" 1, "wght" 400, "GRAD" 25, "opsz" 24');
    });

    it("formats variant class names with optional user class", () => {
        expect(materialSymbolClassName("outlined")).toBe(
            "material-symbols-outlined",
        );
        expect(materialSymbolClassName("rounded", "custom")).toBe(
            "material-symbols-rounded custom",
        );
    });
});

describe("@pureform/icons-material-symbols/react", () => {
    it("renders with slot-inheriting defaults and no inline fontVariationSettings", () => {
        const { getByText } = render(
            createElement(ReactMaterialSymbol, { name: "home" }),
        );
        const span = getByText("home");
        expect(span.tagName).toBe("SPAN");
        expect(span.className).toBe("material-symbols-outlined");
        expect(span.style.fontSize).toBe("1em");
        expect(span.style.lineHeight).toBe("1");
        expect(span.style.color).toBe("currentcolor");
        expect(span.style.fontVariationSettings).toBe("");
    });

    it("applies variant, className, explicit size/color, and variation axes", () => {
        const { getByText } = render(
            createElement(ReactMaterialSymbol, {
                name: "favorite",
                variant: "rounded",
                className: "my-icon",
                size: 20,
                color: "rgb(10, 20, 30)",
                filled: true,
                weight: 600,
            }),
        );
        const span = getByText("favorite");
        expect(span.className).toBe("material-symbols-rounded my-icon");
        expect(span.style.fontSize).toBe("20px");
        expect(span.style.color).toBe("rgb(10, 20, 30)");
        expect(span.style.fontVariationSettings).toBe('"FILL" 1, "wght" 600');
    });

    it("adapts a reusable icon with defaults that props can override", () => {
        const HomeIcon = adaptReactMaterialSymbol("home", {
            variant: "sharp",
            weight: 300,
        });
        const { getByText } = render(
            createElement(HomeIcon, { filled: true, size: "2rem" }),
        );
        const span = getByText("home");
        expect(span.className).toBe("material-symbols-sharp");
        expect(span.style.fontSize).toBe("2rem");
        expect(span.style.fontVariationSettings).toBe('"FILL" 1, "wght" 300');
    });
});

describe("@pureform/icons-material-symbols/react-native", () => {
    it("reads size, color, and filled state from IconSlot and provider config", () => {
        const { getByText } = render(
            createElement(
                MaterialSymbolProvider,
                {
                    value: {
                        fontFamilies: { outlined: "MaterialSymbolsOutlined" },
                        filledFontFamilies: {
                            outlined: "MaterialSymbolsOutlined-Fill",
                        },
                        glyphMap: { home: 0xe88a },
                    },
                },
                createElement(
                    IconSlot,
                    {
                        style: { fontSize: 18, color: "#123456" },
                        iconFill: 1,
                        motion: undefined,
                    },
                    createElement(RnMaterialSymbol, { name: "home" }),
                ),
            ),
        );
        const text = getByText("\ue88a");
        expect(text.style.fontSize).toBe("18px");
        expect(text.style.lineHeight).toBe("18px");
        expect(text.style.fontFamily).toContain("MaterialSymbolsOutlined-Fill");
    });

    it("falls back to 24px outside IconSlot and respects explicit prop overrides", () => {
        let observedConfig: ReturnType<typeof useMaterialSymbolConfig> = {};
        function Probe() {
            observedConfig = useMaterialSymbolConfig();
            return createElement(RnMaterialSymbol, {
                name: "search",
                size: 32,
                color: "rgb(1, 2, 3)",
                filled: false,
            });
        }
        const { getByText } = render(
            createElement(
                MaterialSymbolProvider,
                {
                    value: {
                        fontFamilies: { rounded: "MS-Rounded" },
                        filledFontFamilies: { rounded: "MS-Rounded-Fill" },
                        defaultVariant: "rounded",
                    },
                },
                createElement(Probe),
            ),
        );
        expect(observedConfig.defaultVariant).toBe("rounded");
        const text = getByText("search");
        expect(text.style.fontSize).toBe("32px");
        expect(text.style.color).toBe("rgb(1, 2, 3)");
        expect(text.style.fontFamily).toContain("MS-Rounded");
        expect(text.style.fontFamily).not.toContain("Fill");
    });

    it("supports adaptMaterialSymbol on React Native", () => {
        const StarIcon = adaptRnMaterialSymbol("star", { size: 22 });
        const { getByText } = render(createElement(StarIcon, {}));
        const text = getByText("star");
        expect(text.style.fontSize).toBe("22px");
    });
});
