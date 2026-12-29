import { render } from "@solidjs/web";
import { createSignal, flush } from "solid-js";
import { describe, expect, it } from "vitest";

import {
    type LucideComponentProps,
    LucideIcon,
    type LucideIconComponent,
    type LucideIconNode,
    adaptLucide,
} from "./solid";

const STAR_NODE: LucideIconNode = [
    ["polygon", { points: "12 2 15 9 22 9 17 14 19 21 12 17 5 21 7 14 2 9" }],
];

const MULTI_PRIMITIVE_NODE: LucideIconNode = [
    ["path", { d: "M12 2L2 7l10 5 10-5-10-5z" }],
    ["circle", { cx: 12, cy: 12, r: 3 }],
    ["rect", { x: 2, y: 2, width: 20, height: 20, rx: 2 }],
    ["line", { x1: 4, y1: 4, x2: 20, y2: 20 }],
];

function SolidStubIcon(props: LucideComponentProps) {
    return (
        <svg
            data-stub="component"
            data-size={String(props.size ?? "")}
            data-color={String(props.color ?? "")}
            data-fill={String(props.fill ?? "")}
        />
    );
}

function AltSolidStubIcon(props: LucideComponentProps) {
    return (
        <svg
            data-stub="alt-component"
            data-size={String(props.size ?? "")}
        />
    );
}

describe("@pureform/icons-lucide/solid", () => {
    it("renders IconNode arrays natively with filledBehavior", () => {
        const container = document.createElement("div");
        const dispose = render(
            () => (
                <LucideIcon
                    icon={STAR_NODE}
                    filled={true}
                    filledBehavior="fill"
                    class="star-icon"
                    aria-hidden="true"
                />
            ),
            container,
        );
        try {
            const svg = container.querySelector("svg")!;
            expect(svg.getAttribute("width")).toBe("1em");
            expect(svg.getAttribute("fill")).toBe("currentColor");
            expect(svg.getAttribute("class")).toBe("star-icon");
            expect(svg.getAttribute("aria-hidden")).toBe("true");
            expect(svg.querySelector("polygon")).not.toBeNull();
        } finally {
            dispose();
        }
    });

    it("clones multi-primitive IconNode children independently per instance", () => {
        const container = document.createElement("div");
        const dispose = render(
            () => (
                <>
                    <LucideIcon icon={MULTI_PRIMITIVE_NODE} />
                    <LucideIcon icon={MULTI_PRIMITIVE_NODE} />
                </>
            ),
            container,
        );
        try {
            const svgs = container.querySelectorAll("svg");
            expect(svgs.length).toBe(2);
            for (const svg of svgs) {
                expect(svg.children.length).toBe(4);
                expect(svg.querySelector("path")?.getAttribute("d")).toBe(
                    "M12 2L2 7l10 5 10-5-10-5z",
                );
                expect(svg.querySelector("circle")?.getAttribute("r")).toBe(
                    "3",
                );
                expect(svg.querySelector("rect")?.getAttribute("width")).toBe(
                    "20",
                );
                expect(svg.querySelector("line")?.getAttribute("x2")).toBe(
                    "20",
                );
            }
            expect(svgs[0]!.firstChild).not.toBe(svgs[1]!.firstChild);
        } finally {
            dispose();
        }
    });

    it("swaps static icon and filledIcon reactively without leaving stale children", () => {
        const [filled, setFilled] = createSignal(false);
        const container = document.createElement("div");
        const dispose = render(
            () => (
                <LucideIcon
                    icon={STAR_NODE}
                    filledIcon={MULTI_PRIMITIVE_NODE}
                    filled={filled()}
                />
            ),
            container,
        );
        try {
            const svg = container.querySelector("svg")!;
            expect(svg.children.length).toBe(1);
            expect(svg.querySelector("polygon")).not.toBeNull();

            setFilled(true);
            flush();
            expect(svg.children.length).toBe(4);
            expect(svg.querySelector("polygon")).toBeNull();
            expect(svg.querySelector("path")).not.toBeNull();

            setFilled(false);
            flush();
            expect(svg.children.length).toBe(1);
            expect(svg.querySelector("polygon")).not.toBeNull();
        } finally {
            dispose();
        }
    });

    it("updates reactively when icon switches between IconNode and component icons", () => {
        const [currentIcon, setCurrentIcon] = createSignal<
            LucideIconNode | LucideIconComponent
        >(STAR_NODE);
        const container = document.createElement("div");
        const dispose = render(
            () => <LucideIcon icon={currentIcon()} size={16} />,
            container,
        );
        try {
            expect(container.querySelector("svg polygon")).not.toBeNull();

            setCurrentIcon(() => MULTI_PRIMITIVE_NODE);
            flush();
            expect(container.querySelector("svg polygon")).toBeNull();
            expect(container.querySelectorAll("svg > *").length).toBe(4);

            setCurrentIcon(() => SolidStubIcon);
            flush();
            expect(
                container.querySelector("svg")?.getAttribute("data-stub"),
            ).toBe("component");
            expect(
                container.querySelector("svg")?.getAttribute("data-size"),
            ).toBe("16");

            setCurrentIcon(() => AltSolidStubIcon);
            flush();
            expect(
                container.querySelector("svg")?.getAttribute("data-stub"),
            ).toBe("alt-component");

            setCurrentIcon(() => STAR_NODE);
            flush();
            expect(container.querySelector("svg polygon")).not.toBeNull();
        } finally {
            dispose();
        }
    });

    it("renders Solid component icons and supports adaptLucide", () => {
        const Star = adaptLucide(SolidStubIcon, { filledBehavior: "fill" });
        const AdaptedNode = adaptLucide(STAR_NODE);
        const container = document.createElement("div");
        const dispose = render(
            () => (
                <>
                    <Star filled={true} size={18} color="red" />
                    <AdaptedNode size={14} />
                </>
            ),
            container,
        );
        try {
            const svgs = container.querySelectorAll("svg");
            expect(svgs[0]!.getAttribute("data-stub")).toBe("component");
            expect(svgs[0]!.getAttribute("data-size")).toBe("18");
            expect(svgs[0]!.getAttribute("data-color")).toBe("red");
            expect(svgs[0]!.getAttribute("data-fill")).toBe("currentColor");
            expect(svgs[1]!.getAttribute("width")).toBe("14");
            expect(svgs[1]!.querySelector("polygon")).not.toBeNull();
        } finally {
            dispose();
        }
    });

    it("keeps getter-backed LucideIconNode attributes reactive and uncached across mounts", () => {
        const [d, setD] = createSignal("M0 0h10");
        const reactiveNode: LucideIconNode = [
            [
                "path",
                {
                    get d() {
                        return d();
                    },
                },
            ],
        ];
        const first = document.createElement("div");
        const second = document.createElement("div");
        const disposeFirst = render(
            () => <LucideIcon icon={reactiveNode} />,
            first,
        );
        try {
            expect(first.querySelector("path")?.getAttribute("d")).toBe(
                "M0 0h10",
            );
            setD("M2 2h12");
            flush();
            expect(first.querySelector("path")?.getAttribute("d")).toBe(
                "M2 2h12",
            );

            // A subsequent mount with the same node sees the current value, not the first mount's.
            const disposeSecond = render(
                () => <LucideIcon icon={reactiveNode} />,
                second,
            );
            try {
                expect(second.querySelector("path")?.getAttribute("d")).toBe(
                    "M2 2h12",
                );
            } finally {
                disposeSecond();
            }
        } finally {
            disposeFirst();
        }
    });
});
