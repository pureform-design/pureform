import { IconSlot } from "@pureform/react-native";
import { IconPartContext } from "@pureform/react-web";
import { cleanup, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it } from "vitest";

import {
    type PhosphorComponentProps,
    PhosphorIcon as ReactPhosphorIcon,
    adaptPhosphor as adaptReactPhosphor,
} from "./react";
import {
    PhosphorIcon as RnPhosphorIcon,
    adaptPhosphor as adaptRnPhosphor,
} from "./react-native";
import { resolvePhosphorWeight } from "./shared";

afterEach(cleanup);

function StubPhosphor(props: PhosphorComponentProps) {
    return createElement("svg", {
        "data-testid": "phosphor-stub",
        "data-size": String(props.size ?? ""),
        "data-color": String(props.color ?? ""),
        "data-weight": String(props.weight ?? ""),
        "data-mirrored": String(props.mirrored ?? ""),
    });
}

describe("shared helpers", () => {
    it("maps slot fill state to weight with overridable defaults", () => {
        expect(resolvePhosphorWeight({ filled: false })).toBe("regular");
        expect(resolvePhosphorWeight({ filled: true })).toBe("fill");
        expect(
            resolvePhosphorWeight({
                filled: false,
                defaultWeight: "light",
                filledWeight: "duotone",
            }),
        ).toBe("light");
        expect(
            resolvePhosphorWeight({
                filled: true,
                defaultWeight: "light",
                filledWeight: "duotone",
            }),
        ).toBe("duotone");
        expect(
            resolvePhosphorWeight({
                filled: true,
                weight: "thin",
            }),
        ).toBe("thin");
    });
});

describe("@pureform/icons-phosphor/react", () => {
    it("defaults to size=1em, color=currentColor, and switches weight to 'fill' in filled slots", () => {
        const slotEl = document.createElement("span");
        slotEl.style.fontVariationSettings = '"FILL" 1';
        document.body.appendChild(slotEl);
        try {
            const { getByTestId } = render(
                createElement(
                    IconPartContext.Provider,
                    { value: slotEl },
                    createElement(ReactPhosphorIcon, { icon: StubPhosphor }),
                ),
            );
            const svg = getByTestId("phosphor-stub");
            expect(svg.getAttribute("data-size")).toBe("1em");
            expect(svg.getAttribute("data-color")).toBe("currentColor");
            expect(svg.getAttribute("data-weight")).toBe("fill");
        } finally {
            slotEl.remove();
        }
    });

    it("supports adaptPhosphor and explicit weight/size/color overrides", () => {
        const HouseIcon = adaptReactPhosphor(StubPhosphor, {
            defaultWeight: "light",
            filledWeight: "duotone",
        });
        const { getByTestId, rerender } = render(
            createElement(HouseIcon, { filled: true }),
        );
        expect(getByTestId("phosphor-stub").getAttribute("data-weight")).toBe(
            "duotone",
        );

        rerender(
            createElement(HouseIcon, {
                filled: true,
                weight: "bold",
                size: 20,
                color: "blue",
            }),
        );
        const svg = getByTestId("phosphor-stub");
        expect(svg.getAttribute("data-weight")).toBe("bold");
        expect(svg.getAttribute("data-size")).toBe("20");
        expect(svg.getAttribute("data-color")).toBe("blue");
    });
});

describe("@pureform/icons-phosphor/react-native", () => {
    it("reads size, color, and filled from IconSlot", () => {
        const { getByTestId } = render(
            createElement(
                IconSlot,
                {
                    style: { fontSize: 18, color: "#336699" },
                    iconFill: 1,
                    motion: undefined,
                },
                createElement(RnPhosphorIcon, { icon: StubPhosphor }),
            ),
        );
        const svg = getByTestId("phosphor-stub");
        expect(svg.getAttribute("data-size")).toBe("18");
        expect(svg.getAttribute("data-color")).toBe("#336699");
        expect(svg.getAttribute("data-weight")).toBe("fill");
    });

    it("falls back to 24px outside IconSlot and supports adaptPhosphor overrides", () => {
        const HeartIcon = adaptRnPhosphor(StubPhosphor, {
            defaultWeight: "bold",
        });
        const { getByTestId } = render(
            createElement(HeartIcon, { mirrored: true }),
        );
        const svg = getByTestId("phosphor-stub");
        expect(svg.getAttribute("data-size")).toBe("24");
        expect(svg.getAttribute("data-weight")).toBe("bold");
        expect(svg.getAttribute("data-mirrored")).toBe("true");
    });
});
