// Toggling `NavigationRail`'s `expanded` prop must not shift the rail's or its items' vertical
// height mid-transition or between resting states.

import { describe, expect, it } from "vitest";

import { COMPONENTS } from "./components";
import { mountCase, settlePlaced } from "./harness/page";

const railCase = COMPONENTS.find(
    (entry) => entry.component === "NavigationRail",
)!;

const nextFrame = () =>
    new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

const measure = (host: HTMLElement) => {
    const root = host.querySelector<HTMLElement>('[data-pf-part="root"]')!;
    const items = [
        ...host.querySelectorAll<HTMLElement>('[data-pf-part="item"]'),
    ];
    return {
        rootWidth: root.getBoundingClientRect().width,
        rootHeight: root.getBoundingClientRect().height,
        itemHeights: items.map((item) => item.getBoundingClientRect().height),
    };
};

describe("NavigationRail expanded motion", () => {
    it("keeps root and item heights stable across expand and collapse frames", async () => {
        const baseProps = { defaultValue: "home" };
        const scene = mountCase(
            railCase,
            { ...baseProps, expanded: false },
            { provider: { motion: "full" } },
        );
        await settlePlaced();

        const indicator = scene.host.querySelector<HTMLElement>(
            '[data-pf-part="indicator"]',
        )!;
        expect(
            getComputedStyle(indicator)
                .transitionProperty.split(",")
                .map((prop) => prop.trim()),
        ).not.toContain("height");

        const baseline = measure(scene.host);
        expect(baseline.rootHeight).toBeGreaterThan(0);
        expect(baseline.itemHeights.length).toBeGreaterThan(0);

        const assertStable = async (phase: string) => {
            for (let i = 0; i < 12; i++) {
                const sample = measure(scene.host);
                expect(
                    Math.abs(sample.rootHeight - baseline.rootHeight),
                    `${phase} frame ${i} rootHeight ${sample.rootHeight} vs ${baseline.rootHeight}`,
                ).toBeLessThanOrEqual(1);
                for (let j = 0; j < baseline.itemHeights.length; j++) {
                    expect(
                        Math.abs(
                            sample.itemHeights[j]! - baseline.itemHeights[j]!,
                        ),
                        `${phase} frame ${i} item[${j}] height ${sample.itemHeights[j]} vs ${baseline.itemHeights[j]}`,
                    ).toBeLessThanOrEqual(1);
                }
                await nextFrame();
            }
        };

        await scene.update({ ...baseProps, expanded: true });
        await assertStable("expand");
        await settlePlaced();
        expect(measure(scene.host).rootWidth).toBeGreaterThan(
            baseline.rootWidth,
        );
        await assertStable("expanded-rest");

        await scene.update({ ...baseProps, expanded: false });
        await assertStable("collapse");
        await settlePlaced();
        expect(
            Math.abs(measure(scene.host).rootWidth - baseline.rootWidth),
        ).toBeLessThanOrEqual(1);
        await assertStable("collapsed-rest");
    });
});
