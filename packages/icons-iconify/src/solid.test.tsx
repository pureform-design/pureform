import { render } from "@solidjs/web";
import { describe, expect, it } from "vitest";

import {
    IconifyIcon,
    type IconifyIconData,
    IconifyProvider,
    type IconifyRendererProps,
    adaptIconify,
} from "./solid";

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

function SolidStubRenderer(props: IconifyRendererProps) {
    return (
        <span
            data-renderer="true"
            data-icon={props.icon}
            data-width={String(props.width ?? "")}
        />
    );
}

describe("@pureform/icons-iconify/solid", () => {
    it("renders IconifyIconData inline and swaps to filledIcon when filled", () => {
        const Home = adaptIconify(HOME_OUTLINE, { filledIcon: HOME_FILLED });
        const container = document.createElement("div");
        const dispose = render(() => <Home filled={true} />, container);
        try {
            const svg = container.querySelector("svg")!;
            expect(svg.getAttribute("width")).toBe("1em");
            expect(svg.getAttribute("viewBox")).toBe("0 0 24 24");
            expect(svg.innerHTML).toContain("M10 20v-6h4v6");
        } finally {
            dispose();
        }
    });

    it("delegates string icon names to IconifyProvider", () => {
        const container = document.createElement("div");
        const dispose = render(
            () => (
                <IconifyProvider renderer={SolidStubRenderer}>
                    <IconifyIcon
                        icon="mdi:home-outline"
                        filledIcon="mdi:home"
                        filled={true}
                        size={20}
                    />
                </IconifyProvider>
            ),
            container,
        );
        try {
            const span = container.querySelector("span")!;
            expect(span.getAttribute("data-icon")).toBe("mdi:home");
            expect(span.getAttribute("data-width")).toBe("20");
        } finally {
            dispose();
        }
    });
});
