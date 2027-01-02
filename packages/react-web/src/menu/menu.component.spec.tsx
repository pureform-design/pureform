import { compositeTestIds } from "@pureform/anatomy";
import { screen } from "@testing-library/react";
import { useState } from "react";
import type { ComponentProps, ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";

import { Menu } from ".";
import type { ChangeDetails } from "..";
import { PureformProvider } from "..";
import { overlaysRegistry } from "../__fixtures__/registry";
import { Button } from "../button";
import {
    Errored,
    interact,
    mount,
    quietly,
    settle,
    unmount,
    until,
} from "../testing/render";

const byTestId = <E extends HTMLElement = HTMLElement>(id: string): E =>
    screen.getByTestId(id) as E;

const ids = compositeTestIds.menu;

const ITEMS = [
    { value: "cut", label: "Cut", leadingIcon: "✂", trailingText: "⌘X" },
    { value: "copy", label: "Copy" },
    { value: "paste", label: "Paste", disabled: true },
];

const withRegistry = (view: ReactNode) =>
    mount(
        <PureformProvider registry={overlaysRegistry()}>
            {view}
        </PureformProvider>,
    );

const frames = async (count = 3) => {
    for (let i = 0; i < count; i++)
        await new Promise((resolve) => requestAnimationFrame(resolve));
    await settle();
};

const items = () =>
    document.querySelectorAll<HTMLElement>(`[data-testid="${ids.item}"]`);

describe("Menu, ready-made", () => {
    it("renders the trigger as a button and the menu in place, hidden while closed", async () => {
        withRegistry(<Menu trigger="Edit" items={ITEMS} />);
        await settle();
        const root = byTestId(ids.root);
        expect(root.className).toBe("");
        const trigger = byTestId<HTMLButtonElement>(ids.trigger);
        expect(trigger.tagName).toBe("BUTTON");
        expect(trigger.className).toBe("button");
        expect(trigger.getAttribute("data-scope")).toBe("menu");
        expect(trigger.getAttribute("aria-haspopup")).toBe("menu");
        expect(trigger.getAttribute("aria-expanded")).toBe("false");
        expect(trigger.textContent).toBe("Edit");
        expect(byTestId(ids.positioner).hidden).toBe(true);
        const content = byTestId(ids.content);
        expect(content.className).toBe("menu");
        expect(content.getAttribute("data-pf-part")).toBe("content");
        expect(content.getAttribute("role")).toBe("menu");
        expect(root.contains(content)).toBe(false);
        expect(content.closest("[data-pf-portal]")).not.toBeNull();
        expect(items()).toHaveLength(3);
        expect(items()[0]!.className).toBe("menu__item");
        expect(byTestId(ids.itemLeading).getAttribute("aria-hidden")).toBe(
            "true",
        );
        expect(byTestId(ids.itemTrailingText).textContent).toBe("⌘X");
        expect(items()[2]!.getAttribute("aria-disabled")).toBe("true");
    });

    it("opens with a click, highlights with the arrow keys, and reports the chosen item", async () => {
        const onSelect =
            vi.fn<NonNullable<ComponentProps<typeof Menu>["onSelect"]>>();
        const onOpenChange =
            vi.fn<(details: ChangeDetails<"open", boolean>) => void>();
        withRegistry(
            <Menu
                trigger="Edit"
                items={ITEMS}
                onSelect={onSelect}
                onOpenChange={onOpenChange}
            />,
        );
        await settle();
        await interact(() => userEvent.click(byTestId(ids.trigger)));
        await frames();
        expect(onOpenChange).toHaveBeenCalledExactlyOnceWith({ open: true });
        expect(byTestId(ids.positioner).hidden).toBe(false);
        expect(document.activeElement).toBe(byTestId(ids.content));
        await interact(() => userEvent.keyboard("{ArrowDown}"));
        await settle();
        expect(items()[0]!.hasAttribute("data-pf-hover")).toBe(true);
        await interact(() => userEvent.keyboard("{ArrowDown}"));
        await settle();
        expect(items()[1]!.hasAttribute("data-pf-hover")).toBe(true);
        await interact(() => userEvent.keyboard("{Enter}"));
        await frames();
        expect(onSelect).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({ value: "copy" }),
        );
        expect(byTestId(ids.positioner).hidden).toBe(true);
        expect(document.activeElement).toBe(byTestId(ids.trigger));
    });

    it("takes slot-keyed classes, test ids, and the menu's variants", async () => {
        withRegistry(
            <Menu
                trigger="Edit"
                items={ITEMS}
                selectedColor="secondary"
                testId="edit"
                className={{ content: "wide", item: "row" }}
            />,
        );
        await settle();
        const content = byTestId("edit-content");
        expect(content.className).toBe(
            "menu menu--selectedColor-secondary wide",
        );
        expect(byTestId("edit-trigger").tagName).toBe("BUTTON");
        expect(byTestId("edit-root")).toBeTruthy();
        expect(
            document.querySelector('[data-testid="edit-item"]')!.className,
        ).toBe("menu__item row");
    });
});

