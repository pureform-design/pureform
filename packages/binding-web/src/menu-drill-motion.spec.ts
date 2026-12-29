import { sampleSpring } from "@pureform/core";
import { formatLinearEasing } from "@pureform/css-lowering";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
    MENU_DRILL_TIMING,
    menuDrillFrom,
    menuDrillTiming,
    menuDrillTo,
} from "./menu-drill-motion";

// A menu's content with a row per entry, each with its label.
const level = (rows: readonly string[], height = 48) => {
    const content = document.createElement("div");
    content.setAttribute("role", "menu");
    content.style.cssText = "position: absolute; top: 0; left: 0; width: 200px";
    for (const value of rows) {
        const item = document.createElement("div");
        item.dataset["part"] = "item";
        item.dataset["value"] = value;
        item.style.cssText = `height: ${height}px; padding-inline-start: ${value === "pf-menu-back" ? 40 : 12}px`;
        const label = document.createElement("span");
        label.dataset["pfPart"] = "item-label";
        label.textContent = value;
        item.append(label);
        content.append(item);
    }
    document.body.append(content);
    return content;
};

describe("the drilled menu's motion", () => {
    afterEach(() => {
        document.body.replaceChildren();
        vi.restoreAllMocks();
    });

    it("grows the content to the new level, moves the pressed label into the header, and fades the rest in", () => {
        const content = level(["cut", "copy", "share"]);
        const snapshot = menuDrillFrom(content, "share", "pf-menu-back");
        expect(snapshot!.height).toBe(144);
        const was = snapshot!.label!;
        content.replaceChildren(
            ...level(["pf-menu-back", "mail", "link", "print"]).children,
        );
        const animations = menuDrillTo(content, snapshot);
        const [size, label, ...fades] = animations;
        const frames = (size!.effect as KeyframeEffect).getKeyframes();
        expect([frames[0]!["height"], frames[1]!["height"]]).toEqual([
            "144px",
            "192px",
        ]);
        const header = content.querySelector(
            '[data-value="pf-menu-back"] [data-pf-part="item-label"]',
        )!;
        expect((label!.effect as KeyframeEffect).target).toBe(header);
        const now = header.getBoundingClientRect();
        expect(
            (label!.effect as KeyframeEffect).getKeyframes()[0]!["transform"],
        ).toBe(`translate(${was.left - now.left}px, ${was.top - now.top}px)`);
        // The three other rows.
        expect(fades).toHaveLength(3);
    });

    it("does nothing under reduced motion", () => {
        vi.spyOn(window, "matchMedia").mockReturnValue({
            matches: true,
        } as MediaQueryList);
        const content = level(["cut", "share"]);
        const snapshot = menuDrillFrom(content, "share", "pf-menu-back");
        content.replaceChildren(...level(["pf-menu-back", "mail"]).children);
        expect(menuDrillTo(content, snapshot)).toEqual([]);
    });

    it("runs on the theme's spring when its vars are set, and on the fixed curve otherwise", () => {
        const content = level(["cut"]);
        expect(menuDrillTiming(content, "--springs-spatial-default")).toBe(
            MENU_DRILL_TIMING,
        );
        content.style.cssText +=
            "; --springs-spatial-default-stiffness: 700; --springs-spatial-default-damping: 0.9; --springs-spatial-default-mass: 1";
        const sampled = sampleSpring({
            type: "spring",
            stiffness: 700,
            damping: 0.9,
            mass: 1,
        });
        const timing = menuDrillTiming(content, "--springs-spatial-default");
        expect(timing).toEqual({
            duration: sampled.duration,
            easing: formatLinearEasing(sampled.points),
        });
        const snapshot = menuDrillFrom(content, "cut", "pf-menu-back");
        content.replaceChildren(...level(["pf-menu-back", "mail"]).children);
        const [size] = menuDrillTo(content, snapshot, timing);
        const run = size!.effect!.getTiming();
        expect(run.duration).toBe(sampled.duration);
        expect(run.easing).toMatch(/^linear\(/);
    });

    it("keeps parent menu rows from wrapping or shifting when returning from a narrower submenu", () => {
        const content = document.createElement("div");
        content.setAttribute("role", "menu");
        content.style.cssText =
            "position: absolute; top: 0; left: 0; display: flex; flex-direction: column; width: fit-content; max-width: 280px; font: 14px/20px sans-serif;";

        const makeRow = (value: string, text: string) => {
            const item = document.createElement("div");
            item.dataset["part"] = "item";
            item.dataset["value"] = value;
            item.style.cssText =
                "display: flex; align-items: center; width: 100%; box-sizing: border-box; padding: 8px 12px;";
            const label = document.createElement("span");
            label.dataset["pfPart"] = "item-label";
            label.textContent = text;
            item.append(label);
            return item;
        };

        // Start in a narrower submenu.
        content.append(
            makeRow("pf-menu-back", "Submenu"),
            makeRow("a", "One"),
            makeRow("b", "Two"),
        );
        document.body.append(content);
        const snapshot = menuDrillFrom(content, "pf-menu-back", "sub");

        // Replace with a wider parent menu whose rows and groups would wrap if squeezed to submenu width.
        const longRow = makeRow("long", "Export document to Markdown format");
        const subRow = makeRow("sub", "Submenu");
        const group = document.createElement("div");
        group.dataset["pfPart"] = "item-group";
        group.style.cssText =
            "display: flex; flex-direction: column; width: 100%;";
        const groupedRow = makeRow("below", "Delete all selected documents");
        group.append(groupedRow);
        content.replaceChildren(longRow, subRow, group);

        const targetContentWidth = content.getBoundingClientRect().width;
        expect(targetContentWidth).toBeGreaterThan(snapshot!.width + 40);

        const longLabelEl = longRow.querySelector(
            '[data-pf-part="item-label"]',
        )!;
        const subLabelEl = subRow.querySelector('[data-pf-part="item-label"]')!;
        const groupedLabelEl = groupedRow.querySelector(
            '[data-pf-part="item-label"]',
        )!;

        const expectedLongLabel = longLabelEl.getBoundingClientRect();
        const expectedSubLabel = subLabelEl.getBoundingClientRect();
        const expectedGroupedLabel = groupedLabelEl.getBoundingClientRect();
        const expectedSubRowWidth = subRow.getBoundingClientRect().width;

        const animations = menuDrillTo(content, snapshot);
        for (const animation of animations) {
            animation.pause();
        }

        // At both start and mid-transition, content animates from the narrower submenu width while
        // every row and group keeps its final unsqueezed layout and text metrics.
        for (const time of [0, MENU_DRILL_TIMING.duration / 2]) {
            for (const animation of animations) {
                animation.currentTime = time;
            }
            if (time === 0) {
                expect(content.getBoundingClientRect().width).toBeCloseTo(
                    snapshot!.width,
                    0,
                );
                // The FLIP label starts at the submenu's back-row label position.
                const startSubLabel = subLabelEl.getBoundingClientRect();
                expect(startSubLabel.left).toBeCloseTo(
                    snapshot!.label!.left,
                    0,
                );
                expect(startSubLabel.top).toBeCloseTo(snapshot!.label!.top, 0);
            }

            const curLongLabel = longLabelEl.getBoundingClientRect();
            const curGroupedLabel = groupedLabelEl.getBoundingClientRect();

            expect(subRow.getBoundingClientRect().width).toBeCloseTo(
                expectedSubRowWidth,
                0,
            );
            expect(curLongLabel.height).toBeCloseTo(
                expectedLongLabel.height,
                0,
            );
            expect(curLongLabel.width).toBeCloseTo(expectedLongLabel.width, 0);
            expect(curLongLabel.left).toBeCloseTo(expectedLongLabel.left, 0);
            expect(curLongLabel.top).toBeCloseTo(expectedLongLabel.top, 0);
            expect(curGroupedLabel.height).toBeCloseTo(
                expectedGroupedLabel.height,
                0,
            );
            expect(curGroupedLabel.width).toBeCloseTo(
                expectedGroupedLabel.width,
                0,
            );
            expect(curGroupedLabel.left).toBeCloseTo(
                expectedGroupedLabel.left,
                0,
            );
            expect(curGroupedLabel.top).toBeCloseTo(
                expectedGroupedLabel.top,
                0,
            );
        }

        // After finishing, content and labels settle at their natural target geometry.
        for (const animation of animations) {
            animation.finish();
        }
        expect(content.getBoundingClientRect().width).toBeCloseTo(
            targetContentWidth,
            0,
        );
        expect(subLabelEl.getBoundingClientRect().top).toBeCloseTo(
            expectedSubLabel.top,
            0,
        );
    });
});
