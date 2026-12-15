import { render } from "@solidjs/web";
import { describe, expect, it } from "vitest";

import {
    type LucideComponentProps,
    LucideIcon,
    type LucideIconNode,
    adaptLucide,
} from "./solid";

const STAR_NODE: LucideIconNode = [
    ["polygon", { points: "12 2 15 9 22 9 17 14 19 21 12 17 5 21 7 14 2 9" }],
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

describe("@pureform/icons-lucide/solid", () => {
    it("renders IconNode arrays natively with filledBehavior", () => {
        const container = document.createElement("div");
        const dispose = render(
            () => (
                <LucideIcon
                    icon={STAR_NODE}
                    filled={true}
                    filledBehavior="fill"
                />
            ),
            container,
        );
        try {
            const svg = container.querySelector("svg")!;
            expect(svg.getAttribute("width")).toBe("1em");
            expect(svg.getAttribute("fill")).toBe("currentColor");
            expect(svg.querySelector("polygon")).not.toBeNull();
        } finally {
            dispose();
        }
    });

    it("renders Solid component icons and supports adaptLucide", () => {
        const Star = adaptLucide(SolidStubIcon, { filledBehavior: "fill" });
        const container = document.createElement("div");
        const dispose = render(
            () => <Star filled={true} size={18} color="red" />,
            container,
        );
        try {
            const svg = container.querySelector("svg")!;
            expect(svg.getAttribute("data-stub")).toBe("component");
            expect(svg.getAttribute("data-size")).toBe("18");
            expect(svg.getAttribute("data-color")).toBe("red");
            expect(svg.getAttribute("data-fill")).toBe("currentColor");
        } finally {
            dispose();
        }
    });
});