describe("Menu, context trigger", () => {
    it("renders an area before the menu and opens it at a right-click and the context menu key", async () => {
        withRegistry(<Menu contextTrigger="Right-click here" items={ITEMS} />);
        await settle();
        const area = byTestId(ids.contextTrigger);
        expect(area.textContent).toBe("Right-click here");
        expect(area.getAttribute("data-part")).toBe("context-trigger");
        expect(document.querySelector(`[data-testid="${ids.trigger}"]`)).toBe(
            null,
        );
        expect(byTestId(ids.positioner).hidden).toBe(true);
        const event = new MouseEvent("contextmenu", {
            bubbles: true,
            cancelable: true,
            clientX: 40,
            clientY: 50,
        });
        await interact(async () => area.dispatchEvent(event));
        await frames();
        expect(event.defaultPrevented).toBe(true);
        expect(byTestId(ids.positioner).hidden).toBe(false);
        await interact(() => userEvent.keyboard("{Escape}"));
        await frames();
        expect(byTestId(ids.positioner).hidden).toBe(true);
        const key = new KeyboardEvent("keydown", {
            bubbles: true,
            cancelable: true,
            key: "F10",
            shiftKey: true,
        });
        await interact(async () => area.dispatchEvent(key));
        await frames();
        expect(key.defaultPrevented).toBe(true);
        expect(byTestId(ids.positioner).hidden).toBe(false);
    });

    it("composes, beside a trigger", async () => {
        withRegistry(
            <Menu.Root>
                <Menu.Trigger>Edit</Menu.Trigger>
                <Menu.ContextTrigger>Area</Menu.ContextTrigger>
                <Menu.Positioner>
                    <Menu.Content>
                        <Menu.ItemEntry item={ITEMS[1]!} />
                    </Menu.Content>
                </Menu.Positioner>
            </Menu.Root>,
        );
        await settle();
        expect(byTestId(ids.trigger).textContent).toBe("Edit");
        expect(byTestId(ids.contextTrigger).textContent).toBe("Area");
    });
});

