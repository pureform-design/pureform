import { testIds } from "@pureform/anatomy";
import { createSignal } from "solid-js";
import { describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";

import { ButtonGroup } from ".";
import type { ChangeDetails } from "..";
import { PureformProvider } from "..";
import { buttonGroupRegistry } from "../__fixtures__/registry";
import { byTestId, mount, settle } from "../testing/mount";

const withRegistry = (view: () => unknown) =>
    mount(() => (
        <PureformProvider registry={buttonGroupRegistry()}>
            {view() as never}
        </PureformProvider>
    ));

const buttons = () =>
    [...byTestId(testIds.buttonGroup.root).children] as HTMLElement[];

describe("ButtonGroup, ready-made", () => {
    it("gives an item test ids by part, as List's items do", async () => {
        withRegistry(() => (
            <ButtonGroup
                items={[{ label: "Day", testId: { label: "day-label" } }]}
            />
        ));
        await settle();
        expect(
            document.querySelector('[data-testid="day-label"]')?.textContent,
        ).toBe("Day");
    });

    it("gives an item its own parts' class over the group's buttonProps, and no other button's", async () => {
        withRegistry(() => (
            <ButtonGroup
                buttonProps={{ class: { label: "every" } }}
                items={[
                    { label: "Day", class: { root: "own" } },
                    { label: "Week" },
                ]}
            />
        ));
        await settle();
        expect(buttons()[0]!.classList.contains("own")).toBe(true);
        expect(buttons()[0]!.querySelector(".every")).not.toBeNull();
        expect(buttons()[1]!.classList.contains("own")).toBe(false);
        expect(buttons()[1]!.querySelector(".every")).not.toBeNull();
    });

    it("renders a group of buttons in its size, each single in a standard group", async () => {
        withRegistry(() => (
            <ButtonGroup
                aria-label="Actions"
                size="medium"
                variant="tonal"
                items={[{ label: "Copy" }, { label: "Paste" }]}
            />
        ));
        await settle();
        const root = byTestId(testIds.buttonGroup.root);
        expect(root.getAttribute("role")).toBe("group");
        expect(root.className).toBe("button-group button-group--size-medium");
        expect(buttons().map((button) => button.className)).toEqual([
            "button button--variant-tonal button--size-medium button--position-single",
            "button button--variant-tonal button--size-medium button--position-single",
        ]);
        expect(buttons()[0]?.hasAttribute("aria-pressed")).toBe(false);
    });

    it("places a connected group's buttons by index, icon-only items as icon buttons", async () => {
        withRegistry(() => (
            <ButtonGroup
                connected
                variant="text"
                items={[
                    { label: "Bold" },
                    { icon: "I", "aria-label": "Italic" },
                    { label: "Underline" },
                ]}
            />
        ));
        await settle();
        expect(byTestId(testIds.buttonGroup.root).className).toBe(
            "button-group button-group--connected-true",
        );
        const [first, middle, last] = buttons();
        expect(first?.className).toContain("button--position-first");
        expect(middle?.className).toContain("icon-button--position-middle");
        expect(middle?.className).toContain("icon-button--variant-standard");
        expect(middle?.getAttribute("aria-label")).toBe("Italic");
        expect(last?.className).toContain("button--position-last");
    });

    it("keeps one button on in a single-select group", async () => {
        const onValueChange =
            vi.fn<(details: ChangeDetails<"value", string[]>) => void>();
        withRegistry(() => (
            <ButtonGroup
                connected
                selectable="single"
                defaultValue={["week"]}
                onValueChange={onValueChange}
                items={[
                    { value: "day", label: "Day" },
                    { value: "week", label: "Week" },
                    { value: "month", label: "Month" },
                ]}
            />
        ));
        await settle();
        const [day, week] = buttons();
        expect(day?.getAttribute("aria-pressed")).toBe("false");
        expect(week?.getAttribute("aria-pressed")).toBe("true");
        expect(week?.className).toContain("button--toggle-true");
        expect(day?.hasAttribute("role")).toBe(false);
        await userEvent.click(day!);
        await settle();
        expect(day?.getAttribute("aria-pressed")).toBe("true");
        expect(week?.getAttribute("aria-pressed")).toBe("false");
        expect(onValueChange.mock.calls.at(-1)?.[0]).toMatchObject({
            value: ["day"],
        });
    });

    it("presses several in a multiple-select group, and moves focus with the arrows", async () => {
        withRegistry(() => (
            <ButtonGroup
                selectable="multiple"
                items={[{ label: "A" }, { label: "B" }, { label: "C" }]}
            />
        ));
        await settle();
        const [a, b, c] = buttons();
        await userEvent.click(a!);
        await userEvent.click(c!);
        await settle();
        expect(
            buttons().map((button) => button.getAttribute("aria-pressed")),
        ).toEqual(["true", "false", "true"]);
        c?.focus();
        await userEvent.keyboard("{ArrowLeft}");
        await settle();
        expect(document.activeElement).toBe(b);
    });

    it("keeps buttons mounted and reactive when items and inline value arrays reallocate", async () => {
        const [active, setActive] = createSignal("day");
        const [override, setOverride] = createSignal(false);
        const [tick, setTick] = createSignal(0);

        withRegistry(() => (
            <ButtonGroup
                connected
                selectable="single"
                value={[active()]}
                onValueChange={(details) => {
                    const next = details.value[0];
                    if (next) setActive(next);
                }}
                items={[
                    {
                        value: "day",
                        label: override() ? "Day•" : "Day",
                        onClick: () => setTick((n) => n + 1),
                    },
                    { value: "week", label: "Week" },
                    { value: "month", label: "Month" },
                ]}
            />
        ));
        await settle();
        const initial = buttons();
        expect(initial[0]?.textContent).toBe("Day");

        // Repeatedly reallocate both items and value arrays across sustained updates.
        const mutationsPerCycle: number[] = [];
        const observer = new MutationObserver((records) => {
            mutationsPerCycle[mutationsPerCycle.length - 1] =
                (mutationsPerCycle.at(-1) ?? 0) + records.length;
        });
        observer.observe(byTestId(testIds.buttonGroup.root), {
            subtree: true,
            attributes: true,
            characterData: true,
            childList: true,
        });
        try {
            for (let i = 0; i < 12; i++) {
                mutationsPerCycle.push(0);
                setOverride((v) => !v);
                setActive(i % 2 === 0 ? "week" : "day");
                await settle();
            }
        } finally {
            observer.disconnect();
        }
        expect(buttons()).toEqual(initial);
        expect(initial[0]?.textContent).toBe("Day");
        expect(initial[0]?.getAttribute("aria-pressed")).toBe("true");
        // Sustained updates must stay flat rather than growing across cycles.
        expect(mutationsPerCycle.at(-1)).toBeLessThanOrEqual(
            mutationsPerCycle[0]! + 2,
        );

        await userEvent.click(initial[0]!);
        await settle();
        expect(tick()).toBe(1);
    });
});

describe("ButtonGroup, composed", () => {
    it("gives its buttons the group's variants, under their own", async () => {
        withRegistry(() => (
            <ButtonGroup.Root size="large" connected>
                <ButtonGroup.Button
                    label="Left"
                    position="first"
                    variant="outlined"
                />
                <ButtonGroup.IconButton
                    icon="+"
                    aria-label="Add"
                    position="last"
                />
            </ButtonGroup.Root>
        ));
        await settle();
        const [left, add] = buttons();
        expect(left?.className).toBe(
            "button button--variant-outlined button--size-large button--position-first",
        );
        expect(add?.className).toContain("icon-button--size-large");
        expect(add?.className).toContain("icon-button--position-last");
    });
});

describe("ButtonGroup, slot props", () => {
    it("keys its own parts flat and gives every button buttonProps under its own", async () => {
        withRegistry(() => (
            <ButtonGroup
                aria-label="View"
                class={{ root: "views" }}
                buttonProps={{ class: { label: "caps" }, testId: "b" }}
                items={[{ label: "Day" }, { label: "Week", testId: "own" }]}
            />
        ));
        await settle();
        expect(byTestId(testIds.buttonGroup.root).className).toContain("views");
        expect(byTestId("b-label").className).toContain("caps");
        expect(byTestId("own-label").className).toContain("caps");
    });
});
