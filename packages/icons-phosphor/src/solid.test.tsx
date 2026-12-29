import { render } from "@solidjs/web";
import { createSignal, flush } from "solid-js";
import { describe, expect, it } from "vitest";

import {
    type PhosphorComponentProps,
    PhosphorIcon,
    adaptPhosphor,
} from "./solid";

function SolidStubPhosphor(props: PhosphorComponentProps) {
    return (
        <svg
            data-icon="primary"
            data-size={String(props.size ?? "")}
            data-color={String(props.color ?? "")}
            data-weight={String(props.weight ?? "")}
        />
    );
}

function AltSolidStubPhosphor(props: PhosphorComponentProps) {
    return (
        <svg
            data-icon="alt"
            data-weight={String(props.weight ?? "")}
        />
    );
}

describe("@pureform/icons-phosphor/solid", () => {
    it("defaults to 1em / currentColor / regular and switches to fill when filled", () => {
        const container = document.createElement("div");
        const dispose = render(
            () => <PhosphorIcon icon={SolidStubPhosphor} filled={true} />,
            container,
        );
        try {
            const svg = container.querySelector("svg")!;
            expect(svg.getAttribute("data-size")).toBe("1em");
            expect(svg.getAttribute("data-color")).toBe("currentColor");
            expect(svg.getAttribute("data-weight")).toBe("fill");
        } finally {
            dispose();
        }
    });

    it("supports adaptPhosphor and explicit weight override", () => {
        const House = adaptPhosphor(SolidStubPhosphor, {
            filledWeight: "duotone",
        });
        const container = document.createElement("div");
        const dispose = render(
            () => <House filled={true} weight="bold" size={22} />,
            container,
        );
        try {
            const svg = container.querySelector("svg")!;
            expect(svg.getAttribute("data-size")).toBe("22");
            expect(svg.getAttribute("data-weight")).toBe("bold");
        } finally {
            dispose();
        }
    });

    it("updates reactively when icon component prop changes", () => {
        const [alt, setAlt] = createSignal(false);
        const container = document.createElement("div");
        const dispose = render(
            () => (
                <PhosphorIcon
                    icon={alt() ? AltSolidStubPhosphor : SolidStubPhosphor}
                    filled={true}
                />
            ),
            container,
        );
        try {
            expect(
                container.querySelector("svg")?.getAttribute("data-icon"),
            ).toBe("primary");

            setAlt(true);
            flush();
            expect(
                container.querySelector("svg")?.getAttribute("data-icon"),
            ).toBe("alt");
            expect(
                container.querySelector("svg")?.getAttribute("data-weight"),
            ).toBe("fill");
        } finally {
            dispose();
        }
    });
});
