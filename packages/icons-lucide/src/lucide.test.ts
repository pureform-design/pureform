import { IconPartContext } from "@pureform/react-web";
import { IconSlot } from "@pureform/react-native";
import { cleanup, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it } from "vitest";

import {
    type LucideComponentProps,
    LucideIcon as ReactLucideIcon,
    type LucideIconNode,
    adaptLucide as adaptReactLucide,
} from "./react";
import {
    LucideIcon as RnLucideIcon,
    adaptLucide as adaptRnLucide,
} from "./react-native";
import { isLucideIconNode, resolveLucideFill } from "./shared";

afterEach(cleanup);

const HEART_NODE: LucideIconNode = [
    ["path", { d: "M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3" }],
];

function StubLucide(props: LucideComponentProps) {
    return createElement("svg", {
        "data-testid": "lucide-stub",
        "data-size": String(props.size ?? ""),
        "data-color": String(props.color ?? ""),
        "data-fill": String(props.fill ?? ""),
        "data-stroke-width": String(props.strokeWidth ?? ""),
    });
}

function StubFilledLucide(props: LucideComponentProps) {
    return createElement("svg", {
        "data-testid": "lucide-filled-stub",
        "data-size": String(props.size ?? ""),
        "data-color": String(props.color ?? ""),
    });
}

describe("shared helpers", () => {
    it("identifies IconNode arrays", () => {
        expect(isLucideIconNode(HEART_NODE)).toBe(true);
        expect(isLucideIconNode(StubLucide)).toBe(false);
    });

    it("resolves filledBehavior accurately", () => {
        expect(
            resolveLucideFill({
                filled: true,
                filledBehavior: "none",
                hasFilledIcon: false,
            }),
        ).toEqual({ fill: undefined, strokeWidth: undefined });
        expect(
            resolveLucideFill({
                filled: true,
                filledBehavior: "fill",
                hasFilledIcon: false,
            }),
        ).toEqual({ fill: "currentColor", strokeWidth: undefined });
        expect(
            resolveLucideFill({
                filled: true,
                filledBehavior: "bold",
                hasFilledIcon: false,
            }),
        ).toEqual({ fill: undefined, strokeWidth: 2.5 });
        // Explicit caller props take precedence
        expect(
            resolveLucideFill({
                filled: true,
                filledBehavior: "bold",
                hasFilledIcon: false,
                strokeWidth: 3,
            }),
        ).toEqual({ fill: undefined, strokeWidth: 3 });
    });
});

describe("@pureform/icons-lucide/react", () => {
    it("defaults component icons to size=1em, color=currentColor, and stays outlined when filled", () => {
        const { getByTestId } = render(
            createElement(ReactLucideIcon, {
                icon: StubLucide,
                filled: true,
            }),
        );
        const svg = getByTestId("lucide-stub");
        expect(svg.getAttribute("data-size")).toBe("1em");
        expect(svg.getAttribute("data-color")).toBe("currentColor");
        expect(svg.getAttribute("data-fill")).toBe("");
        expect(svg.getAttribute("data-stroke-width")).toBe("");
    });

    it("renders IconNode arrays natively and applies filledBehavior='fill' and 'bold'", () => {
        const { container, rerender } = render(
            createElement(ReactLucideIcon, {
                icon: HEART_NODE,
                filled: true,
                filledBehavior: "fill",
            }),
        );
        const svg = container.querySelector("svg")!;
        expect(svg.getAttribute("width")).toBe("1em");
        expect(svg.getAttribute("height")).toBe("1em");
        expect(svg.getAttribute("fill")).toBe("currentColor");
        expect(svg.querySelector("path")).not.toBeNull();

        rerender(
            createElement(ReactLucideIcon, {
                icon: HEART_NODE,
                filled: true,
                filledBehavior: "bold",
            }),
        );
        expect(svg.getAttribute("fill")).toBe("none");
        expect(svg.getAttribute("stroke-width")).toBe("2.5");
    });

    it("swaps to filledIcon when slot asks for filled", () => {
        const slotEl = document.createElement("span");
        slotEl.style.fontVariationSettings = '"FILL" 1';
        document.body.appendChild(slotEl);
        try {
            const { getByTestId } = render(
                createElement(
                    IconPartContext.Provider,
                    { value: slotEl },
                    createElement(ReactLucideIcon, {
                        icon: StubLucide,
                        filledIcon: StubFilledLucide,
                    }),
                ),
            );
            expect(getByTestId("lucide-filled-stub")).not.toBeNull();
        } finally {
            slotEl.remove();
        }
    });

    it("supports adaptLucide with overridable defaults", () => {
        const Heart = adaptReactLucide(HEART_NODE, { filledBehavior: "fill" });
        const { container } = render(
            createElement(Heart, { filled: true, size: 20 }),
        );
        const svg = container.querySelector("svg")!;
        expect(svg.getAttribute("width")).toBe("20");
        expect(svg.getAttribute("fill")).toBe("currentColor");
    });
});

describe("@pureform/icons-lucide/react-native", () => {
    it("reads size, color, and filled from IconSlot and respects filledBehavior", () => {
        const { getByTestId } = render(
            createElement(
                IconSlot,
                {
                    style: { fontSize: 18, color: "#abcdef" },
                    iconFill: 1,
                    motion: undefined,
                },
                createElement(RnLucideIcon, {
                    icon: StubLucide,
                    filledBehavior: "fill",
                }),
            ),
        );
        const svg = getByTestId("lucide-stub");
        expect(svg.getAttribute("data-size")).toBe("18");
        expect(svg.getAttribute("data-color")).toBe("#abcdef");
        expect(svg.getAttribute("data-fill")).toBe("currentColor");
    });

    it("swaps to filledIcon and supports adaptLucide + explicit overrides", () => {
        const Search = adaptRnLucide(StubLucide, {
            filledIcon: StubFilledLucide,
        });
        const { getByTestId } = render(
            createElement(
                IconSlot,
                {
                    style: { fontSize: 20, color: "#111111" },
                    iconFill: 1,
                    motion: undefined,
                },
                createElement(Search, { size: 28, color: "#222222" }),
            ),
        );
        const svg = getByTestId("lucide-filled-stub");
        expect(svg.getAttribute("data-size")).toBe("28");
        expect(svg.getAttribute("data-color")).toBe("#222222");
    });
});