describe("Menu, groups and toggles", () => {
    it("renders mixed items, separators, and groups as tiles, omits aria-labelledby when unlabeled, and propagates group.disabled", async () => {
        withRegistry(
            <Menu
                trigger="View"
                items={[
                    { value: "zoom", label: "Zoom", supportingText: "Ctrl +" },
                    { kind: "separator" },
                    {
                        kind: "group",
                        id: "sort",
                        label: "Sort by",
                        items: [{ value: "name", label: "Name" }],
                    },
                    {
                        kind: "group",
                        id: "misc",
                        disabled: true,
                        items: [{ value: "help", label: "Help" }],
                    },
                ]}
                vibrant
            />,
        );
        await settle();
        expect(byTestId(ids.content).className).toBe(
            "menu menu--vibrant-true menu--grouped-true",
        );
        const groups = document.querySelectorAll<HTMLElement>(
            `[data-testid="${ids.itemGroup}"]`,
        );
        expect(groups).toHaveLength(3);
        expect(groups[0]!.getAttribute("role")).toBe("presentation");
        expect(groups[0]!.getAttribute("aria-labelledby")).toBeNull();
        expect(groups[1]!.getAttribute("role")).toBe("group");
        const label = byTestId(ids.itemGroupLabel);
        expect(label.textContent).toBe("Sort by");
        expect(groups[1]!.getAttribute("aria-labelledby")).toBe(label.id);
        expect(groups[1]!.textContent).toContain("Name");
        expect(groups[2]!.getAttribute("role")).toBe("group");
        expect(groups[2]!.getAttribute("aria-labelledby")).toBeNull();
        expect(items()[2]!.getAttribute("aria-disabled")).toBe("true");
        expect(
            document.querySelector('hr[data-pf-part="root"]'),
        ).not.toBeNull();
        expect(items()[0]!.textContent).toBe("ZoomCtrl +");
        const content = items()[0]!.querySelector<HTMLElement>(
            `[data-testid="${ids.itemContent}"]`,
        )!;
        expect(content.className).toBe("menu__itemContent");
        expect(byTestId(ids.itemSupportingText).parentElement).toBe(content);
        expect(byTestId(ids.itemSupportingText).textContent).toBe("Ctrl +");
    });

    it("takes grouped={false} over its groups", async () => {
        withRegistry(
            <Menu
                trigger="View"
                grouped={false}
                items={[
                    {
                        kind: "group",
                        id: "a",
                        items: [{ value: "x", label: "X" }],
                    },
                ]}
            />,
        );
        await settle();
        expect(byTestId(ids.content).className).toBe(
            "menu menu--grouped-false",
        );
    });

    it("supports render-function triggers without remounting", async () => {
        let bump!: () => void;
        function Harness() {
            const [count, setCount] = useState(0);
            bump = () => setCount((c) => c + 1);
            return (
                <Menu
                    trigger={(triggerProps) => (
                        <button
                            type="button"
                            data-custom-trigger=""
                            {...triggerProps}
                        >
                            More {count}
                        </button>
                    )}
                    items={[{ value: "cut", label: "Cut" }]}
                />
            );
        }
        withRegistry(<Harness />);
        await settle();
        const firstEl = document.querySelector<HTMLButtonElement>(
            "[data-custom-trigger]",
        )!;
        expect(firstEl).not.toBeNull();
        bump();
        await settle();
        const secondEl = document.querySelector<HTMLButtonElement>(
            "[data-custom-trigger]",
        )!;
        expect(secondEl).toBe(firstEl);
        expect(secondEl.textContent).toBe("More 1");
        secondEl.click();
        await settle();
        expect(byTestId(ids.positioner).hidden).toBe(false);
    });

    it("supports slotProps.trigger.as without trigger prop", async () => {
        withRegistry(
            <Menu
                slotProps={{
                    trigger: {
                        as: (p: Record<string, unknown>) => (
                            <button type="button" data-slot-trigger="" {...p}>
                                Actions
                            </button>
                        ),
                    },
                }}
                items={[{ value: "cut", label: "Cut" }]}
            />,
        );
        await settle();
        const slotEl = document.querySelector<HTMLButtonElement>(
            "[data-slot-trigger]",
        )!;
        expect(slotEl).not.toBeNull();
        slotEl.click();
        await settle();
        expect(byTestId(ids.positioner).hidden).toBe(false);
    });

    it("toggles a checkbox item, reporting the change", async () => {
        const onCheckedChange = vi.fn<(checked: boolean) => void>();
        withRegistry(
            <Menu
                trigger="View"
                items={[
                    {
                        value: "grid",
                        label: "Grid",
                        type: "checkbox",
                        checked: false,
                        onCheckedChange,
                    },
                    {
                        value: "list",
                        label: "List",
                        type: "checkbox",
                        checked: true,
                    },
                ]}
            />,
        );
        await settle();
        expect(items()[0]!.getAttribute("role")).toBe("menuitemcheckbox");
        expect(items()[0]!.getAttribute("aria-checked")).toBe("false");
        expect(items()[1]!.getAttribute("aria-checked")).toBe("true");
        await interact(() => userEvent.click(byTestId(ids.trigger)));
        await frames();
        await interact(() => userEvent.click(items()[0]!));
        await frames();
        expect(onCheckedChange).toHaveBeenCalledExactlyOnceWith(true);
    });
});

