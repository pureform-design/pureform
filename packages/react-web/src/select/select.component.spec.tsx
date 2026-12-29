import { compositeTestIds, testIds } from "@pureform/anatomy";
import { act, screen } from "@testing-library/react";
import { Profiler, type ReactNode, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";

import { Select } from ".";
import type { ChangeDetails } from "..";
import { PureformProvider } from "..";
import { textInputsRegistry } from "../__fixtures__/registry";
import { interact, mount, outside, settle } from "../testing/render";

const byTestId = <E extends HTMLElement = HTMLElement>(id: string): E =>
    screen.getByTestId(id) as E;

const ids = testIds.select;
const menu = compositeTestIds.selectMenu;

const ITEMS = [
    { value: "s", label: "Small" },
    { value: "m", label: "Medium" },
    { value: "l", label: "Large", disabled: true },
];

const withRegistry = (view: ReactNode) =>
    mount(
        <PureformProvider registry={textInputsRegistry()}>
            {view}
        </PureformProvider>,
    );

const frames = async (count = 3) => {
    for (let i = 0; i < count; i++)
        await new Promise((resolve) => requestAnimationFrame(resolve));
    await settle();
};

const item = (value: string) =>
    [
        ...document.querySelectorAll<HTMLElement>(
            `[data-testid="${menu.item}"]`,
        ),
    ].find((element) => element.dataset.value === value)!;

/** A select whose value its parent holds, taking every change it asks for, and `set` to change it
 *  from outside. */
const controlled = (initial: string | null) => {
    const handle = { set: (_value: string | null) => {} };
    function Controlled(props: { items: typeof ITEMS }): ReactNode {
        const [value, setValue] = useState(initial);
        handle.set = setValue;
        return (
            <Select
                label="Size"
                name="size"
                items={props.items}
                value={value}
                onValueChange={(details) => setValue(details.value)}
            />
        );
    }
    return {
        Controlled,
        set: (value: string | null): Promise<void> =>
            act(async () => {
                handle.set(value);
            }),
    };
};

describe("Select, multiple", () => {
    const MANY = [
        { value: "s", label: "Small" },
        { value: "m", label: "Medium" },
        { value: "l", label: "Large" },
    ];

    it("toggles options without closing the list, reporting an array each time", async () => {
        const onValueChange =
            vi.fn<
                (details: ChangeDetails<"value", readonly string[]>) => void
            >();
        withRegistry(
            <Select
                label="Size"
                multiple
                items={MANY}
                onValueChange={onValueChange}
            />,
        );
        await settle();
        const input = byTestId<HTMLInputElement>(ids.input);
        await interact(() => userEvent.click(input));
        await frames();
        await interact(() => userEvent.click(item("s")));
        await interact(() => userEvent.click(item("l")));
        expect(onValueChange).toHaveBeenNthCalledWith(1, { value: ["s"] });
        expect(onValueChange).toHaveBeenNthCalledWith(2, { value: ["s", "l"] });
        expect(input.getAttribute("aria-expanded")).toBe("true");
        expect(byTestId(menu.root).hidden).toBe(false);
        expect(input.value).toBe("Small, Large");
        expect(item("s").getAttribute("aria-selected")).toBe("true");
        expect(item("m").getAttribute("aria-selected")).toBe("false");
        expect(byTestId(menu.root).getAttribute("aria-multiselectable")).toBe(
            "true",
        );
        await interact(() => userEvent.click(item("s")));
        expect(onValueChange).toHaveBeenLastCalledWith({ value: ["l"] });
        expect(input.value).toBe("Large");
    });

    it("marks each chosen option with a check in its leading place, and leaves a single select's without", async () => {
        withRegistry(
            <Select label="Size" multiple items={MANY} defaultValue={["m"]} />,
        );
        await settle();
        const leading = (value: string) =>
            item(value).querySelector<HTMLElement>(
                `[data-testid="${menu.itemLeading}"]`,
            );
        const seen = (value: string) =>
            getComputedStyle(leading(value)!.querySelector("svg")!)
                .visibility === "visible";
        expect(seen("m")).toBe(true);
        expect(seen("s")).toBe(false);
        expect(leading("m")!.getAttribute("aria-hidden")).toBe("true");
        const input = byTestId<HTMLInputElement>(ids.input);
        await interact(() => userEvent.click(input));
        await frames();
        await interact(() => userEvent.click(item("s")));
        expect(seen("s")).toBe(true);
        // Chosen or not, the labels line up, and the check is drawn in the leading place.
        const labelLeft = (value: string) =>
            item(value)
                .querySelector(`[data-testid="${menu.itemLabel}"]`)!
                .getBoundingClientRect().left;
        expect(labelLeft("s")).toBe(labelLeft("l"));
        expect(leading("s")!.getBoundingClientRect().width).toBeGreaterThan(8);
        expect(
            leading("s")!.querySelector("svg")!.getBoundingClientRect().width,
        ).toBeGreaterThan(8);
        await interact(() => userEvent.click(item("m")));
        expect(seen("m")).toBe(false);
    });

    it("draws no leading place in a single select", async () => {
        withRegistry(<Select label="Size" items={MANY} defaultValue="m" />);
        await settle();
        expect(
            item("m").querySelector(`[data-testid="${menu.itemLeading}"]`),
        ).toBeNull();
    });

    it("toggles the highlighted option with Enter and Space, keeping the keys going", async () => {
        withRegistry(<Select label="Size" multiple items={MANY} />);
        await settle();
        const input = byTestId<HTMLInputElement>(ids.input);
        input.focus();
        await interact(() => userEvent.keyboard("{ArrowDown}"));
        await frames();
        await interact(() => userEvent.keyboard("{ArrowDown}{Enter}"));
        await interact(() => userEvent.keyboard("{ArrowDown} "));
        // The list opens on the first option, so these two are the second and third.
        expect(input.value).toBe("Medium, Large");
        expect(input.getAttribute("aria-expanded")).toBe("true");
        await interact(() => userEvent.keyboard("{ArrowUp}{Enter}"));
        expect(input.value).toBe("Large");
    });

    it("submits each chosen value under the same name, and resets to its default", async () => {
        const onValueChange =
            vi.fn<
                (details: ChangeDetails<"value", readonly string[]>) => void
            >();
        withRegistry(
            <form>
                <Select
                    label="Size"
                    name="size"
                    multiple
                    items={MANY}
                    defaultValue={["s", "m"]}
                    onValueChange={onValueChange}
                />
            </form>,
        );
        await settle();
        const input = byTestId<HTMLInputElement>(ids.input);
        const form = input.closest("form")!;
        expect(new FormData(form).getAll("size")).toEqual(["s", "m"]);
        await interact(() => userEvent.click(input));
        await frames();
        await interact(() => userEvent.click(item("l")));
        await interact(() => userEvent.click(item("s")));
        expect(new FormData(form).getAll("size")).toEqual(["m", "l"]);
        form.reset();
        await settle();
        await settle();
        expect(input.value).toBe("Small, Medium");
        expect(new FormData(form).getAll("size")).toEqual(["s", "m"]);
        expect(onValueChange).toHaveBeenLastCalledWith({
            value: ["s", "m"],
            reason: "reset",
        });
    });

    it("follows a controlled array, and takes a summary of the chosen options", async () => {
        const view = outside<readonly string[]>(["s"]);
        withRegistry(
            <view.Holder>
                {(value) => (
                    <Select
                        label="Size"
                        multiple
                        items={MANY}
                        value={value}
                        summary={(chosen) =>
                            chosen.length > 1
                                ? `${chosen.length} sizes`
                                : (chosen[0]?.label ?? "")
                        }
                    />
                )}
            </view.Holder>,
        );
        await settle();
        const input = byTestId<HTMLInputElement>(ids.input);
        expect(input.value).toBe("Small");
        await view.set(["s", "m", "l"]);
        expect(input.value).toBe("3 sizes");
        await view.set([]);
        expect(input.value).toBe("");
    });
});

describe("Select, option groups", () => {
    it("renders grouped options, anonymous segments, separators, rich item slots, and disabled groups", async () => {
        withRegistry(
            <Select
                label="Food"
                items={[
                    { value: "none", label: "None" },
                    { kind: "separator" },
                    {
                        kind: "group",
                        id: "fruit",
                        label: "Fruit",
                        items: [
                            {
                                value: "apple",
                                label: "Apple",
                                supportingText: "Crisp",
                                trailingText: "A",
                            },
                            { value: "pear", label: "Pear" },
                        ],
                    },
                    {
                        kind: "group",
                        id: "veg",
                        label: "Vegetables",
                        disabled: true,
                        items: [{ value: "kale", label: "Kale" }],
                    },
                ]}
            />,
        );
        await settle();
        const options = [
            ...document.querySelectorAll<HTMLElement>(
                `[data-testid="${menu.item}"]`,
            ),
        ];
        expect(options.map((option) => option.dataset.value)).toEqual([
            "none",
            "apple",
            "pear",
            "kale",
        ]);
        const groups = [
            ...document.querySelectorAll<HTMLElement>(
                `[data-testid="${menu.itemGroup}"]`,
            ),
        ];
        expect(groups).toHaveLength(3);
        expect(groups[0]!.hasAttribute("aria-labelledby")).toBe(false);
        expect(groups[1]!.className).toBe("menu__itemGroup");
        expect(groups[1]!.getAttribute("role")).toBe("group");
        const labels = document.querySelectorAll<HTMLElement>(
            `[data-testid="${menu.itemGroupLabel}"]`,
        );
        expect(labels[0]!.textContent).toBe("Fruit");
        expect(labels[0]!.className).toBe("menu__itemGroupLabel");
        expect(groups[1]!.getAttribute("aria-labelledby")).toBe(labels[0]!.id);
        expect(item("pear").parentElement).toBe(groups[1]);
        expect(item("kale").parentElement).toBe(groups[2]);
        expect(item("kale").getAttribute("aria-disabled")).toBe("true");
        expect(
            item("apple").querySelector(
                `[data-testid="${menu.itemSupportingText}"]`,
            )?.textContent,
        ).toBe("Crisp");
        expect(
            item("apple").querySelector(
                `[data-testid="${menu.itemTrailingText}"]`,
            )?.textContent,
        ).toBe("A");
        expect(
            byTestId(menu.root).querySelector(
                `[data-testid="${testIds.separator.root}"]`,
            ),
        ).not.toBeNull();
    });
});

describe("Select, ready-made", () => {
    it("renders the field, a hidden select, and the list drawn as a menu", async () => {
        withRegistry(
            <Select label="Size" items={ITEMS} defaultValue="m" name="size" />,
        );
        await settle();
        const root = byTestId(ids.root);
        expect(root.className).toBe("select select--trailingIcon-true");
        const input = byTestId<HTMLInputElement>(ids.input);
        expect(input.tagName).toBe("INPUT");
        expect(input.readOnly).toBe(true);
        expect(input.getAttribute("role")).toBe("combobox");
        expect(input.value).toBe("Medium");
        expect(input.getAttribute("aria-expanded")).toBe("false");
        expect(byTestId(ids.trailingIcon).querySelector("svg")).not.toBeNull();
        const hidden = byTestId<HTMLSelectElement>(ids.hiddenSelect);
        expect(hidden.className).toBe("");
        expect(hidden.value).toBe("m");
        expect([...hidden.options].map((option) => option.value)).toEqual([
            "s",
            "m",
            "l",
        ]);
        expect(byTestId(menu.root).className).toBe("menu");
        expect(byTestId(menu.root).hidden).toBe(true);
        expect(byTestId(menu.positioner).hidden).toBe(true);
        expect(byTestId(menu.root).getAttribute("data-scope")).toBe("select");
    });

    it("opens with a click and chooses an option, reporting the change once", async () => {
        const onValueChange =
            vi.fn<(details: ChangeDetails<"value", string | null>) => void>();
        withRegistry(
            <Select label="Size" items={ITEMS} onValueChange={onValueChange} />,
        );
        await settle();
        const input = byTestId<HTMLInputElement>(ids.input);
        await interact(() => userEvent.click(input));
        await frames();
        expect(input.getAttribute("aria-expanded")).toBe("true");
        expect(byTestId(menu.root).hidden).toBe(false);
        await interact(() => userEvent.click(item("s")));
        expect(onValueChange).toHaveBeenCalledExactlyOnceWith({ value: "s" });
        expect(input.value).toBe("Small");
        expect(byTestId(menu.root).hidden).toBe(true);
        expect(item("l").getAttribute("aria-disabled")).toBe("true");
    });

    it("opens on the first option starting with what's typed on the closed field, choosing nothing (APG)", async () => {
        const onValueChange =
            vi.fn<(details: ChangeDetails<"value", string | null>) => void>();
        const items = [
            { value: "s", label: "Small" },
            { value: "m", label: "Medium" },
            { value: "x", label: "Mini" },
        ];
        withRegistry(
            <Select
                label="Size"
                items={items}
                defaultValue="s"
                onValueChange={onValueChange}
            />,
        );
        await settle();
        const input = byTestId<HTMLInputElement>(ids.input);
        input.focus();
        await interact(() => userEvent.keyboard("m"));
        await frames();
        expect(input.getAttribute("aria-expanded")).toBe("true");
        expect(byTestId(menu.root).hidden).toBe(false);
        expect(item("m").hasAttribute("data-highlighted")).toBe(true);
        expect(onValueChange).not.toHaveBeenCalled();
        expect(input.value).toBe("Small");
        // Typed again in the list, the same letter goes on to the next starting with it.
        await interact(() => userEvent.keyboard("m"));
        await frames();
        expect(item("x").hasAttribute("data-highlighted")).toBe(true);
        await interact(() => userEvent.keyboard("{Enter}"));
        expect(onValueChange).toHaveBeenCalledExactlyOnceWith({ value: "x" });
    });

    it("opens a field as wide as the viewport onto a list that stays inside it", async () => {
        withRegistry(
            <div style={{ position: "absolute", left: 0, right: 0 }}>
                <Select label="Size" items={ITEMS} />
            </div>,
        );
        await settle();
        // The list opens against the field's input: as wide as the viewport, as the preset's is in
        // a full-width field.
        const input = byTestId(ids.input);
        input.style.boxSizing = "border-box";
        input.style.width = "100%";
        await interact(() => userEvent.click(input));
        await frames();
        expect(byTestId(menu.root).hidden).toBe(false);
        const width = document.documentElement.clientWidth;
        expect(input.getBoundingClientRect().width).toBe(width);
        expect(
            byTestId(menu.positioner).getBoundingClientRect().right,
        ).toBeLessThanOrEqual(width);
        expect(document.documentElement.scrollWidth).toBe(width);
    });

    it("controlled: shows the prop's option as it changes, and empties, in one render", async () => {
        const commits: string[] = [];
        const { Controlled, set } = controlled("m");
        withRegistry(
            <Profiler
                id="select"
                onRender={() =>
                    commits.push(byTestId<HTMLInputElement>(ids.input).value)
                }
            >
                <Controlled items={ITEMS} />
            </Profiler>,
        );
        // Let Zag's mount-time `trackRenderedElements` settle before counting update commits.
        await frames();
        await settle();
        const input = byTestId<HTMLInputElement>(ids.input);
        const hidden = byTestId<HTMLSelectElement>(ids.hiddenSelect);
        for (const next of ["s", "m", null, "s", null, "m"]) {
            commits.length = 0;
            await set(next);
            await settle();
            const label =
                ITEMS.find((option) => option.value === next)?.label ?? "";
            expect(commits).toEqual([label]);
            expect(input.value).toBe(label);
            expect(hidden.value).toBe(next ?? "");
        }
        await interact(() => userEvent.click(input));
        await frames();
        await interact(() => userEvent.click(item("s")));
        expect(input.value).toBe("Small");
    });

    it("follows its options' labels, and keeps a chosen option's after it leaves them", async () => {
        const { Controlled, set } = controlled("m");
        const items = outside(ITEMS);
        withRegistry(
            <items.Holder>
                {(current) => <Controlled items={current} />}
            </items.Holder>,
        );
        await settle();
        const input = byTestId<HTMLInputElement>(ids.input);
        for (const label of ["Mid", "Medium", "Mid"]) {
            await items.set(
                ITEMS.map((option) =>
                    option.value === "m" ? { ...option, label } : option,
                ),
            );
            await settle();
            expect(input.value).toBe(label);
        }
        await items.set(ITEMS.filter((option) => option.value !== "m"));
        await settle();
        expect(input.value).toBe("Mid");
        await items.set([...ITEMS, { value: "xl", label: "Extra large" }]);
        await settle();
        expect(input.value).toBe("Medium");
        await set("xl");
        await settle();
        expect(input.value).toBe("Extra large");
        await interact(() => userEvent.click(input));
        await frames();
        await interact(() => userEvent.click(item("s")));
        expect(input.value).toBe("Small");
    });

    it("controlled: asks to change, and moves only with the prop", async () => {
        const value = outside<string | null>("m");
        const onValueChange =
            vi.fn<(details: ChangeDetails<"value", string | null>) => void>();
        withRegistry(
            <value.Holder>
                {(current) => (
                    <Select
                        label="Size"
                        items={ITEMS}
                        value={current}
                        onValueChange={onValueChange}
                    />
                )}
            </value.Holder>,
        );
        await settle();
        const input = byTestId<HTMLInputElement>(ids.input);
        await interact(() => userEvent.click(input));
        await frames();
        await interact(() => userEvent.click(item("s")));
        expect(onValueChange).toHaveBeenCalledExactlyOnceWith({ value: "s" });
        expect(input.value).toBe("Medium");
        await value.set(null);
        await settle();
        expect(input.value).toBe("");
        expect(
            byTestId<HTMLSelectElement>(ids.hiddenSelect).selectedIndex,
        ).toBe(-1);
    });

    it("submits, and resets to its default with the form", async () => {
        const onValueChange =
            vi.fn<(details: ChangeDetails<"value", string | null>) => void>();
        withRegistry(
            <form>
                <Select
                    label="Size"
                    name="size"
                    items={ITEMS}
                    defaultValue="m"
                    onValueChange={onValueChange}
                />
            </form>,
        );
        await settle();
        const input = byTestId<HTMLInputElement>(ids.input);
        const form = input.closest("form")!;
        expect([...new FormData(form)]).toEqual([["size", "m"]]);
        input.focus();
        await interact(() => userEvent.keyboard("{ArrowLeft}"));
        expect([...new FormData(form)]).toEqual([["size", "s"]]);
        form.reset();
        await settle();
        await settle();
        expect(input.value).toBe("Medium");
        expect(onValueChange).toHaveBeenLastCalledWith({
            value: "m",
            reason: "reset",
        });
    });

    it("shows an error in place of the supporting text, and blocks submitting", async () => {
        withRegistry(
            <form>
                <Select
                    label="Size"
                    items={ITEMS}
                    supportingText="Fits most"
                    error="Pick a size"
                />
            </form>,
        );
        await settle();
        const input = byTestId<HTMLInputElement>(ids.input);
        expect(input.getAttribute("aria-invalid")).toBe("true");
        expect(byTestId(ids.supportingText).textContent).toBe("Pick a size");
        expect(input.getAttribute("aria-describedby")).toBe(
            byTestId(ids.supportingText).id,
        );
        expect(input.closest("form")!.checkValidity()).toBe(false);
    });
});
