import { carouselKeylines } from "@pureform/binding-core";
import type { ReactNode } from "react";
import { View } from "react-native";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { Carousel } from ".";
import { PureformProvider } from "..";
import { animated } from "../engine";
import { reanimated } from "../engines/reanimated";
import { presetRegistry } from "../testing/registry";
import type { TestRegistry } from "../testing/registry";
import { byTestId, mount, outside, settle } from "../testing/render";

let registry: TestRegistry;

beforeAll(async () => {
    registry = await presetRegistry(["carousel", "ripple"]);
});

afterEach(() => {
    document.body.innerHTML = "";
});

const ITEMS = Array.from({ length: 8 }, (_, index) => ({
    "aria-label": `Item ${index + 1}`,
    content: null,
}));

// The preset's 16px padding either side and 8px gap, in a 392px wide row.
const VIEWPORT = 392 - 32;
const GAP = 8;

const all = (id: string) => [
    ...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`),
];
const widths = (id: string) =>
    all(id).map((element) => Math.round(element.getBoundingClientRect().width));

const frames = async (count = 3) => {
    for (let i = 0; i < count; i++)
        await new Promise((resolve) => requestAnimationFrame(resolve));
    await settle();
};

describe.each([animated, reanimated])("the carousel with $name", (engine) => {
    const render = (node: ReactNode, motion: "reduce" | "full" = "reduce") =>
        mount(
            <PureformProvider
                registry={registry}
                engine={engine}
                motion={motion}
            >
                <View style={{ width: 392 }}>{node}</View>
            </PureformProvider>,
        );

    it("is a named region of pressable masks on the keylines", async () => {
        await render(<Carousel aria-label="Trips" items={ITEMS} />);
        await frames();
        const root = byTestId("pf-carousel-root");
        expect(root.getAttribute("role")).toBe("region");
        expect(root.getAttribute("aria-label")).toBe("Trips");
        const keylines = carouselKeylines("multiBrowse", VIEWPORT, GAP).map(
            Math.round,
        );
        expect(widths("pf-carousel-mask").slice(0, keylines.length)).toEqual(
            keylines,
        );
        expect(new Set(widths("pf-carousel-content"))).toEqual(
            new Set([keylines[0]]),
        );
        expect(all("pf-carousel-mask")[0]!.getAttribute("aria-label")).toBe(
            "Item 1",
        );
        // Material's extra-large corners on each mask.
        expect(
            getComputedStyle(all("pf-carousel-mask")[0]!).borderTopLeftRadius,
        ).toBe("28px");
    });

    it("doesn't mask uncontained items", async () => {
        await render(
            <Carousel layout="uncontained" itemWidth={150} items={ITEMS} />,
        );
        await frames();
        expect(new Set(widths("pf-carousel-mask"))).toEqual(new Set([150]));
    });

    it("scrolls to the page at once under reduced motion, and smoothly otherwise", async () => {
        for (const motion of ["reduce", "full"] as const) {
            const page = outside(0);
            await render(
                <page.Holder>
                    {(value) => (
                        <Carousel
                            layout="uncontained"
                            itemWidth={100}
                            items={ITEMS}
                            page={value}
                        />
                    )}
                </page.Holder>,
                motion,
            );
            await frames();
            // The scroll's behaviour, not how far it got after a frame: a slow frame can end a
            // smooth scroll.
            const group = byTestId("pf-carousel-item-group");
            const scrolls: ScrollToOptions[] = [];
            const scroll = group.scroll.bind(group);
            group.scroll = ((options: ScrollToOptions) => {
                scrolls.push(options);
                scroll(options);
            }) as typeof group.scroll;
            await page.set(2);
            await frames(1);
            expect(scrolls.at(-1)).toMatchObject({
                left: 2 * (100 + GAP),
                behavior: motion === "reduce" ? "auto" : "smooth",
            });
            if (motion === "reduce") {
                // oxlint-disable-next-line vitest/no-conditional-expect -- only reduced motion lands at once
                expect(group.scrollLeft).toBe(2 * (100 + GAP));
            }
            document.body.innerHTML = "";
        }
    });

    it("takes a function of each item in style and slotProps", async () => {
        await render(
            <Carousel
                aria-label="Trips"
                items={ITEMS.slice(0, 3)}
                style={{
                    content: (item) =>
                        item.index === 1 ? { opacity: 0.5 } : undefined,
                }}
                slotProps={{
                    item: (item) => ({ "aria-label": `slot ${item.index}` }),
                }}
            />,
        );
        expect(
            all("pf-carousel-item").map((item) =>
                item.getAttribute("aria-label"),
            ),
        ).toEqual(["slot 0", "slot 1", "slot 2"]);
        expect(
            all("pf-carousel-content").map(
                (content) => getComputedStyle(content).opacity,
            ),
        ).toEqual(["1", "0.5", "1"]);
    });

    it("scrolls an off-screen item into view when it receives keyboard focus", async () => {
        const onPageChange = vi.fn();
        await render(
            <Carousel
                items={ITEMS}
                itemWidth={200}
                onPageChange={onPageChange}
            />,
        );
        const masks = all("pf-carousel-mask");
        const last = masks[masks.length - 1]!;
        last.focus();
        await settle();
        expect(onPageChange).toHaveBeenCalledWith({ page: ITEMS.length - 1 });
    });
});