describe("Menu, compound", () => {
    it("composes its parts, with any component as the trigger", async () => {
        const onSelect =
            vi.fn<NonNullable<ComponentProps<typeof Menu.Root>["onSelect"]>>();
        withRegistry(
            <Menu.Root onSelect={onSelect}>
                <Menu.Trigger as={Button} label="More" variant="text" />
                <Menu.Positioner>
                    <Menu.Content>
                        <Menu.Item value="share">
                            <Menu.ItemLabel>Share</Menu.ItemLabel>
                            <Menu.ItemTrailing mirror>→</Menu.ItemTrailing>
                        </Menu.Item>
                    </Menu.Content>
                </Menu.Positioner>
            </Menu.Root>,
        );
        await settle();
        const trigger = byTestId(ids.trigger);
        expect(trigger.className).toBe("button button--variant-text");
        expect(byTestId(ids.itemTrailing).hasAttribute("data-pf-mirror")).toBe(
            true,
        );
        await interact(() => userEvent.click(trigger));
        await frames();
        await interact(() => userEvent.click(byTestId(ids.item)));
        await settle();
        expect(onSelect).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({ value: "share" }),
        );
    });

    it("marks its groups' first and last itself, from where they are", async () => {
        withRegistry(
            <Menu.Root defaultOpen>
                <Menu.Trigger>More</Menu.Trigger>
                <Menu.Positioner>
                    <Menu.Content>
                        <Menu.Item value="loose">
                            <Menu.ItemLabel>Loose</Menu.ItemLabel>
                        </Menu.Item>
                        {["a", "b", "c"].map((id) => (
                            <Menu.ItemGroup key={id} id={id}>
                                <Menu.Item value={id}>
                                    <Menu.ItemLabel>{id}</Menu.ItemLabel>
                                </Menu.Item>
                            </Menu.ItemGroup>
                        ))}
                    </Menu.Content>
                </Menu.Positioner>
            </Menu.Root>,
        );
        await frames();
        const groups = [
            ...document.querySelectorAll<HTMLElement>('[role="group"]'),
        ];
        expect(
            groups.map((group) => [
                group.hasAttribute("data-first"),
                group.hasAttribute("data-last"),
            ]),
        ).toEqual([
            [true, false],
            [false, false],
            [false, true],
        ]);
    });

    it("takes a group's own first and last over where it is", async () => {
        withRegistry(
            <Menu.Root defaultOpen>
                <Menu.Trigger>More</Menu.Trigger>
                <Menu.Positioner>
                    <Menu.Content>
                        {["a", "b", "c"].map((id) => (
                            <Menu.ItemGroup
                                key={id}
                                id={id}
                                {...(id === "a" ? { first: false } : {})}
                                {...(id === "b"
                                    ? { first: true, last: true }
                                    : {})}
                            >
                                <Menu.Item value={id}>
                                    <Menu.ItemLabel>{id}</Menu.ItemLabel>
                                </Menu.Item>
                            </Menu.ItemGroup>
                        ))}
                    </Menu.Content>
                </Menu.Positioner>
            </Menu.Root>,
        );
        await frames();
        const groups = [
            ...document.querySelectorAll<HTMLElement>('[role="group"]'),
        ];
        expect(
            groups.map((group) => [
                group.hasAttribute("data-first"),
                group.hasAttribute("data-last"),
            ]),
        ).toEqual([
            [false, false],
            [true, true],
            [false, true],
        ]);
    });

    it("throws for a part outside Root", () => {
        quietly(() =>
            mount(
                <Errored>
                    <Menu.Content />
                </Errored>,
            ),
        );
        expect(byTestId("error").textContent).toMatch(
            /<Menu.Content> must be inside <Menu.Root>/,
        );
    });
});

// The room depends on the menus' widths, so they're set here and not left to the machine's font:
// a 60px menu and a 69px submenu, in a 190px panel.
const FIXED_WIDTHS = `
    [data-testid="pf-menu-content"][data-has-nested] { box-sizing: border-box; width: 60px; }
    [data-testid="pf-menu-content"][data-nested] { box-sizing: border-box; width: 69px; }
`;

