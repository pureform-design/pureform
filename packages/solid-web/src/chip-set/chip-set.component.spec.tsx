import { testIds } from "@pureform/anatomy";
import { createSignal } from "solid-js";
import { describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";

import { ChipSet } from ".";
import type { ChangeDetails } from "..";
import { PureformProvider } from "..";
import { chipSetRegistry } from "../__fixtures__/registry";
import { byTestId, mount, settle } from "../testing/mount";

const withRegistry = (view: () => unknown) =>
    mount(() => (
        <PureformProvider registry={chipSetRegistry()}>
            {view() as never}
        </PureformProvider>
    ));

const chips = () =>
    [...byTestId(testIds.chipSet.root).children] as HTMLButtonElement[];

describe("ChipSet, ready-made", () => {
    it("gives an item test ids by part, as List's items do", async () => {
        withRegistry(() => (
            <ChipSet
                aria-label="Suggestions"
                items={[{ label: "Reply", testId: { label: "reply-label" } }]}
            />
        ));
        await settle();
        expect(
            document.querySelector('[data-testid="reply-label"]')?.textContent,
        ).toBe("Reply");
    });

    it("gives an item its own parts' class and style over the set's chipProps, and no other chip's", async () => {
        withRegistry(() => (
            <ChipSet
                aria-label="Suggestions"
                chipProps={{
                    class: { label: "every" },
                    style: { root: { opacity: 0.9 } },
                }}
                items={[
                    {
                        label: "Reply",
                        class: { root: "own" },
                        style: { root: { opacity: 0.4 } },
                    },
                    { label: "Forward" },
                ]}
            />
        ));
        await settle();
        expect(chips()[0]!.classList.contains("own")).toBe(true);
        expect(chips()[0]!.querySelector(".every")).not.toBeNull();
        expect(chips()[0]!.style.opacity).toBe("0.4");
        expect(chips()[1]!.classList.contains("own")).toBe(false);
        expect(chips()[1]!.style.opacity).toBe("0.9");
    });

    it("renders a wrapping group of chips in the set's variants", async () => {
        withRegistry(() => (
            <ChipSet
                aria-label="Suggestions"
                variant="elevated"
                items={[{ label: "Reply" }, { label: "Forward" }]}
            />
        ));
        await settle();
        const root = byTestId(testIds.chipSet.root);
        expect(root.getAttribute("role")).toBe("group");
        expect(root.getAttribute("aria-label")).toBe("Suggestions");
        expect(root.className).toBe("chip-set");
        expect(chips().map((chip) => chip.className)).toEqual([
            "chip chip--variant-elevated",
            "chip chip--variant-elevated",
        ]);
        expect(chips()[0]?.hasAttribute("aria-pressed")).toBe(false);
    });

    it("keeps its chips on one line with singleLine", async () => {
        withRegistry(() => <ChipSet singleLine items={[{ label: "A" }]} />);
        await settle();
        expect(byTestId(testIds.chipSet.root).className).toBe(
            "chip-set chip-set--singleLine-true",
        );
    });

    it("keeps one filter chip on in a single-select set", async () => {
        const onValueChange =
            vi.fn<(details: ChangeDetails<"value", string[]>) => void>();
        withRegistry(() => (
            <ChipSet
                selectable="single"
                defaultValue={["vegan"]}
                onValueChange={onValueChange}
                items={[
                    { value: "vegan", label: "Vegan" },
                    { value: "nut-free", label: "Nut free" },
                ]}
            />
        ));
        await settle();
        const [vegan, nutFree] = chips();
        expect(vegan?.getAttribute("aria-pressed")).toBe("true");
        expect(vegan?.className).toContain("chip--toggle-true");
        expect(nutFree?.getAttribute("aria-pressed")).toBe("false");
        await userEvent.click(nutFree!);
        await settle();
        expect(vegan?.getAttribute("aria-pressed")).toBe("false");
        expect(nutFree?.getAttribute("aria-pressed")).toBe("true");
        expect(onValueChange.mock.calls.at(-1)?.[0]).toMatchObject({
            value: ["nut-free"],
        });
    });

    it("presses several in a multiple-select set, and moves focus with the arrows", async () => {
        withRegistry(() => (
            <ChipSet
                selectable="multiple"
                items={[{ label: "A" }, { label: "B" }, { label: "C" }]}
            />
        ));
        await settle();
        const [a, b, c] = chips();
        await userEvent.click(a!);
        await userEvent.click(c!);
        await settle();
        expect(
            chips().map((chip) => chip.getAttribute("aria-pressed")),
        ).toEqual(["true", "false", "true"]);
        c?.focus();
        await userEvent.keyboard("{ArrowLeft}");
        await settle();
        expect(document.activeElement).toBe(b);
    });

    it("keeps chips mounted with flat update cost when items and inline value arrays reallocate", async () => {
        const [active, setActive] = createSignal("vegan");
        const [override, setOverride] = createSignal(false);
        const [tick, setTick] = createSignal(0);

        withRegistry(() => (
            <ChipSet
                selectable="single"
                value={[active()]}
                onValueChange={(details) => {
                    const next = details.value[0];
                    if (next) setActive(next);
                }}
                items={[
                    {
                        value: "vegan",
                        label: override() ? "Vegan•" : "Vegan",
                        onClick: () => setTick((n) => n + 1),
                    },
                    { value: "nut-free", label: "Nut free" },
                    { value: "dairy-free", label: "Dairy free" },
                ]}
            />
        ));
        await settle();
        const initial = chips();
        expect(initial[0]?.textContent).toBe("Vegan");

        const mutationsPerCycle: number[] = [];
        const observer = new MutationObserver((records) => {
            mutationsPerCycle[mutationsPerCycle.length - 1] =
                (mutationsPerCycle.at(-1) ?? 0) + records.length;
        });
        observer.observe(byTestId(testIds.chipSet.root), {
            subtree: true,
            attributes: true,
            characterData: true,
            childList: true,
        });
        try {
            for (let i = 0; i < 12; i++) {
                mutationsPerCycle.push(0);
                setOverride((v) => !v);
                setActive(i % 2 === 0 ? "nut-free" : "vegan");
                await settle();
            }
        } finally {
            observer.disconnect();
        }
        expect(chips()).toEqual(initial);
        expect(initial[0]?.textContent).toBe("Vegan");
        expect(initial[0]?.getAttribute("aria-pressed")).toBe("true");
        expect(mutationsPerCycle.at(-1)).toBeLessThanOrEqual(
            mutationsPerCycle[0]! + 2,
        );

        await userEvent.click(initial[0]!);
        await settle();
        expect(tick()).toBe(1);
    });
});

describe("ChipSet, composed", () => {
    it("gives its chips the set's variants, under their own", async () => {
        withRegistry(() => (
            <ChipSet.Root selectedColor="secondary" variant="elevated">
                <ChipSet.Chip label="Left" variant="outlined" />
                <ChipSet.Chip label="Right" />
            </ChipSet.Root>
        ));
        await settle();
        const [left, right] = chips();
        expect(left?.className).toBe(
            "chip chip--variant-outlined chip--selectedColor-secondary",
        );
        expect(right?.className).toBe(
            "chip chip--variant-elevated chip--selectedColor-secondary",
        );
    });
});

describe("ChipSet, slot props", () => {
    it("keys its own parts flat and gives every chip chipProps under its own", async () => {
        withRegistry(() => (
            <ChipSet
                aria-label="Filters"
                class={{ root: "filters" }}
                chipProps={{ class: { label: "caps" }, testId: "c" }}
                items={[{ label: "A" }, { label: "B", testId: "own" }]}
            />
        ));
        await settle();
        expect(byTestId(testIds.chipSet.root).className).toBe(
            "chip-set filters",
        );
        expect(byTestId("c-label").className).toContain("caps");
        expect(byTestId("own-label").className).toContain("caps");
    });
});
