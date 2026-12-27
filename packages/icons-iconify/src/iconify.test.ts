import { IconSlot } from "@pureform/react-native";
import { IconPartContext } from "@pureform/react-web";
import { cleanup, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("react-native-svg", () => ({
    SvgXml: (props: {
        xml: string;
        width?: number;
        height?: number;
        color?: string;
    }) =>
        createElement("div", {
            "data-testid": "rn-svg-xml",
            "data-xml": props.xml,
            "data-width": String(props.width ?? ""),
            "data-height": String(props.height ?? ""),
            "data-color": String(props.color ?? ""),
        }),
}));

import {
    IconifyIcon as ReactIconifyIcon,
    IconifyProvider as ReactIconifyProvider,
    type IconifyRendererProps as ReactRendererProps,
    adaptIconify as adaptReactIconify,
} from "./react";
import {
    IconifyIcon as RnIconifyIcon,
    IconifyProvider as RnIconifyProvider,
    type IconifyRendererProps as RnRendererProps,
    adaptIconify as adaptRnIconify,
} from "./react-native";
import {
    type IconifyIconData,
    buildIconifySvg,
    buildIconifySvgAttributes,
} from "./svg";

afterEach(cleanup);

const HOME_OUTLINE: IconifyIconData = {
    body: '<path fill="currentColor" d="M12 5.69l5 4.5V18h-2v-6H9v6H7v-7.81l5-4.5"/>',
    width: 24,
    height: 24,
};

const HOME_FILLED: IconifyIconData = {
    body: '<path fill="currentColor" d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/>',
    width: 24,
    height: 24,
};

function StubReactRenderer(props: ReactRendererProps) {
    return createElement("span", {
        "data-testid": "iconify-renderer",
        "data-icon": props.icon,
        "data-width": String(props.width ?? ""),
        "data-color": String(props.color ?? ""),
    });
}

function StubRnRenderer(props: RnRendererProps) {
    return createElement("span", {
        "data-testid": "rn-iconify-renderer",
        "data-icon": props.icon,
        "data-width": String(props.width ?? ""),
        "data-color": String(props.color ?? ""),
    });
}

describe("buildIconifySvg", () => {
    it("builds a clean inline SVG with default 1em dimensions", () => {
        const xml = buildIconifySvg(HOME_OUTLINE);
        expect(xml).toContain('viewBox="0 0 24 24"');
        expect(xml).toContain('width="1em"');
        expect(xml).toContain('height="1em"');
        expect(xml).toContain(HOME_OUTLINE.body);
    });

    it("applies hFlip, vFlip, and rotate transforms and swaps viewBox on 90°/270°", () => {
        const attrs = buildIconifySvgAttributes(
            { body: "<rect/>", width: 20, height: 10 },
            { rotate: 1, hFlip: true, width: 24, height: 24 },
        );
        expect(attrs.viewBox).toBe("0 0 10 20");
        expect(attrs.width).toBe("24");
        expect(attrs.body).toBe(
            '<g transform="translate(10 0) rotate(90) translate(20 0) scale(-1 1)"><rect/></g>',
        );
    });

    it("applies intrinsic transforms before caller transforms", () => {
        const attrs = buildIconifySvgAttributes(
            { body: "<rect/>", width: 20, height: 10, rotate: 1 },
            { hFlip: true },
        );
        expect(attrs.viewBox).toBe("0 0 10 20");
        // Intrinsic rotate(90) produces 10x20, then caller hFlip flips across width=10.
        expect(attrs.body).toBe(
            '<g transform="translate(10 0) scale(-1 1) translate(10 0) rotate(90)"><rect/></g>',
        );
    });

    it("normalizes nonzero viewBox origins before transforming", () => {
        const attrs = buildIconifySvgAttributes(
            { body: "<rect/>", left: 10, top: 20, width: 20, height: 10 },
            { hFlip: true },
        );
        expect(attrs.viewBox).toBe("0 0 20 10");
        expect(attrs.body).toBe(
            '<g transform="translate(20 0) scale(-1 1) translate(-10 -20)"><rect/></g>',
        );
    });

    it("namespaces SVG ids and references per instance when idPrefix is given", () => {
        const attrs = buildIconifySvgAttributes(
            {
                body: '<defs><linearGradient id="g"/></defs><path fill="url(#g)" href="#g"/>',
                width: 24,
                height: 24,
            },
            { idPrefix: "pf1" },
        );
        expect(attrs.body).toBe(
            '<defs><linearGradient id="pf1-g"/></defs><path fill="url(#pf1-g)" href="#pf1-g"/>',
        );
    });

    it("namespaces single-quoted SVG ids and href/url references", () => {
        const attrs = buildIconifySvgAttributes(
            {
                body: "<defs><linearGradient id='g'/></defs><use xlink:href='#g' fill=\"url('#g')\" href='#g'/>",
                width: 24,
                height: 24,
            },
            { idPrefix: "pf2" },
        );
        expect(attrs.body).toBe(
            "<defs><linearGradient id='pf2-g'/></defs><use xlink:href='#pf2-g' fill=\"url('#pf2-g')\" href='#pf2-g'/>",
        );
    });

    it("does not rescan generated ids or interpret $ capture tokens in ids", () => {
        const attrs = buildIconifySvgAttributes(
            {
                body: '<defs><linearGradient id="g"/><linearGradient id="p-g"/><path id="a$1"/></defs><use href="#g"/><use href="#p-g"/><use href="#a$1" fill="url(#a$1)"/>',
                width: 24,
                height: 24,
            },
            { idPrefix: "p" },
        );
        expect(attrs.body).toBe(
            '<defs><linearGradient id="p-g"/><linearGradient id="p-p-g"/><path id="p-a$1"/></defs><use href="#p-g"/><use href="#p-p-g"/><use href="#p-a$1" fill="url(#p-a$1)"/>',
        );
    });

    it("namespaces SVG ids and references with whitespace around = and inside url()", () => {
        const attrs = buildIconifySvgAttributes(
            {
                body: "<defs><linearGradient id = 'g'/></defs><use xlink:href = '#g' href = \"#g\" fill=\"url( '#g' )\" stroke=\"url( #g )\"/>",
                width: 24,
                height: 24,
            },
            { idPrefix: "pf3" },
        );
        expect(attrs.body).toBe(
            "<defs><linearGradient id = 'pf3-g'/></defs><use xlink:href = '#pf3-g' href = \"#pf3-g\" fill=\"url( '#pf3-g' )\" stroke=\"url( #pf3-g )\"/>",
        );
    });
});

describe("@pureform/icons-iconify/react", () => {
    it("renders IconifyIconData inline and auto-swaps to filledIcon in filled slots", () => {
        const slotEl = document.createElement("span");
        slotEl.style.fontVariationSettings = '"FILL" 1';
        document.body.appendChild(slotEl);
        try {
            const { container } = render(
                createElement(
                    IconPartContext.Provider,
                    { value: slotEl },
                    createElement(ReactIconifyIcon, {
                        icon: HOME_OUTLINE,
                        filledIcon: HOME_FILLED,
                    }),
                ),
            );
            const svg = container.querySelector("svg")!;
            expect(svg.getAttribute("width")).toBe("1em");
            expect(svg.getAttribute("viewBox")).toBe("0 0 24 24");
            expect(svg.innerHTML).toContain("M10 20v-6h4v6");
        } finally {
            slotEl.remove();
        }
    });

    it("delegates string icon names to IconifyProvider and supports adaptIconify", () => {
        const Home = adaptReactIconify("mdi:home-outline", {
            filledIcon: "mdi:home",
        });
        const { getByTestId } = render(
            createElement(
                ReactIconifyProvider,
                { renderer: StubReactRenderer },
                createElement(Home, { filled: true, size: 20, color: "green" }),
            ),
        );
        const el = getByTestId("iconify-renderer");
        expect(el.getAttribute("data-icon")).toBe("mdi:home");
        expect(el.getAttribute("data-width")).toBe("20");
        expect(el.getAttribute("data-color")).toBe("green");
    });
});

describe("@pureform/icons-iconify/react-native", () => {
    it("renders IconifyIconData via SvgXml using IconSlot size, color, and filled state", () => {
        const { getByTestId } = render(
            createElement(
                IconSlot,
                {
                    style: { fontSize: 18, color: "#445566" },
                    iconFill: 1,
                    motion: undefined,
                },
                createElement(RnIconifyIcon, {
                    icon: HOME_OUTLINE,
                    filledIcon: HOME_FILLED,
                }),
            ),
        );
        const el = getByTestId("rn-svg-xml");
        expect(el.getAttribute("data-width")).toBe("18");
        expect(el.getAttribute("data-height")).toBe("18");
        expect(el.getAttribute("data-color")).toBe("#445566");
        expect(el.getAttribute("data-xml")).toContain("M10 20v-6h4v6");
    });

    it("delegates string icon names via IconifyProvider and supports adaptIconify", () => {
        const Bell = adaptRnIconify("mdi:bell-outline", {
            filledIcon: "mdi:bell",
        });
        const { getByTestId } = render(
            createElement(
                RnIconifyProvider,
                { renderer: StubRnRenderer },
                createElement(Bell, { filled: true, size: 28 }),
            ),
        );
        const el = getByTestId("rn-iconify-renderer");
        expect(el.getAttribute("data-icon")).toBe("mdi:bell");
        expect(el.getAttribute("data-width")).toBe("28");
    });
});
