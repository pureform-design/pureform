import { render } from "@solidjs/web";
import { describe, expect, it } from "vitest";

import { MaterialSymbol, adaptMaterialSymbol } from "./solid";

describe("@pureform/icons-material-symbols/solid", () => {
    it("renders with default slot-inheriting styles and no font-variation-settings", () => {
        const container = document.createElement("div");
        const dispose = render(() => <MaterialSymbol name="home" />, container);
        try {
            const span = container.querySelector("span")!;
            expect(span.textContent).toBe("home");
            expect(span.className).toBe("material-symbols-outlined");
            expect(span.style.fontSize).toBe("1em");
            expect(span.style.lineHeight).toBe("1");
            expect(span.style.fontVariationSettings).toBe("");
        } finally {
            dispose();
        }
    });

    it("applies explicit variant, axes, and adaptMaterialSymbol defaults", () => {
        const FavIcon = adaptMaterialSymbol("favorite", {
            variant: "rounded",
            weight: 500,
        });
        const container = document.createElement("div");
        const dispose = render(
            () => <FavIcon filled={true} size={20} class="extra" />,
            container,
        );
        try {
            const span = container.querySelector("span")!;
            expect(span.textContent).toBe("favorite");
            expect(span.className).toBe("material-symbols-rounded extra");
            expect(span.style.fontSize).toBe("20px");
            expect(span.style.fontVariationSettings).toBe(
                '"FILL" 1, "wght" 500',
            );
        } finally {
            dispose();
        }
    });
});