describe("Menu, submenus", () => {
    const NESTED = [
        { value: "cut", label: "Cut" },
        {
            value: "share",
            label: "Share",
            items: [
                { value: "mail", label: "Mail" },
                { value: "link", label: "Copy link" },
            ],
        },
    ];

    const contents = () => [
        ...document.querySelectorAll<HTMLElement>(
            `[data-testid="${ids.content}"]`,
        ),
    ];

    it("draws an item with items as the submenu's trigger, an arrow at its end", async () => {
        withRegistry(<Menu trigger="Edit" submenu="cascade" items={NESTED} />);
        await settle();
        expect(contents()).toHaveLength(2);
        const share = items()[1]!;
        expect(share.textContent).toContain("Share");
        expect(share.className).toBe("menu__item");
        expect(share.getAttribute("aria-haspopup")).toBe("menu");
        expect(share.getAttribute("aria-controls")).toBe(contents()[1]!.id);
        const arrow = share.querySelector<HTMLElement>(
            `[data-testid="${ids.itemTrailing}"]`,
        )!;
        expect(arrow.hasAttribute("data-pf-mirror")).toBe(true);
        expect(arrow.querySelector("svg")).not.toBeNull();
        expect(contents()).toHaveLength(2);
        expect(contents()[0]!.contains(contents()[1]!)).toBe(false);
    });

    it("keeps cascading submenus inside the local tree but outside the scrolling parent when portalled={false}", async () => {
        withRegistry(
            <div data-testid="menu-local-host">
                <Menu
                    trigger="Edit"
                    submenu="cascade"
                    portalled={false}
                    items={NESTED}
                />
            </div>,
        );
        await settle();
        expect(contents()).toHaveLength(2);
        const host = byTestId("menu-local-host");
        expect(host.contains(contents()[1]!)).toBe(true);
        expect(contents()[0]!.contains(contents()[1]!)).toBe(false);
    });

    it("opens the submenu with the arrow toward the end, reports its items' choice, and closes back", async () => {
        const onSelect =
            vi.fn<NonNullable<ComponentProps<typeof Menu>["onSelect"]>>();
        withRegistry(
            <Menu
                trigger="Edit"
                submenu="cascade"
                items={NESTED}
                onSelect={onSelect}
            />,
        );
        await settle();
        await interact(() => userEvent.click(byTestId(ids.trigger)));
        await frames();
        await interact(() => userEvent.keyboard("{ArrowDown}{ArrowDown}"));
        await settle();
        const share = items()[1]!;
        expect(share.hasAttribute("data-pf-hover")).toBe(true);
        await interact(() => userEvent.keyboard("{ArrowRight}"));
        await frames();
        expect(share.getAttribute("aria-expanded")).toBe("true");
        expect(document.activeElement).toBe(contents()[1]);
        expect(share.hasAttribute("data-pf-hover")).toBe(true);
        expect(items()[2]!.hasAttribute("data-pf-hover")).toBe(true);
        await interact(() => userEvent.keyboard("{ArrowLeft}"));
        await frames(6);
        expect(share.getAttribute("aria-expanded")).toBe("false");
        expect(document.activeElement).toBe(contents()[0]);
        await interact(() => userEvent.keyboard("{ArrowRight}"));
        await frames();
        await interact(() => userEvent.keyboard("{Enter}"));
        await frames();
        expect(onSelect).toHaveBeenCalledWith(
            expect.objectContaining({ value: "mail" }),
        );
    });

    it("takes a function of each row in an item's keys, at every level", async () => {
        withRegistry(
            <Menu
                trigger="Edit"
                submenu="cascade"
                items={NESTED}
                className={{
                    item: ({ item, depth }) => `row-${depth}-${item.value}`,
                    content: "surface",
                }}
                style={{
                    itemLabel: ({ index }) => ({ opacity: index ? 0.5 : 1 }),
                }}
                slotProps={{ item: ({ index }) => ({ title: `row ${index}` }) }}
                unstyled={{ item: ({ item }) => item.value === "cut" }}
            />,
        );
        await settle();
        const rows = [...items()];
        expect(rows[0]!.className).toBe("row-0-cut");
        expect(rows[1]!.classList.contains("row-0-share")).toBe(true);
        expect(rows[1]!.classList.contains("menu__item")).toBe(true);
        expect(rows[2]!.classList.contains("row-1-mail")).toBe(true);
        expect(rows[3]!.title).toBe("row 1");
        const labels = document.querySelectorAll<HTMLElement>(
            `[data-testid="${ids.itemLabel}"]`,
        );
        expect(labels[1]!.style.opacity).toBe("0.5");
        expect(contents()[1]!.classList.contains("surface")).toBe(true);
    });

    it("gives a submenu the menu's test ids and unstyled", async () => {
        withRegistry(
            <Menu
                trigger="Edit"
                submenu="cascade"
                items={NESTED}
                testId="edit"
                unstyled
            />,
        );
        await settle();
        const submenus = document.querySelectorAll<HTMLElement>(
            '[data-testid="edit-content"]',
        );
        expect(submenus).toHaveLength(2);
        expect(submenus[1]!.className).toBe("");
    });

    const labels = () =>
        [...items()].map(
            (item) =>
                item.querySelector(`[data-testid="${ids.itemLabel}"]`)
                    ?.textContent,
        );

    it("drills into a submenu in the menu's place, under a row that goes back", async () => {
        const onSelect =
            vi.fn<NonNullable<ComponentProps<typeof Menu>["onSelect"]>>();
        const onOpenChange =
            vi.fn<(details: ChangeDetails<"open", boolean>) => void>();
        withRegistry(
            <Menu
                trigger="Edit"
                submenu="drill"
                items={NESTED}
                onSelect={onSelect}
                onOpenChange={onOpenChange}
            />,
        );
        await settle();
        // One surface: the submenu's item is a row of the menu, its arrow at its end.
        expect(contents()).toHaveLength(1);
        const share = items()[1]!;
        expect(share.getAttribute("aria-haspopup")).toBe("menu");
        expect(
            share.querySelector(`[data-testid="${ids.itemTrailing}"] svg`),
        ).not.toBeNull();
        await interact(() => userEvent.click(byTestId(ids.trigger)));
        await frames();
        await interact(() => userEvent.click(share));
        await frames();
        expect(labels()).toEqual(["Share", "Mail", "Copy link"]);
        expect(onSelect).not.toHaveBeenCalled();
        expect(byTestId(ids.trigger).getAttribute("aria-expanded")).toBe(
            "true",
        );
        // The back row is highlighted, so the keys go on from it.
        expect(items()[0]!.hasAttribute("data-pf-hover")).toBe(true);
        await interact(() => userEvent.keyboard("{Enter}"));
        await frames();
        expect(labels()).toEqual(["Cut", "Share"]);
        await interact(() => userEvent.click(items()[1]!));
        await frames();
        await interact(() => userEvent.click(items()[1]!));
        await frames();
        expect(onSelect).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({ value: "mail" }),
        );
        // Choosing closes the menu; it opens again at the top.
        await frames(6);
        expect(byTestId(ids.trigger).getAttribute("aria-expanded")).toBe(
            "false",
        );
        expect(labels()).toEqual(["Cut", "Share"]);
    });

    it("animates a drill step: the content's size, and the pressed label into the header and back", async () => {
        withRegistry(<Menu trigger="Edit" submenu="drill" items={NESTED} />);
        await settle();
        await interact(() => userEvent.click(byTestId(ids.trigger)));
        await frames();
        const content = () => contents()[0]!;
        // A user event can take seconds on a loaded machine, longer than a drill step's motion, so
        // each animation holds where it starts until the test is done looking.
        // oxlint-disable-next-line typescript/unbound-method -- called back with the element's `this`
        const animate = Element.prototype.animate;
        const holding = vi
            .spyOn(Element.prototype, "animate")
            .mockImplementation(function (this: Element, ...args) {
                const animation = animate.apply(this, args);
                animation.pause();
                return animation;
            });
        try {
            const moving = () =>
                content()
                    .getAnimations({ subtree: true })
                    .map(
                        (animation) =>
                            (
                                (animation.effect as KeyframeEffect)
                                    .target as HTMLElement
                            ).dataset["pfPart"],
                    );
            await interact(() => userEvent.click(items()[1]!));
            expect(moving()).toContain("content");
            // The header's label, which the pressed item's moves into.
            const header = items()[0]!.querySelector(
                `[data-testid="${ids.itemLabel}"]`,
            )!;
            expect(header.getAnimations()).toHaveLength(1);
            await frames(30);
            await interact(() => userEvent.click(items()[0]!));
            const share = items()[1]!.querySelector(
                `[data-testid="${ids.itemLabel}"]`,
            )!;
            expect(share.getAnimations()).toHaveLength(1);
        } finally {
            holding.mockRestore();
        }
    });

    it("keeps parent item text from wrapping or shifting when drilling back from a narrower submenu", async () => {
        const itemsWithNarrowSubmenu = [
            { value: "export", label: "Export document to Markdown format" },
            {
                value: "share",
                label: "Share",
                items: [
                    { value: "mail", label: "Mail" },
                    { value: "sms", label: "SMS" },
                ],
            },
            { value: "delete", label: "Delete selected items" },
        ];
        withRegistry(
            <Menu
                trigger="Actions"
                submenu="drill"
                items={itemsWithNarrowSubmenu}
            />,
        );
        await settle();
        await interact(() => userEvent.click(byTestId(ids.trigger)));
        await frames();

        const parentWidth = contents()[0]!.getBoundingClientRect().width;
        const expectedExportLabel = items()[0]!
            .querySelector(`[data-testid="${ids.itemLabel}"]`)!
            .getBoundingClientRect();
        const expectedDeleteLabel = items()[2]!
            .querySelector(`[data-testid="${ids.itemLabel}"]`)!
            .getBoundingClientRect();

        // Drill into the narrower submenu and let it settle.
        await interact(() => userEvent.click(items()[1]!));
        await frames(30);
        const submenuWidth = contents()[0]!.getBoundingClientRect().width;
        expect(submenuWidth).toBeLessThan(parentWidth - 30);

        // Hold the return animations at frame 0 so the test inspects the initial squeezed frame.
        // oxlint-disable-next-line typescript/unbound-method -- called back with the element's `this`
        const animate = Element.prototype.animate;
        const holding = vi
            .spyOn(Element.prototype, "animate")
            .mockImplementation(function (this: Element, ...args) {
                const animation = animate.apply(this, args);
                animation.pause();
                animation.currentTime = 0;
                return animation;
            });
        try {
            await interact(() => userEvent.click(items()[0]!));
            const animations = contents()[0]!.getAnimations({ subtree: true });
            expect(animations.length).toBeGreaterThan(0);

            const backExportLabel = items()[0]!
                .querySelector(`[data-testid="${ids.itemLabel}"]`)!
                .getBoundingClientRect();
            const backDeleteLabel = items()[2]!
                .querySelector(`[data-testid="${ids.itemLabel}"]`)!
                .getBoundingClientRect();

            expect(backExportLabel.height).toBeCloseTo(
                expectedExportLabel.height,
                0,
            );
            expect(backExportLabel.width).toBeCloseTo(
                expectedExportLabel.width,
                0,
            );
            expect(backExportLabel.left).toBeCloseTo(
                expectedExportLabel.left,
                0,
            );
            expect(backExportLabel.top).toBeCloseTo(expectedExportLabel.top, 0);
            expect(backDeleteLabel.top).toBeCloseTo(expectedDeleteLabel.top, 0);
            expect(backDeleteLabel.left).toBeCloseTo(
                expectedDeleteLabel.left,
                0,
            );
        } finally {
            holding.mockRestore();
        }
    });

    it("restores highlight when switching submenu mode back to drill with a retained drill level", async () => {
        let setMode: (mode: "drill" | "cascade") => void = () => {};
        function Harness() {
            const [mode, set] = useState<"drill" | "cascade">("drill");
            setMode = set;
            return <Menu trigger="Edit" submenu={mode} items={NESTED} />;
        }
        withRegistry(<Harness />);
        await settle();
        await interact(() => userEvent.click(byTestId(ids.trigger)));
        await frames();
        await interact(() => userEvent.click(items()[1]!));
        await frames();
        expect(labels()).toEqual(["Share", "Mail", "Copy link"]);
        expect(items()[0]!.hasAttribute("data-pf-hover")).toBe(true);

        // Switch to cascade, highlight a root item (`Cut`), then switch back to drill.
        setMode("cascade");
        await frames();
        expect(items()[0]!.dataset["value"]).toBe("cut");
        await interact(() => userEvent.hover(items()[0]!));
        await frames();
        expect(items()[0]!.hasAttribute("data-pf-hover")).toBe(true);

        setMode("drill");
        await frames();
        expect(labels()).toEqual(["Share", "Mail", "Copy link"]);
        expect(items()[0]!.hasAttribute("data-pf-hover")).toBe(true);
    });

    // The submenu as it opens: its content shown, or drilled into (the rows read the submenu's).
    const openShare = async (view: ReactNode) => {
        await interact(() => userEvent.keyboard("{Escape}{Escape}"));
        await frames();
        unmount();
        withRegistry(view);
        await interact(() => userEvent.click(byTestId(ids.trigger)));
        await frames(4);
        await interact(() => userEvent.keyboard("{ArrowDown}{ArrowDown}"));
        await settle();
        await interact(() => userEvent.keyboard("{ArrowRight}"));
        await frames(4);
    };
    const cascaded = () =>
        contents().length === 2 &&
        !contents()[1]!.hidden &&
        contents()[1]!.style.visibility !== "hidden";

    it("cascades by default when a submenu fits beside the open menu, and drills as it opens when its container is narrow", async () => {
        try {
            await page.viewport(1000, 800);
            await openShare(<Menu trigger="Edit" items={NESTED} />);

            expect(cascaded()).toBe(true);
            // A wide window, but the menu sits in a narrow panel that clips it: the press drills.
            await openShare(
                <div
                    style={{
                        width: "70px",
                        height: "300px",
                        overflow: "hidden",
                    }}
                >
                    <Menu trigger="Edit" items={NESTED} />
                </div>,
            );

            expect(labels()).toEqual(["Share", "Mail", "Copy link"]);
            expect(contents()).toHaveLength(1);
            // The keys go on in the menu.
            expect(document.activeElement).toBe(contents()[0]);
            // Back out, the item still drills: the submenu doesn't fit there.
            await interact(() => userEvent.click(items()[0]!));
            await frames();
            expect(labels()).toEqual(["Cut", "Share"]);
            expect(contents()).toHaveLength(1);
            // The pointer resting on it doesn't drill, nor show a submenu that doesn't fit; a
            // click then does.
            await interact(() => userEvent.keyboard("{Escape}"));
            unmount();
            withRegistry(
                <div
                    style={{
                        width: "70px",
                        height: "300px",
                        overflow: "hidden",
                    }}
                >
                    <Menu trigger="Edit" items={NESTED} />
                </div>,
            );
            await interact(() => userEvent.click(byTestId(ids.trigger)));
            await frames(4);
            await interact(() => userEvent.hover(items()[1]!));
            await frames(10);
            expect(labels().slice(0, 2)).toEqual(["Cut", "Share"]);
            expect(cascaded()).toBe(false);
            await interact(() => userEvent.hover(items()[0]!));
            await interact(() => userEvent.click(items()[1]!));
            await frames(4);
            expect(labels()).toEqual(["Share", "Mail", "Copy link"]);
        } finally {
            await page.viewport(414, 896);
        }
    });

    it("drills the open submenu when the room goes, keeping it and the keys, and cascades back with room to spare", async () => {
        await openShare(
            <div
                id="panel"
                style={{ width: "600px", height: "300px", overflow: "hidden" }}
            >
                <Menu trigger="Edit" items={NESTED} />
            </div>,
        );
        const panel = document.getElementById("panel")!;
        expect(cascaded()).toBe(true);
        // The panel narrows under the open submenu.
        panel.style.width = "70px";
        await until(() => expect(contents()).toHaveLength(1));
        expect(labels()).toEqual(["Share", "Mail", "Copy link"]);
        expect(document.activeElement).toBe(contents()[0]);
        // Room returns: back beside the menu, with the submenu still open.
        panel.style.width = "600px";
        await until(() => expect(contents()).toHaveLength(2));
        expect(cascaded()).toBe(true);
        expect(contents()[1]!.textContent).toContain("Mail");
    });

    it("drills the open submenu when a scrolling panel carries the menu away from the edges", async () => {
        await interact(() => userEvent.keyboard("{Escape}{Escape}"));
        unmount();
        // Only 190px wide: a 60px menu leaves room for the 69px submenu beside it only while it
        // sits near an edge, and not once it is in the middle.
        withRegistry(
            <div
                id="panel"
                style={{ width: "190px", height: "300px", overflow: "auto" }}
            >
                <div style={{ width: "1000px", paddingLeft: "400px" }}>
                    <style>{FIXED_WIDTHS}</style>
                    <Menu trigger="Edit" items={NESTED} />
                </div>
            </div>,
        );
        const panel = document.getElementById("panel")!;
        panel.scrollLeft = 400;
        await frames(4);
        await interact(() => userEvent.click(byTestId(ids.trigger)));
        await frames(4);
        await interact(() => userEvent.keyboard("{ArrowDown}{ArrowDown}"));
        await settle();
        await interact(() => userEvent.keyboard("{ArrowRight}"));
        await frames(4);
        expect(cascaded()).toBe(true);
        // The room below depends on these sizes, not on the font.
        expect(contents()[0]!.getBoundingClientRect().width).toBe(60);
        expect(contents()[1]!.getBoundingClientRect().width).toBe(69);
        panel.scrollLeft = 335;
        await until(() => expect(contents()).toHaveLength(1));
        expect(labels()).toEqual(["Share", "Mail", "Copy link"]);
        expect(document.activeElement).toBe(contents()[0]);
        // Scrolled back to an edge, the room returns: beside the menu again, still open.
        panel.scrollLeft = 400;
        await until(() => expect(contents()).toHaveLength(2));
        expect(cascaded()).toBe(true);
        // The keys go on in the submenu that opened beside the menu.
        await frames(4);
        expect(document.activeElement).toBe(contents()[1]);
    });

    it("measures the submenu's own width and height as it opens", async () => {
        const wide = [
            NESTED[0]!,
            {
                value: "share",
                label: "Share",
                items: [
                    {
                        value: "mail",
                        label: "Mail it to everyone on the list, with a long note attached at the end",
                    },
                ],
            },
        ];
        const tall = [
            NESTED[0]!,
            {
                value: "share",
                label: "Share",
                items: Array.from({ length: 24 }, (_, i) => ({
                    value: `to-${i}`,
                    label: `To ${i}`,
                })),
            },
        ];
        try {
            await page.viewport(1000, 800);
            const panel = (items_: typeof NESTED, style: object) => (
                <div style={{ overflow: "hidden", ...style }}>
                    <Menu trigger="Edit" items={items_} />
                </div>
            );
            // A 400 px panel has room for a submenu as wide as the menu, not for a wider one.
            await openShare(panel(NESTED, { width: "400px" }));
            expect(cascaded()).toBe(true);
            await openShare(panel(wide, { width: "400px" }));
            expect(labels()[0]).toBe("Share");
            expect(contents()).toHaveLength(1);
            // A short panel has no room for a tall submenu, down or up.
            await openShare(panel(tall, { height: "160px" }));
            expect(labels()[0]).toBe("Share");
            expect(labels()).toHaveLength(25);
        } finally {
            await page.viewport(414, 896);
        }
    });

    it("keeps within the nearest container, or the one `container` names", async () => {
        try {
            await page.viewport(1000, 800);
            const nested = (container?: string) => (
                <div
                    style={{
                        containerType: "inline-size",
                        containerName: "page",
                        width: "900px",
                    }}
                >
                    <div
                        style={{ containerType: "inline-size", width: "90px" }}
                    >
                        <Menu
                            trigger="Edit"
                            items={NESTED}
                            {...(container ? { container } : {})}
                        />
                    </div>
                </div>
            );
            await openShare(nested());
            expect(labels()).toEqual(["Share", "Mail", "Copy link"]);
            await openShare(nested("page"));
            expect(cascaded()).toBe(true);
        } finally {
            await page.viewport(414, 896);
        }
    });
});
