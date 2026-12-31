import { useState } from "react";
import type { ReactNode } from "react";
import { PanResponder, ScrollView, View } from "react-native";
import type { PanResponderCallbacks } from "react-native";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";

import type { ChangeDetails } from ".";
import { PureformContainer, PureformProvider, placeOverlay } from ".";
import { BottomSheet } from "./bottom-sheet";
import { Button } from "./button";
import { Dialog } from "./dialog";
import { animated } from "./engine";
import type { MotionEngine } from "./engine";
import { reanimated } from "./engines/reanimated";
import { FullscreenDialog } from "./fullscreen-dialog";
import { IconButton } from "./icon-button";
import { Menu } from "./menu";
import { Popover } from "./popover";
import { RichTooltip } from "./rich-tooltip";
import { SideSheet } from "./side-sheet";
import { Slider } from "./slider";
import { useSnackbar } from "./snackbar";
import type { Snackbars } from "./snackbar";
import { presetRegistry } from "./testing/registry";
import type { TestRegistry } from "./testing/registry";
import {
    byTestId,
    interact,
    drag,
    laidOut,
    mount,
    outside,
    pointerAway,
    settle,
} from "./testing/render";
import { createToaster, Toaster } from "./toast";
import { LONG_PRESS_TOOLTIP_MS, Tooltip } from "./tooltip";

let registry: TestRegistry;

beforeAll(async () => {
    const names = [
        "menu",
        "button",
        "iconButton",
        "snackbar",
        "toast",
        "tooltip",
        "richTooltip",
        "popover",
        "dialog",
        "fullscreenDialog",
        "bottomSheet",
        "sideSheet",
        "slider",
        "dragHandle",
        "scrim",
        "ripple",
    ];
    registry = await presetRegistry(names);
});

const render = (node: ReactNode, engine: MotionEngine = animated) =>
    mount(
        <PureformProvider registry={registry} engine={engine} motion="reduce">
            <View style={{ width: 600, height: 400 }}>{node}</View>
        </PureformProvider>,
    );

const ITEMS = [
    { value: "cut", label: "Cut" },
    { value: "copy", label: "Copy" },
    { value: "paste", label: "Paste", disabled: true },
];

const box = (element: Element) => element.getBoundingClientRect();

// Settles until `check` holds, or `ms` have passed.
const until = async (check: () => boolean, ms = 1000) => {
    for (let waited = 0; waited < ms && !check(); waited += 50) {
        await settle(50);
    }
};

const menu = () => document.querySelector<HTMLElement>('[role="menu"]');
const items = () => [
    ...document.querySelectorAll<HTMLElement>('[role="menuitem"]'),
];

describe("placeOverlay", () => {
    const bounds = { x: 0, y: 0, width: 400, height: 300 };
    const size = { width: 100, height: 80 };
    const place = (
        anchor: { x: number; y: number; width: number; height: number },
        placement: Parameters<typeof placeOverlay>[0]["placement"],
        rtl = false,
    ) =>
        placeOverlay({
            anchor,
            size,
            bounds,
            placement,
            gutter: 8,
            flip: true,
            rtl,
            padding: 8,
        });

    it("puts it on the placement's side, aligned to the trigger, start following the direction", () => {
        const anchor = { x: 100, y: 50, width: 40, height: 40 };
        expect(place(anchor, "bottom-start")).toMatchObject({
            left: 100,
            top: 98,
            side: "bottom",
            transformOrigin: "20px 0px",
        });
        expect(place(anchor, "bottom-start", true)).toMatchObject({
            left: 40,
        });
        expect(place(anchor, "bottom")).toMatchObject({ left: 70 });
        expect(place(anchor, "right")).toMatchObject({
            left: 148,
            top: 30,
            side: "right",
        });
    });

    it("flips to the side with room, and shifts to stay inside", () => {
        expect(
            place({ x: 100, y: 250, width: 40, height: 40 }, "bottom-start"),
        ).toMatchObject({
            top: 162,
            side: "top",
            transformOrigin: "20px 80px",
        });
        expect(
            place({ x: 380, y: 50, width: 20, height: 20 }, "bottom-start"),
        ).toMatchObject({ left: 292 });
    });
});

describe.each([animated, reanimated])("the menu with $name", (engine) => {
    it.each(["outside", "selection", "escape"] as const)(
        "starts every cascading level's exit on %s dismissal",
        async (dismissal) => {
            const exits = new Set<number>();
            let next = 0;
            // Observe the real driver's exit steps, including portals outside the parent view.
            const observed: MotionEngine = {
                ...engine,
                presence: () => {
                    const driver = engine.presence!();
                    const id = next++;
                    return {
                        ...driver,
                        run: (phase, motion, done) => {
                            if (phase === "exit") exits.add(id);
                            return driver.run(phase, motion, done);
                        },
                    };
                },
            };
            await mount(
                <PureformProvider
                    registry={registry}
                    engine={observed}
                    motion="full"
                >
                    <Menu
                        trigger="Edit"
                        submenu="cascade"
                        items={[
                            {
                                value: "share",
                                label: "Share",
                                items: [
                                    {
                                        value: "mail",
                                        label: "Mail",
                                        items: [
                                            { value: "work", label: "Work" },
                                        ],
                                    },
                                ],
                            },
                        ]}
                    />
                </PureformProvider>,
            );
            await interact(() => userEvent.click(byTestId("pf-button-root")));
            await until(() => items().length === 1);
            await settle(600);
            await interact(() => userEvent.click(items()[0]!));
            await until(() => items().length === 2);
            await settle(600);
            await interact(() => userEvent.click(items()[1]!));
            await until(() => items().length === 3);
            await settle(600);
            expect(document.querySelectorAll('[role="menu"]')).toHaveLength(3);
            exits.clear();
            const outside = document.elementFromPoint(
                window.innerWidth - 4,
                window.innerHeight - 4,
            ) as HTMLElement;
            expect(outside.closest('[role="menu"]')).toBeNull();
            if (dismissal === "outside") {
                await interact(() => userEvent.click(outside));
            } else if (dismissal === "selection") {
                await interact(() => userEvent.click(items()[2]!));
            } else {
                await interact(() => userEvent.keyboard("{Escape}"));
            }
            expect(exits.size).toBe(3);
            await until(() => menu() === null, 3000);
            expect(document.querySelectorAll('[role="menu"]')).toHaveLength(0);
        },
    );

    it("opens under its trigger over the page, and picking an item closes it", async () => {
        const picked: string[] = [];
        await render(
            <View style={{ padding: 40, overflow: "hidden", height: 80 }}>
                <Menu
                    trigger="Edit"
                    items={ITEMS}
                    onSelect={(details) => picked.push(details.value)}
                />
                <View
                    testID="cover"
                    style={{ height: 300, backgroundColor: "white" }}
                />
            </View>,
            engine,
        );
        const trigger = byTestId("pf-button-root");
        expect(menu()).toBeNull();
        await interact(() => userEvent.click(trigger));
        await settle(400);
        expect(menu()).not.toBeNull();
        // Below the trigger, at its start, past the view that clips it.
        expect(box(menu()!).top).toBeCloseTo(box(trigger).bottom + 8, 0);
        expect(box(menu()!).left).toBeCloseTo(box(trigger).left, 0);
        const item = items()[1]!;
        const center = box(item);
        expect(
            item.contains(
                document.elementFromPoint(
                    center.left + center.width / 2,
                    center.top + center.height / 2,
                ),
            ),
        ).toBe(true);
        await interact(() => userEvent.click(item));
        expect(picked).toEqual(["copy"]);
        await until(() => menu() === null);
        expect(menu()).toBeNull();
    });

    it("closes on a press outside and on Escape, and takes its open state from the app", async () => {
        const open = outside(false);
        const asked: boolean[] = [];
        await render(
            <open.Holder>
                {(value) => (
                    <Menu
                        open={value}
                        onOpenChange={(details) => asked.push(details.open)}
                        trigger={(trigger) => (
                            <IconButton
                                {...trigger}
                                aria-label="More"
                                icon="⋮"
                            />
                        )}
                        items={ITEMS}
                    />
                )}
            </open.Holder>,
            engine,
        );
        await interact(() => userEvent.click(byTestId("pf-icon-button-root")));
        expect(asked).toEqual([true]);
        expect(menu()).toBeNull();
        await open.set(true);
        await settle(400);
        expect(menu()).not.toBeNull();
        // What covers the page outside the menu takes the press.
        const page = document.elementFromPoint(300, 300) as HTMLElement;
        expect(menu()!.contains(page)).toBe(false);
        await interact(() => userEvent.click(page));
        expect(asked).toEqual([true, false]);
        await interact(() => userEvent.keyboard("{Escape}"));
        expect(asked).toEqual([true, false, false]);
        await open.set(false);
        await until(() => menu() === null);
        expect(menu()).toBeNull();
    });

    it("takes focus on the web and moves it with the arrow keys", async () => {
        await render(<Menu trigger="Edit" items={ITEMS} />, engine);
        await interact(() => userEvent.click(byTestId("pf-button-root")));
        await settle(400);
        expect(document.activeElement).toBe(items()[0]);
        await interact(() => userEvent.keyboard("{ArrowDown}"));
        expect(document.activeElement).toBe(items()[1]);
        // The disabled item is passed over.
        await interact(() => userEvent.keyboard("{ArrowDown}"));
        expect(document.activeElement).toBe(items()[0]);
        await interact(() => userEvent.keyboard("{Escape}"));
        await until(() => menu() === null);
        expect(menu()).toBeNull();
        expect(document.activeElement).toBe(byTestId("pf-button-root"));
    });

    it("cascades by default only when a submenu fits beside the menu within the nearest container too", async () => {
        const items = [
            { value: "cut", label: "Cut" },
            {
                value: "share",
                label: "Share",
                items: [{ value: "mail", label: "Mail" }],
            },
        ];
        const labels = () =>
            [...document.querySelectorAll('[role="menuitem"]')].map(
                (item) => item.textContent,
            );
        const openShare = async (container: ReactNode) => {
            document.body.innerHTML = "";
            await render(container, engine);
            await interact(() => userEvent.click(byTestId("pf-button-root")));
            await settle(400);
            await interact(() => userEvent.click(items_()[1]!));
        };
        const items_ = () => [
            ...document.querySelectorAll<HTMLElement>('[role="menuitem"]'),
        ];
        // The window is wide enough for a submenu beside the menu either way.
        await openShare(
            <PureformContainer style={{ width: 200 }}>
                <Menu trigger="Edit" items={items} />
            </PureformContainer>,
        );
        await until(() => labels().includes("‹Share"));
        expect(labels()).toEqual(["‹Share", "Mail"]);
        await openShare(
            <PureformContainer style={{ width: 400 }}>
                <Menu trigger="Edit" items={items} />
            </PureformContainer>,
        );
        await until(() => labels().includes("Mail"));
        expect(labels()).toEqual(["Cut", "Share›", "Mail"]);
        // With no container around it, only the window counts.
        await openShare(<Menu trigger="Edit" items={items} />);
        await until(() => labels().includes("Mail"));
        expect(labels()).toEqual(["Cut", "Share›", "Mail"]);
    });

    it("decides with the container's position as of the menu opening, though it moved without resizing", async () => {
        const items = [
            { value: "cut", label: "Cut" },
            {
                value: "share",
                label: "Share",
                items: [{ value: "mail", label: "Mail" }],
            },
        ];
        const labels = () =>
            [...document.querySelectorAll('[role="menuitem"]')].map(
                (item) => item.textContent,
            );
        let move: (to: number) => void = () => undefined;
        const Moving = () => {
            const [x, setX] = useState(-300);
            move = setX;
            return (
                <PureformContainer
                    style={{ width: 400, transform: [{ translateX: x }] }}
                >
                    <Menu trigger="Edit" items={items} />
                </PureformContainer>
            );
        };
        document.body.innerHTML = "";
        await render(<Moving />, engine);
        await settle(200);
        // It moves by a transform, which doesn't lay it out again: its cached frame is stale.
        await interact(() => move(0));
        await settle(200);
        await interact(() => userEvent.click(byTestId("pf-button-root")));
        await settle(400);
        await interact(() =>
            userEvent.click(
                document.querySelectorAll<HTMLElement>('[role="menuitem"]')[1]!,
            ),
        );
        // Measured when it opens, it's back in the window, so the submenu cascades.
        await until(() => labels().includes("Mail"));
        expect(labels()).toEqual(["Cut", "Share›", "Mail"]);
    });

    it("decides when the submenu opens, with the container as it is then, and never flips", async () => {
        const items = [
            { value: "cut", label: "Cut" },
            {
                value: "share",
                label: "Share",
                items: [{ value: "mail", label: "Mail" }],
            },
        ];
        const labels = () =>
            [...document.querySelectorAll('[role="menuitem"]')].map((item) =>
                item.textContent?.trim(),
            );
        let move: (to: number) => void = () => undefined;
        const Moving = () => {
            const [x, setX] = useState(0);
            move = setX;
            return (
                <PureformContainer
                    style={{ width: 400, transform: [{ translateX: x }] }}
                >
                    <Menu trigger="Edit" items={items} />
                </PureformContainer>
            );
        };
        document.body.innerHTML = "";
        await render(<Moving />, engine);
        await settle(200);
        await interact(() => userEvent.click(byTestId("pf-button-root")));
        await settle(400);
        // It moves by a transform after the menu is shown, then the submenu opens.
        await interact(() => move(-300));
        await settle(200);
        const seen: string[] = [];
        const watch = new MutationObserver(() => {
            const now = labels();
            if (now.includes("Mail") || now.includes("‹Share"))
                seen.push(now.join("|"));
        });
        watch.observe(document.body, { subtree: true, childList: true });
        await interact(() =>
            userEvent.click(
                document.querySelectorAll<HTMLElement>('[role="menuitem"]')[1]!,
            ),
        );
        await until(() => labels().includes("‹Share"));
        await settle(400);
        watch.disconnect();
        // Decided with the new position (drilled), and the first render shows the final mode.
        expect(labels()).toEqual(["‹Share", "Mail"]);
        expect(new Set(seen).size).toBe(1);
    });

    it("measures the submenu's own width and height as it opens, within the container `container` names", async () => {
        const share = (items: { value: string; label: string }[]) => [
            { value: "cut", label: "Cut" },
            { value: "share", label: "Share", items },
        ];
        const short = share([{ value: "mail", label: "Mail" }]);
        const wide = share([
            {
                value: "mail",
                label: "Mail it to everyone on the list, with a long note attached at the end of it",
            },
        ]);
        const tall = share(
            Array.from({ length: 24 }, (_, i) => ({
                value: `to-${i}`,
                label: `To ${i}`,
            })),
        );
        const labels = () =>
            [...document.querySelectorAll('[role="menuitem"]')].map((item) =>
                item.textContent?.trim(),
            );
        const openShare = async (node: ReactNode) => {
            document.body.innerHTML = "";
            await render(node, engine);
            await settle(200);
            await interact(() => userEvent.click(byTestId("pf-button-root")));
            await settle(400);
            await interact(() =>
                userEvent.click(
                    document.querySelectorAll<HTMLElement>(
                        '[role="menuitem"]',
                    )[1]!,
                ),
            );
            await until(() => labels().length > 2);
            await settle(200);
        };
        const drilled = () => labels()[0] === "‹Share";
        // A narrow submenu fits in 350 px beside the menu; one at the menu's widest (its long
        // label wraps there) doesn't.
        await openShare(
            <PureformContainer style={{ width: 350 }}>
                <Menu trigger="Edit" items={short} />
            </PureformContainer>,
        );
        expect(drilled()).toBe(false);
        await openShare(
            <PureformContainer style={{ width: 350 }}>
                <Menu trigger="Edit" items={wide} />
            </PureformContainer>,
        );
        expect(drilled()).toBe(true);
        // A short container has no room for a tall submenu, down or up.
        await openShare(
            <PureformContainer style={{ width: 600, height: 200 }}>
                <Menu trigger="Edit" items={tall} />
            </PureformContainer>,
        );
        expect(drilled()).toBe(true);
        // Within the nearest container, or the one named.
        const nested = (container?: string) => (
            <PureformContainer name="page" style={{ width: 600 }}>
                <PureformContainer style={{ width: 120 }}>
                    <Menu
                        trigger="Edit"
                        items={short}
                        {...(container ? { container } : {})}
                    />
                </PureformContainer>
            </PureformContainer>
        );
        await openShare(nested());
        expect(drilled()).toBe(true);
        await openShare(nested("page"));
        expect(drilled()).toBe(false);
    });

    it("opens a cascaded submenu with the arrow toward the end and backs out with the other, on the web", async () => {
        const label = () =>
            (document.activeElement as HTMLElement | null)?.textContent;
        const picked: string[] = [];
        await render(
            <Menu
                trigger="Edit"
                submenu="cascade"
                items={[
                    { value: "cut", label: "Cut" },
                    {
                        value: "share",
                        label: "Share",
                        items: [
                            { value: "mail", label: "Mail" },
                            { value: "link", label: "Copy link" },
                        ],
                    },
                ]}
                onSelect={(details) => picked.push(details.value)}
            />,
            engine,
        );
        await interact(() => userEvent.click(byTestId("pf-button-root")));
        await settle(400);
        await interact(() => userEvent.keyboard("{ArrowDown}"));
        expect(label()).toContain("Share");
        await interact(() => userEvent.keyboard("{ArrowRight}"));
        await until(() => label() === "Mail");
        expect(label()).toBe("Mail");
        expect(document.querySelectorAll('[role="menu"]')).toHaveLength(2);
        await interact(() => userEvent.keyboard("{ArrowDown}"));
        expect(label()).toBe("Copy link");
        await interact(() => userEvent.keyboard("{ArrowLeft}"));
        await until(
            () => document.querySelectorAll('[role="menu"]').length === 1,
        );
        expect(label()).toContain("Share");
        // In again, and Enter picks the leaf.
        await interact(() => userEvent.keyboard("{ArrowRight}"));
        await until(() => label() === "Mail");
        expect(label()).toBe("Mail");
        await interact(() => userEvent.keyboard("{Enter}"));
        await until(() => picked.length > 0);
        expect(picked).toEqual(["mail"]);
    });

    it("opens against its trigger with defaultOpen, before any interaction", async () => {
        await render(
            <View style={{ paddingTop: 120, paddingLeft: 200 }}>
                <Menu defaultOpen trigger="Edit" items={ITEMS} />
            </View>,
            engine,
        );
        await until(() => {
            const surface = menu();
            return (
                surface !== null &&
                Math.abs(
                    box(surface).top - box(byTestId("pf-button-root")).bottom,
                ) < 16
            );
        });
        const trigger = box(byTestId("pf-button-root"));
        const surface = box(menu()!);
        // Below the trigger, at its start, as a menu opened by a press.
        expect(surface.top).toBeGreaterThanOrEqual(trigger.bottom);
        expect(surface.top - trigger.bottom).toBeLessThan(16);
        expect(Math.abs(surface.left - trigger.left)).toBeLessThan(1);
    });
});

describe.each([animated, reanimated])(
    "the menu's context trigger with $name",
    (engine) => {
        it("opens where it's right-clicked, or from the context menu key, without a trigger", async () => {
            await render(
                <Menu
                    contextTrigger={
                        <View style={{ width: 300, height: 200 }} />
                    }
                    items={ITEMS}
                />,
                engine,
            );
            const area = byTestId("pf-menu-context-trigger");
            expect(menu()).toBeNull();
            expect(
                document.querySelector('[data-testid="pf-button-root"]'),
            ).toBe(null);
            await interact(() => {
                area.dispatchEvent(
                    new MouseEvent("contextmenu", {
                        bubbles: true,
                        cancelable: true,
                        clientX: 120,
                        clientY: 90,
                    }),
                );
            });
            await settle(400);
            expect(menu()).not.toBeNull();
            // At the pointer, over the page; the placement's gutter is 8.
            expect(box(menu()!).left).toBeCloseTo(120, 0);
            expect(box(menu()!).top).toBeCloseTo(98, 0);
            await interact(() => userEvent.keyboard("{Escape}"));
            await until(() => menu() === null);
            await interact(() => {
                area.dispatchEvent(
                    new KeyboardEvent("keydown", {
                        bubbles: true,
                        cancelable: true,
                        key: "F10",
                        shiftKey: true,
                    }),
                );
            });
            await settle(400);
            expect(menu()).not.toBeNull();
        });
    },
);

describe.each([animated, reanimated])(
    "the snackbar queue with $name",
    (engine) => {
        let snackbars!: Snackbars;
        function Grab(): ReactNode {
            snackbars = useSnackbar();
            return null;
        }
        const roots = () => [
            ...document.querySelectorAll<HTMLElement>(
                '[data-testid="pf-snackbar-root"]',
            ),
        ];

        it("shows one at a time at the bottom, each after the one before has gone", async () => {
            await render(<Grab />, engine);
            const closed: string[] = [];
            await interact(() => {
                snackbars.show({
                    supportingText: "First",
                    duration: 300,
                    onOpenChange: (details) =>
                        closed.push(`first ${details.reason}`),
                });
                snackbars.show({ supportingText: "Second", duration: null });
            });
            await settle(100);
            expect(roots().map((root) => root.textContent)).toEqual([
                expect.stringContaining("First"),
            ]);
            // Its message is announced by the persistent live region, not the animated surface.
            const region = document.querySelector('[role="status"]')!;
            expect(region.getAttribute("aria-live")).toBe("polite");
            expect(region.textContent).toBe("First");
            // At the bottom of the host's layer, over the page.
            expect(
                window.innerHeight - box(roots()[0]!).bottom,
            ).toBeGreaterThanOrEqual(16);
            await settle(700);
            expect(closed).toEqual(["first timeout"]);
            expect(roots().map((root) => root.textContent)).toEqual([
                expect.stringContaining("Second"),
            ]);
            await interact(() => snackbars.dismiss());
            await until(() => roots().length === 0);
            expect(roots()).toEqual([]);
        });

        it("holds while the pointer is over it, and closes by its action", async () => {
            // The real pointer away: an earlier test's click on the action leaves it where this
            // snackbar shows, and its leaving as the snackbar grows would let it go.
            await pointerAway();
            await render(<Grab />, engine);
            const done: string[] = [];
            await interact(() => {
                snackbars.show({
                    supportingText: "Archived",
                    action: "Undo",
                    duration: 1000,
                    onAction: () => done.push("undo"),
                    onOpenChange: (details) => done.push(details.reason),
                });
            });
            const text = document.querySelector<HTMLElement>(
                '[data-testid="pf-snackbar-supporting-text"]',
            )!;
            const holder = roots()[0]!.parentElement!;
            // The pointer arrives from the page, at once: a hover command can come back after
            // the countdown has run out on a loaded machine.
            const pointer = { pointerType: "mouse", pointerId: 1 };
            await interact(() => {
                holder.dispatchEvent(new PointerEvent("pointerenter", pointer));
            });
            await settle(1500);
            expect(roots().length).toBe(1);
            await interact(() => {
                holder.dispatchEvent(new PointerEvent("pointerleave", pointer));
            });
            // A press on it holds it too, as a touch does.
            const at = box(text);
            const point = {
                bubbles: true,
                button: 0,
                buttons: 1,
                clientX: at.left + 2,
                clientY: at.top + 2,
            };
            await interact(() => {
                holder.dispatchEvent(new MouseEvent("mousedown", point));
            });
            // React Native Web starts a press 50ms after the pointer goes down.
            await settle(100);
            await settle(1500);
            expect(roots().length).toBe(1);
            await interact(() => {
                document.dispatchEvent(new MouseEvent("mouseup", point));
            });
            await interact(() =>
                userEvent.click(byTestId("pf-snackbar-action")),
            );
            expect(done).toEqual(["undo", "action"]);
            await until(() => roots().length === 0);
            expect(roots()).toEqual([]);
        });

        it("keeps the provider show was called under", async () => {
            await mount(
                <PureformProvider registry={registry} motion="reduce">
                    <PureformProvider
                        overrides={{
                            "components.snackbar.container": "#123456",
                        }}
                    >
                        <Grab />
                    </PureformProvider>
                </PureformProvider>,
            );
            await interact(() => {
                snackbars.show({ supportingText: "Teal", duration: null });
            });
            await settle(100);
            expect(getComputedStyle(roots()[0]!).backgroundColor).toBe(
                "rgb(18, 52, 86)",
            );
        });

        it("sits above its offset, and takes its layout", async () => {
            await render(<Grab />, engine);
            await interact(() => {
                snackbars.show({
                    supportingText: "Raised",
                    action: "Undo",
                    duration: null,
                    offset: 80,
                    layout: "longAction",
                });
            });
            await settle(100);
            expect(
                window.innerHeight - box(roots()[0]!).bottom,
            ).toBeGreaterThanOrEqual(96);
            const root = roots()[0]!;
            expect(getComputedStyle(root).flexWrap).toBe("wrap");
            // The actions wrap below the text, at the end.
            const part = (name: string) =>
                box(
                    root.querySelector<HTMLElement>(
                        `[data-testid="pf-snackbar-${name}"]`,
                    )!,
                );
            expect(part("actions").top).toBeGreaterThanOrEqual(
                part("supporting-text").bottom,
            );
            expect(part("actions").right).toBeGreaterThan(
                part("supporting-text").right - 1,
            );
            expect(part("actions").left).toBeGreaterThan(box(root).left + 50);
            await interact(() => snackbars.dismiss());
            await until(() => roots().length === 0);
        });
    },
);

describe.each([animated, reanimated])("the toaster with $name", (engine) => {
    const roots = () => [
        ...document.querySelectorAll<HTMLElement>(
            '[data-testid="pf-toast-root"]',
        ),
    ];

    it("shows several at once, each with its type's icon, and closes each after its duration", async () => {
        const toaster = createToaster({ placement: "bottom-end" });
        await render(<Toaster toaster={toaster} />, engine);
        await interact(() => {
            toaster.success({ title: "Saved", duration: 300 });
            toaster.error({ title: "Failed", description: "Try again." });
        });
        await settle(100);
        expect(roots().map((root) => root.textContent)).toEqual([
            expect.stringContaining("Failed"),
            expect.stringContaining("Saved"),
        ]);
        expect(roots()[0]!.getAttribute("role")).toBe("status");
        await until(() => roots().length === 1, 2000);
        expect(roots().map((root) => root.textContent)).toEqual([
            expect.stringContaining("Failed"),
        ]);
        await interact(() => toaster.dismiss());
        await until(() => roots().length === 0, 2000);
        expect(roots()).toEqual([]);
    });

    it("takes a function of each toast in its parts' style and slotProps", async () => {
        const toaster = createToaster();
        await render(
            <Toaster
                toaster={toaster}
                style={{
                    root: (toast) =>
                        toast.type === "error" ? { opacity: 0.5 } : undefined,
                    closeTrigger: (toast) =>
                        toast.index === 1 ? { opacity: 0.25 } : undefined,
                }}
                slotProps={{
                    title: (toast) => ({ "aria-label": toast.type }),
                }}
            />,
            engine,
        );
        await interact(() => {
            toaster.success({ title: "Saved", duration: Infinity });
            toaster.error({ title: "Failed", duration: Infinity });
        });
        await settle(100);
        expect(roots().map((root) => getComputedStyle(root).opacity)).toEqual([
            "0.5",
            "1",
        ]);
        const closes = [
            ...document.querySelectorAll(
                '[data-testid="pf-toast-close-trigger"]',
            ),
        ];
        expect(closes.map((close) => getComputedStyle(close).opacity)).toEqual([
            "1",
            "0.25",
        ]);
        expect(
            document.querySelector('[aria-label="success"]')?.textContent,
        ).toBe("Saved");
    });

    it("runs the action, then closes; a loading toast stays", async () => {
        const toaster = createToaster();
        const onClick = vi.fn<() => void>();
        await render(<Toaster toaster={toaster} closeLabel="Close" />, engine);
        await interact(() => {
            toaster.loading({ title: "Uploading", duration: 100 });
            toaster.info({
                title: "Archived",
                duration: Infinity,
                action: { label: "Undo", onClick },
            });
        });
        await settle(100);
        expect(document.querySelector('[aria-label="Close"]')).not.toBeNull();
        const action = document.querySelector<HTMLElement>(
            '[data-testid="pf-toast-action-trigger"]',
        )!;
        await interact(() => action.click());
        expect(onClick).toHaveBeenCalledOnce();
        await until(() => roots().length === 1, 2000);
        await settle(300);
        expect(roots().map((root) => root.textContent)).toEqual([
            expect.stringContaining("Uploading"),
        ]);
    });

    // Drags the toast's root sideways by `moves` (px from where it went down), then lets go.
    const swipe = async (root: HTMLElement, moves: readonly number[]) => {
        const from = box(root);
        const at = (dx: number) => ({
            bubbles: true,
            button: 0,
            buttons: 1,
            clientX: from.left + from.width / 2 + dx,
            clientY: from.top + from.height / 2,
        });
        await interact(() => {
            root.dispatchEvent(new MouseEvent("mousedown", at(0)));
        });
        for (const dx of moves) {
            await settle(120);
            await interact(() => {
                root.dispatchEvent(new MouseEvent("mousemove", at(dx)));
            });
        }
        return {
            from,
            release: () =>
                interact(() => {
                    root.dispatchEvent(
                        new MouseEvent("mouseup", at(moves.at(-1)!)),
                    );
                }),
        };
    };

    it("swipes a toast away sideways past half its width, holding its timer meanwhile", async () => {
        const toaster = createToaster();
        await render(<Toaster toaster={toaster} />, engine);
        await interact(() => {
            toaster.info({ title: "Archived", duration: 600 });
        });
        await settle(100);
        const root = roots()[0]!;
        const width = box(root).width;
        const { from, release } = await swipe(root, [
            20,
            width * 0.3,
            width * 0.6,
        ]);
        expect(box(root).left).toBeGreaterThan(from.left + width * 0.4);
        // Held past its duration: still there.
        await settle(700);
        expect(roots()).toHaveLength(1);
        await release();
        await until(() => roots().length === 0, 2000);
    });

    it("settles a short swipe back, and doesn't move a toast that can't be closed", async () => {
        const toaster = createToaster();
        await render(<Toaster toaster={toaster} />, engine);
        await interact(() => {
            toaster.info({ title: "Kept", duration: Infinity });
        });
        await settle(100);
        let root = roots()[0]!;
        const short = await swipe(root, [20, -40]);
        expect(box(root).left).toBeLessThan(short.from.left - 20);
        await short.release();
        await until(() => Math.abs(box(root).left - short.from.left) < 1);
        expect(roots()).toHaveLength(1);

        await interact(() => toaster.dismiss());
        await until(() => roots().length === 0, 2000);
        await interact(() => {
            toaster.info({
                title: "Stuck",
                duration: Infinity,
                closable: false,
            });
        });
        await settle(100);
        root = roots()[0]!;
        const stuck = await swipe(root, [20, 200]);
        expect(box(root).left).toBe(stuck.from.left);
        await stuck.release();
        await settle(300);
        expect(roots()).toHaveLength(1);
    });
});

// A pointer press on an element, held until `release` is called.
const hold = async (element: HTMLElement) => {
    const at = box(element);
    const point = {
        bubbles: true,
        button: 0,
        clientX: at.left + at.width / 2,
        clientY: at.top + at.height / 2,
    };
    await interact(() => {
        element.dispatchEvent(new MouseEvent("mousedown", point));
    });
    return () =>
        interact(() => {
            document.dispatchEvent(new MouseEvent("mouseup", point));
        });
};

describe.each([animated, reanimated])("the tooltip with $name", (engine) => {
    const tooltip = () =>
        document.querySelector<HTMLElement>('[role="tooltip"]');
    // When it last asked to show and to hide.
    const changed = { open: 0, closed: 0 };
    const saveButton = (onPress?: () => void) => {
        changed.open = changed.closed = 0;
        return (
            <View style={{ padding: 80 }}>
                <Tooltip
                    supportingText="Save to drafts"
                    onOpenChange={({ open }) => {
                        changed[open ? "open" : "closed"] = performance.now();
                    }}
                    trigger={(trigger) => (
                        <IconButton
                            {...trigger}
                            aria-label="Save"
                            icon="S"
                            onPress={onPress}
                        />
                    )}
                />
            </View>
        );
    };

    it("shows under its trigger once the pointer rests on it, and hides when it leaves", async () => {
        await render(saveButton(), engine);
        const trigger = byTestId("pf-icon-button-root");
        // When the pointer reaches the trigger: its first event, before the tooltip hears of it.
        let hoveredAt = 0;
        const hovers = new AbortController();
        window.addEventListener(
            "pointerover",
            (event) => {
                if (trigger.contains(event.target as Node))
                    hoveredAt ||= performance.now();
            },
            { capture: true, signal: hovers.signal },
        );
        await interact(() => userEvent.hover(trigger));
        hovers.abort();
        expect(hoveredAt).toBeGreaterThan(0);
        await until(() => tooltip() !== null && box(tooltip()!).top > 0, 3000);
        // A timer never fires early, however loaded the machine; the margin covers the clock's
        // coarsening.
        expect(changed.open - hoveredAt).toBeGreaterThanOrEqual(400 - 1);
        const shown = box(tooltip()!);
        const under = box(trigger);
        expect(shown.top).toBeGreaterThanOrEqual(under.bottom);
        expect(shown.left + shown.width / 2).toBeCloseTo(
            under.left + under.width / 2,
            0,
        );
        await interact(() => userEvent.unhover(trigger));
        await until(() => tooltip() === null, 3000);
        expect(tooltip()).toBeNull();
    });

    it("shows on a long press instead of pressing, and hides a while after it ends", async () => {
        const pressed: string[] = [];
        await render(
            saveButton(() => pressed.push("press")),
            engine,
        );
        const release = await hold(byTestId("pf-icon-button-root"));
        await until(() => tooltip() !== null, 3000);
        expect(tooltip()).not.toBeNull();
        const releasedAt = performance.now();
        await release();
        expect(pressed).toEqual([]);
        await until(() => tooltip() === null, 4000);
        expect(tooltip()).toBeNull();
        expect(changed.closed - releasedAt).toBeGreaterThanOrEqual(
            LONG_PRESS_TOOLTIP_MS - 1,
        );
    });

    it("shows when the keyboard focuses its trigger, and Escape hides it", async () => {
        await render(saveButton(), engine);
        await interact(() => userEvent.tab());
        await until(() => tooltip() !== null, 3000);
        expect(tooltip()).not.toBeNull();
        await interact(() => userEvent.keyboard("{Escape}"));
        await until(() => tooltip() === null);
        expect(tooltip()).toBeNull();
    });
});

describe.each([animated, reanimated])(
    "the modal dialog with $name",
    (engine) => {
        const dialog = () =>
            document.querySelector<HTMLElement>(
                '[data-testid="pf-dialog-content"]',
            );
        const scrim = () =>
            document.querySelector<HTMLElement>(
                '[data-testid="pf-scrim-root"]',
            );

        it("opens over a scrim from its trigger, and the scrim, Escape, and its actions close it", async () => {
            const asked: boolean[] = [];
            await render(
                <Dialog
                    trigger="Discard"
                    headline="Discard draft?"
                    onOpenChange={(details) => asked.push(details.open)}
                    actions={({ close }) => (
                        <Button variant="text" label="Cancel" onPress={close} />
                    )}
                >
                    Your changes won't be saved.
                </Dialog>,
                engine,
            );
            const open = async () => {
                await interact(() =>
                    userEvent.click(
                        [
                            ...document.querySelectorAll<HTMLElement>(
                                '[role="button"]',
                            ),
                        ].find((button) => button.textContent === "Discard")!,
                    ),
                );
                await settle(600);
                expect(dialog()).not.toBeNull();
            };
            expect(dialog()).toBeNull();
            await open();
            expect(scrim()).not.toBeNull();
            expect(dialog()!.getAttribute("aria-label")).toBe("Discard draft?");
            expect(dialog()!.closest('[aria-modal="true"]')).not.toBeNull();
            // The scrim lets presses through, so only the stacking shows it's behind: the
            // dialog's wrapper beside it draws over it.
            const holder = [...scrim()!.parentElement!.children].find(
                (sibling) => sibling.contains(dialog()),
            )!;
            expect(Number(getComputedStyle(holder).zIndex)).toBeGreaterThan(
                Number(getComputedStyle(scrim()!).zIndex),
            );
            // A press on the scrim, beside the dialog.
            const beside = document.elementFromPoint(4, 4) as HTMLElement;
            expect(dialog()!.contains(beside)).toBe(false);
            await interact(() =>
                userEvent.click(beside, { position: { x: 4, y: 4 } }),
            );
            await until(() => dialog() === null);
            expect(dialog()).toBeNull();
            expect(scrim()).toBeNull();

            await open();
            await interact(() => userEvent.keyboard("{Escape}"));
            await until(() => dialog() === null);
            expect(dialog()).toBeNull();

            await open();
            await interact(() =>
                userEvent.click(
                    [
                        ...document.querySelectorAll<HTMLElement>(
                            '[role="button"]',
                        ),
                    ].find((button) => button.textContent === "Cancel")!,
                ),
            );
            await until(() => dialog() === null);
            expect(dialog()).toBeNull();
            expect(asked).toEqual([true, false, true, false, true, false]);
        });

        it("names its scrim with the backdrop test id", async () => {
            await render(
                <Dialog
                    defaultOpen
                    headline="Discard draft?"
                    testId={{ backdrop: "dim" }}
                >
                    Your changes won't be saved.
                </Dialog>,
                engine,
            );
            await settle(600);
            expect(scrim()).toBeNull();
            expect(
                document.querySelector('[data-testid="dim"]'),
            ).not.toBeNull();
        });

        it("draws a menu opened inside it over it, and Escape closes the menu first", async () => {
            await render(
                <Dialog
                    defaultOpen
                    role="alertdialog"
                    headline="Move to"
                    actions={<Menu trigger="Folder" items={ITEMS} />}
                >
                    Pick a folder.
                </Dialog>,
                engine,
            );
            await settle(600);
            expect(dialog()!.getAttribute("role")).toBe("alertdialog");
            // An alert dialog stays when the scrim is pressed.
            await interact(() =>
                userEvent.click(
                    document.elementFromPoint(4, 4) as HTMLElement,
                    {
                        position: { x: 4, y: 4 },
                    },
                ),
            );
            await settle(400);
            expect(dialog()).not.toBeNull();
            await interact(() =>
                userEvent.click(
                    [
                        ...document.querySelectorAll<HTMLElement>(
                            '[role="button"]',
                        ),
                    ].find((button) => button.textContent === "Folder")!,
                ),
            );
            await settle(400);
            const item = items()[0]!;
            const at = box(item);
            expect(
                item.contains(
                    document.elementFromPoint(
                        at.left + at.width / 2,
                        at.top + at.height / 2,
                    ),
                ),
            ).toBe(true);
            await interact(() => userEvent.keyboard("{Escape}"));
            await until(() => menu() === null);
            expect(menu()).toBeNull();
            expect(dialog()).not.toBeNull();
            await interact(() => userEvent.keyboard("{Escape}"));
            await until(() => dialog() === null);
            expect(dialog()).toBeNull();
        });
    },
);

it("shows a rich tooltip's parts open, interactive by default", async () => {
    await render(
        <RichTooltip
            defaultOpen
            subhead="Drafts"
            supportingText="Drafts stay here."
            actions={<IconButton aria-label="More" icon="M" />}
            trigger={(trigger) => (
                <IconButton {...trigger} aria-label="Tip" icon="?" />
            )}
        />,
    );
    await settle(400);
    const tip = document.querySelector<HTMLElement>(
        '[data-testid="pf-rich-tooltip-content"]',
    )!;
    expect(tip).not.toBeNull();
    expect(tip.getAttribute("role")).toBeNull();
    for (const part of ["subhead", "supporting-text", "actions"]) {
        expect(
            tip.querySelector(`[data-testid="pf-rich-tooltip-${part}"]`),
        ).not.toBeNull();
    }
    expect(tip.parentElement!.style.pointerEvents).toBe("auto");
});

it("draws a caret inside the surface on Popover, Tooltip, and RichTooltip when given caret", async () => {
    await render(
        <Popover
            defaultOpen
            caret
            trigger="Filters"
            heading="Filters"
            body="Pick some."
        />,
    );
    await settle(400);
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
    const popoverCaret = dialog.querySelector<HTMLElement>(
        '[data-testid="pf-popover-caret"]',
    )!;
    expect(popoverCaret).not.toBeNull();
    expect(popoverCaret.getAttribute("aria-hidden")).toBe("true");
    expect(getComputedStyle(popoverCaret).backgroundColor).toBe(
        getComputedStyle(dialog).backgroundColor,
    );

    await render(
        <Tooltip
            defaultOpen
            caret
            trigger="Save"
            supportingText="Save draft"
        />,
    );
    await settle(400);
    const plainTip = document.querySelector<HTMLElement>('[role="tooltip"]')!;
    const plainCaret = plainTip.querySelector<HTMLElement>(
        '[data-testid="pf-tooltip-caret"]',
    )!;
    expect(plainCaret).not.toBeNull();
    expect(getComputedStyle(plainCaret).backgroundColor).toBe(
        getComputedStyle(plainTip).backgroundColor,
    );

    await render(
        <RichTooltip
            defaultOpen
            caret
            trigger="Drafts"
            subhead="Drafts"
            supportingText="Drafts stay here."
        />,
    );
    await settle(400);
    const richTip = document.querySelector<HTMLElement>(
        '[data-testid="pf-rich-tooltip-content"]',
    )!;
    const richCaret = richTip.querySelector<HTMLElement>(
        '[data-testid="pf-rich-tooltip-caret"]',
    )!;
    expect(richCaret).not.toBeNull();
    expect(getComputedStyle(richCaret).backgroundColor).toBe(
        getComputedStyle(richTip).backgroundColor,
    );
});

describe.each([animated, reanimated])("the popover with $name", (engine) => {
    const popover = () =>
        document.querySelector<HTMLElement>('[role="dialog"]');

    it("opens from its trigger with its parts, closes on a press outside or Escape", async () => {
        const changes: boolean[] = [];
        await render(
            <Popover
                trigger="Filters"
                heading="Filters"
                body="Show only the items that match."
                actions={({ close }) => (
                    <IconButton aria-label="Done" icon="✓" onPress={close} />
                )}
                onOpenChange={({ open }) => changes.push(open)}
            />,
            engine,
        );
        expect(popover()).toBeNull();
        await interact(() => userEvent.click(byTestId("pf-button-root")));
        await settle(400);
        expect(popover()).not.toBeNull();
        for (const part of ["title", "body", "actions"]) {
            expect(
                popover()!.querySelector(`[data-testid="pf-popover-${part}"]`),
            ).not.toBeNull();
        }
        expect(changes).toEqual([true]);
        const page = document.elementFromPoint(300, 300) as HTMLElement;
        expect(popover()!.contains(page)).toBe(false);
        await interact(() => userEvent.click(page));
        await until(() => popover() === null);
        expect(popover()).toBeNull();
        expect(changes).toEqual([true, false]);
        await interact(() => userEvent.click(byTestId("pf-button-root")));
        await settle(400);
        expect(popover()).not.toBeNull();
        await interact(() => userEvent.keyboard("{Escape}"));
        await until(() => popover() === null);
        expect(popover()).toBeNull();
    });

    it("stays open on a press outside with closeOnInteractOutside off", async () => {
        await render(
            <Popover
                defaultOpen
                closeOnInteractOutside={false}
                trigger="Filters"
                heading="Filters"
            />,
            engine,
        );
        await settle(400);
        const page = document.elementFromPoint(300, 300) as HTMLElement;
        await interact(() => userEvent.click(page));
        await settle(400);
        expect(popover()).not.toBeNull();
    });
});

describe.each([animated, reanimated])(
    "the modal full-screen dialog with $name",
    (engine) => {
        const dialog = () =>
            document.querySelector<HTMLElement>(
                '[data-testid="pf-fullscreen-dialog-content"]',
            );
        const press = (name: string) =>
            interact(() =>
                userEvent.click(
                    [
                        ...document.querySelectorAll<HTMLElement>(
                            '[role="button"]',
                        ),
                    ].find(
                        (button) =>
                            button.textContent === name ||
                            button.getAttribute("aria-label") === name,
                    )!,
                ),
            );

        it("opens from its trigger, fills the screen, has no scrim, and its close button, Escape, and confirm action close it", async () => {
            const asked: boolean[] = [];
            await render(
                <FullscreenDialog
                    trigger="New event"
                    headline="New event"
                    onOpenChange={(details) => asked.push(details.open)}
                    confirmAction={({ close }) => (
                        <Button variant="text" label="Save" onPress={close} />
                    )}
                >
                    Fill in the details.
                </FullscreenDialog>,
                engine,
            );
            const open = async () => {
                await press("New event");
                await settle(600);
                expect(dialog()).not.toBeNull();
            };
            expect(dialog()).toBeNull();
            await open();
            expect(
                document.querySelector('[data-testid="pf-scrim-root"]'),
            ).toBeNull();
            expect(dialog()!.getAttribute("aria-label")).toBe("New event");
            expect(dialog()!.closest('[aria-modal="true"]')).not.toBeNull();
            expect(
                document.querySelector(
                    '[data-testid="pf-fullscreen-dialog-header"]',
                ),
            ).not.toBeNull();
            const at = box(dialog()!);
            // The dialog's `Modal` is a window, so it fills the viewport, not the test's frame.
            expect(at.width).toBeGreaterThanOrEqual(window.innerWidth - 1);
            expect(at.height).toBeGreaterThanOrEqual(window.innerHeight - 1);

            await press("Close");
            await until(() => dialog() === null);
            expect(dialog()).toBeNull();

            await open();
            await interact(() => userEvent.keyboard("{Escape}"));
            await until(() => dialog() === null);
            expect(dialog()).toBeNull();

            await open();
            await press("Save");
            await until(() => dialog() === null);
            expect(dialog()).toBeNull();
            expect(asked).toEqual([true, false, true, false, true, false]);
        });
    },
);

describe("the sheets", () => {
    // Drags the handle down by each of `moves` in turn, from where it rests now. Each move is
    // its own task: the pan responder takes a move's distance over the time since the last, so
    // moves dispatched within one tick (one timestamp) would be dropped.
    // Down by each of `moves`, from near the handle's top left.
    const dragDown = (handle: HTMLElement, moves: readonly number[]) =>
        drag(
            handle,
            moves.map((dy) => [0, dy] as const),
            { x: 4, y: 4 },
        );
    const sheet = (scope: string) =>
        document.querySelector<HTMLElement>(
            `[data-testid="pf-${scope}-content"]`,
        );
    const press = (name: string) =>
        interact(() =>
            userEvent.click(
                [
                    ...document.querySelectorAll<HTMLElement>(
                        '[role="button"]',
                    ),
                ].find(
                    (button) =>
                        button.textContent === name ||
                        button.getAttribute("aria-label") === name,
                )!,
            ),
        );

    it("opens a modal bottom sheet from its trigger, over a scrim, and its drag handle and Escape close it", async () => {
        const asked: boolean[] = [];
        await render(
            <BottomSheet
                trigger="Share"
                aria-label="Share"
                onOpenChange={(details) => asked.push(details.open)}
            >
                Share to
            </BottomSheet>,
        );
        const open = async () => {
            await press("Share");
            await settle(600);
            expect(sheet("bottom-sheet")).not.toBeNull();
        };
        expect(sheet("bottom-sheet")).toBeNull();
        await open();
        expect(
            document.querySelector('[data-testid="pf-scrim-root"]'),
        ).not.toBeNull();
        expect(
            sheet("bottom-sheet")!.closest('[aria-modal="true"]'),
        ).not.toBeNull();
        // Only a dialog says it's modal on the web (axe's aria-allowed-attr): React Native Web's
        // Modal is that dialog.
        for (const modal of document.querySelectorAll("[aria-modal]"))
            expect(modal.getAttribute("role")).toBe("dialog");

        await press("Close sheet");
        await until(() => sheet("bottom-sheet") === null);

        await open();
        await interact(() => userEvent.keyboard("{Escape}"));
        await until(() => sheet("bottom-sheet") === null);
        expect(asked).toEqual([true, false, true, false]);
    });

    it("clamps a tall modal bottom sheet to the viewport and scrolls its body when scrollable", async () => {
        const longBody = "Send it to a friend, or copy the link. ".repeat(180);
        await render(
            <BottomSheet
                defaultOpen
                partiallyExpandable={false}
                aria-label="Share"
                body={longBody}
            />,
        );
        await settle(600);
        const content = sheet("bottom-sheet")!;
        const rect = content.getBoundingClientRect();
        expect(rect.top).toBeGreaterThanOrEqual(0);
        expect(rect.top).toBeLessThanOrEqual(1);
        expect(rect.height).toBeLessThanOrEqual(window.innerHeight + 1);
        const body = document.querySelector<HTMLElement>(
            '[data-testid="pf-bottom-sheet-body"]',
        )!;
        const handle = document.querySelector<HTMLElement>(
            '[data-testid="pf-bottom-sheet-drag-handle"]',
        )!;
        expect(handle.getBoundingClientRect().height).toBeGreaterThanOrEqual(
            48,
        );
        expect(handle.getBoundingClientRect().bottom).toBeLessThanOrEqual(
            body.getBoundingClientRect().top + 1,
        );
        const scroller = [...body.querySelectorAll<HTMLElement>("*")].find(
            (el) => el.scrollHeight > el.clientHeight,
        );
        expect(scroller).toBeDefined();
    });

    it("keeps a modal bottom sheet open on scrim press when closeOnInteractOutside is false", async () => {
        await render(
            <BottomSheet
                defaultOpen
                closeOnInteractOutside={false}
                aria-label="Share"
                body="Short"
            />,
        );
        await settle(600);
        const scrim = document.elementFromPoint(4, 4) as HTMLElement;
        expect(sheet("bottom-sheet")!.contains(scrim)).toBe(false);
        await interact(() =>
            userEvent.click(scrim, { position: { x: 4, y: 4 } }),
        );
        await settle(150);
        expect(sheet("bottom-sheet")).not.toBeNull();
    });

    it("omits the scroll container when scrollable is false while staying within the viewport", async () => {
        const longBody = "Send it to a friend, or copy the link. ".repeat(180);
        await render(
            <BottomSheet
                defaultOpen
                partiallyExpandable={false}
                scrollable={false}
                aria-label="Share"
                body={longBody}
            />,
        );
        await settle(600);
        const content = sheet("bottom-sheet")!;
        expect(content.getBoundingClientRect().top).toBeGreaterThanOrEqual(0);
        const body = document.querySelector<HTMLElement>(
            '[data-testid="pf-bottom-sheet-body"]',
        )!;
        expect(
            [...body.querySelectorAll<HTMLElement>("*")].find((el) => {
                const oy = getComputedStyle(el).overflowY;
                return oy === "auto" || oy === "scroll";
            }),
        ).toBeUndefined();
    });

    it("restricts dragging to the handle when contentDraggable is false", async () => {
        const asked: boolean[] = [];
        await render(
            <BottomSheet
                defaultOpen
                contentDraggable={false}
                aria-label="Share"
                onOpenChange={(details) => asked.push(details.open)}
                body="Share to"
            />,
        );
        await settle(600);
        const root = sheet("bottom-sheet")!;
        const body = document.querySelector<HTMLElement>(
            '[data-testid="pf-bottom-sheet-body"]',
        )!;
        const start = root.getBoundingClientRect().top;
        const releaseBody = await dragDown(body, [20, 100, 200]);
        expect(root.getBoundingClientRect().top).toBe(start);
        await releaseBody();
        expect(asked).toEqual([]);

        const handle = document.querySelector<HTMLElement>(
            '[data-testid="pf-bottom-sheet-drag-handle"]',
        )!;
        const releaseHandle = await dragDown(handle, [20, 100, 200, 300]);
        expect(root.getBoundingClientRect().top).toBeGreaterThan(start + 100);
        await releaseHandle();
        await until(() => sheet("bottom-sheet") === null);
        expect(sheet("bottom-sheet")).toBeNull();
        expect(asked).toEqual([false]);
    });

    it("asks onClose before Escape, the scrim, or the drag handle's press closes a modal bottom sheet", async () => {
        const asked: boolean[] = [];
        let answer = false;
        let questions = 0;
        await render(
            <BottomSheet
                defaultOpen
                aria-label="Share"
                onOpenChange={(details) => asked.push(details.open)}
                onClose={() => {
                    questions++;
                    return answer;
                }}
            >
                Share to
            </BottomSheet>,
        );
        await settle(600);
        expect(sheet("bottom-sheet")).not.toBeNull();
        await interact(() => userEvent.keyboard("{Escape}"));
        await press("Close sheet");
        const beside = document.elementFromPoint(4, 4) as HTMLElement;
        expect(sheet("bottom-sheet")!.contains(beside)).toBe(false);
        await interact(() =>
            userEvent.click(beside, { position: { x: 4, y: 4 } }),
        );
        await settle(100);
        expect(questions).toBe(3);
        expect(asked).toEqual([]);
        expect(sheet("bottom-sheet")).not.toBeNull();
        answer = true;
        await press("Close sheet");
        await until(() => sheet("bottom-sheet") === null);
        expect(questions).toBe(4);
        expect(asked).toEqual([false]);
    });

    it("renders a standard bottom sheet as its surface alone", async () => {
        await render(<BottomSheet modal={false}>Share to</BottomSheet>);
        expect(sheet("bottom-sheet")).not.toBeNull();
        expect(
            sheet("bottom-sheet")!.closest('[aria-modal="true"]'),
        ).toBeNull();
        expect(
            document.querySelector('[data-testid="pf-scrim-root"]'),
        ).toBeNull();
    });

    it("takes a provider's `content` for a sheet's surface and `body` for its body, as an instance's keys do", async () => {
        await render(
            <PureformProvider
                slotProps={{
                    bottomSheet: {
                        content: { style: { marginLeft: 5 } },
                        body: { style: { marginTop: 6 } },
                    },
                }}
            >
                <BottomSheet modal={false}>Share to</BottomSheet>
            </PureformProvider>,
        );
        expect(
            getComputedStyle(byTestId("pf-bottom-sheet-content")).marginLeft,
        ).toBe("5px");
        expect(
            getComputedStyle(byTestId("pf-bottom-sheet-content")).marginTop,
        ).not.toBe("6px");
        expect(
            getComputedStyle(byTestId("pf-bottom-sheet-body")).marginTop,
        ).toBe("6px");
    });

    it("lays a standalone bottom sheet out as its surface would be, whatever its parent's layout", async () => {
        for (const layout of [
            { alignItems: "center" },
            { flexDirection: "row" },
            {},
        ] as const) {
            await render(
                <View style={{ width: 600, height: 400, ...layout }}>
                    <BottomSheet modal={false}>Share to</BottomSheet>
                </View>,
            );
            const root = sheet("bottom-sheet")!;
            const parent = root.parentElement!.parentElement!;
            expect(box(root).width).toBe(box(parent).width);
            expect(box(root).left).toBe(box(parent).left);
            expect(box(root).height).toBeGreaterThan(0);
            // Its layer (`raised`, as a standard sheet) orders it among its parent's children.
            expect(["auto", "0"]).not.toContain(
                getComputedStyle(root.parentElement!).zIndex,
            );
        }
    });

    it("settles a dragged bottom sheet back when the app keeps it open", async () => {
        const asked: boolean[] = [];
        await render(
            <BottomSheet
                modal={false}
                open
                onOpenChange={(details) => asked.push(details.open)}
            >
                Share to
            </BottomSheet>,
        );
        const root = sheet("bottom-sheet")!;
        const handle = document.querySelector<HTMLElement>(
            '[data-testid="pf-bottom-sheet-drag-handle"]',
        )!;
        // A drag closes it past Compose's thresholds, from its height, which it knows once laid
        // out.
        await laidOut(root);
        const start = box(root).top;
        const release = await dragDown(handle, [20, 100, 200, 300]);
        expect(box(root).top).toBeGreaterThan(start + 100);
        await release();
        expect(asked).toEqual([false]);
        await until(() => box(root).top === start);
        expect(box(root).top).toBe(start);
    });

    it("closes a bottom sheet when dragged down anywhere on its body, even without a drag handle", async () => {
        await render(
            <BottomSheet defaultOpen dragHandle={false}>
                Share to
            </BottomSheet>,
        );
        const root = sheet("bottom-sheet")!;
        const body = byTestId("pf-bottom-sheet-body");
        await laidOut(root);
        const start = box(root).top;
        const release = await dragDown(body, [20, 100, 200, 300]);
        expect(box(root).top).toBeGreaterThan(start + 100);
        await release();
        await until(() => sheet("bottom-sheet") === null);
        expect(sheet("bottom-sheet")).toBeNull();
    });

    it("yields downward surface drag to a scrolled body while still dragging from the handle", async () => {
        const asked: boolean[] = [];
        await render(
            <BottomSheet
                modal={false}
                open
                partiallyExpandable={false}
                onOpenChange={(details) => asked.push(details.open)}
            >
                <View style={{ height: 2000 }} />
            </BottomSheet>,
        );
        const root = sheet("bottom-sheet")!;
        const body = byTestId("pf-bottom-sheet-body");
        const scroller = body.firstElementChild as HTMLElement;
        await laidOut(root);
        const start = box(root).top;
        scroller.scrollTop = 120;
        scroller.dispatchEvent(new Event("scroll"));
        const releaseBody = await dragDown(body, [20, 100, 200]);
        expect(box(root).top).toBe(start);
        await releaseBody();
        expect(asked).toEqual([]);
        const handle = document.querySelector<HTMLElement>(
            '[data-testid="pf-bottom-sheet-drag-handle"]',
        )!;
        const releaseHandle = await dragDown(handle, [20, 100, 200, 300]);
        expect(box(root).top).toBeGreaterThan(start + 100);
        await releaseHandle();
        expect(asked).toEqual([false]);
    });

    it("lets a custom child ScrollView keep downward drags when scrollable={false}", async () => {
        const asked: boolean[] = [];
        await render(
            <BottomSheet
                modal={false}
                open
                scrollable={false}
                partiallyExpandable={false}
                onOpenChange={(details) => asked.push(details.open)}
            >
                <ScrollView testID="custom-scroller" style={{ height: 200 }}>
                    <View style={{ height: 600 }} />
                </ScrollView>
            </BottomSheet>,
        );
        const root = sheet("bottom-sheet")!;
        const custom = byTestId("custom-scroller");
        await laidOut(root);
        custom.scrollTop = 120;
        custom.dispatchEvent(new Event("scroll"));
        const start = box(root).top;
        const releaseCustom = await dragDown(custom, [20, 100, 200]);
        expect(box(root).top).toBe(start);
        await releaseCustom();
        expect(asked).toEqual([]);
    });

    it("preserves a child vertical Slider's termination veto even when root slotProps overrides it", async () => {
        const asked: boolean[] = [];
        const userTermination = vi.fn<() => boolean>(() => true);
        await render(
            <BottomSheet
                modal={false}
                open
                partiallyExpandable={false}
                onOpenChange={(details) => asked.push(details.open)}
            >
                <Slider
                    testId="sheet-slider"
                    orientation="vertical"
                    defaultValue={[50]}
                    slotProps={{
                        root: {
                            onResponderTerminationRequest: userTermination,
                        },
                    }}
                    style={{ root: { height: 160 } }}
                />
            </BottomSheet>,
        );
        const root = sheet("bottom-sheet")!;
        const slider = byTestId("sheet-slider-root");
        await laidOut(root);
        const start = box(root).top;
        const releaseSlider = await dragDown(slider, [20, 80, 140]);
        expect(box(root).top).toBe(start);
        await releaseSlider();
        expect(asked).toEqual([]);
        expect(userTermination).toHaveBeenCalled();
    });

    it("settles back and preserves pending onClose when native grant is followed by responder reject", async () => {
        const configs: PanResponderCallbacks[] = [];
        const origCreate = PanResponder.create.bind(PanResponder);
        const spy = vi
            .spyOn(PanResponder, "create")
            .mockImplementation((config) => {
                configs.push(config);
                return origCreate(config);
            });
        let resolveClose!: (ok: boolean) => void;
        const asked: boolean[] = [];
        try {
            await mount(
                <PureformProvider
                    registry={registry}
                    engine={animated}
                    motion="full"
                >
                    <View style={{ width: 600, height: 400 }}>
                        <BottomSheet
                            modal={false}
                            open
                            partiallyExpandable={false}
                            onClose={() =>
                                new Promise<boolean>((resolve) => {
                                    resolveClose = resolve;
                                })
                            }
                            onOpenChange={(details) => asked.push(details.open)}
                        >
                            <View style={{ height: 200 }} />
                        </BottomSheet>
                    </View>
                </PureformProvider>,
            );
            const surfaceConfig = configs.find(
                (c) =>
                    typeof c.onMoveShouldSetPanResponderCapture === "function",
            )!;
            const root = sheet("bottom-sheet")!;
            const handle = document.querySelector<HTMLElement>(
                '[data-testid="pf-bottom-sheet-drag-handle"]',
            )!;
            await laidOut(root);
            // Wait for the opening animation to settle under motion="full".
            await settle(500);
            const start = box(root).top;
            const dummyEvent = {} as never;
            const dummyGesture = { dy: 0, vy: 0 } as never;
            // Displace the sheet by 40px and release with zero velocity so a spring settle starts,
            // then immediately interrupt it with native Fabric's grant-then-reject ordering.
            surfaceConfig.onPanResponderGrant?.(dummyEvent, dummyGesture);
            surfaceConfig.onPanResponderMove?.(dummyEvent, {
                dy: 40,
                vy: 0,
            } as never);
            await settle(20);
            expect(box(root).top).toBeGreaterThan(start + 30);
            surfaceConfig.onPanResponderRelease?.(dummyEvent, {
                dy: 40,
                vy: 0,
            } as never);
            surfaceConfig.onPanResponderGrant?.(dummyEvent, dummyGesture);
            // Confirm the interrupted settle leaves the sheet displaced until reject recovers it.
            await settle(100);
            expect(box(root).top).toBeGreaterThan(start + 20);
            surfaceConfig.onPanResponderReject?.(dummyEvent, dummyGesture);
            await until(() => Math.abs(box(root).top - start) < 1);
            expect(Math.abs(box(root).top - start)).toBeLessThan(1);

            // Start a pending onClose via handle press, then simulate a rejected surface capture:
            // the pending close answer must still be honored when resolved.
            await interact(() => userEvent.click(handle));
            surfaceConfig.onPanResponderGrant?.(dummyEvent, dummyGesture);
            surfaceConfig.onPanResponderReject?.(dummyEvent, dummyGesture);
            resolveClose(true);
            await until(() => asked.length === 1);
            expect(asked).toEqual([false]);
        } finally {
            spy.mockRestore();
        }
    });

    it("keeps the recorded scroll offset across re-renders and when reopened mid-exit", async () => {
        const asked: boolean[] = [];
        let setSheetOpen!: (open: boolean) => void;
        let bumpRender!: () => void;
        function Harness() {
            const [open, setOpen] = useState(true);
            const [tick, setTick] = useState(0);
            setSheetOpen = setOpen;
            bumpRender = () => setTick((n) => n + 1);
            return (
                <BottomSheet
                    modal={false}
                    open={open}
                    partiallyExpandable={false}
                    onOpenChange={(details) => {
                        asked.push(details.open);
                        setOpen(details.open);
                    }}
                >
                    <View
                        testID="scrolled-content"
                        style={{ height: 600 }}
                        aria-label={`tick-${tick}`}
                    />
                </BottomSheet>
            );
        }
        await render(<Harness />);
        const root = sheet("bottom-sheet")!;
        const body = byTestId("pf-bottom-sheet-body");
        const scroller = body.firstElementChild as HTMLElement;
        await laidOut(root);
        scroller.scrollTop = 120;
        scroller.dispatchEvent(new Event("scroll"));
        // Re-render while scrolled, then close and reopen before exit finishes.
        bumpRender();
        await until(
            () =>
                document
                    .querySelector('[data-testid="scrolled-content"]')
                    ?.getAttribute("aria-label") === "tick-1",
        );
        setSheetOpen(false);
        await new Promise((resolve) => requestAnimationFrame(resolve));
        setSheetOpen(true);
        await settle();
        const start = box(root).top;
        const releaseBody = await dragDown(body, [20, 100, 200]);
        expect(box(root).top).toBe(start);
        await releaseBody();
        expect(asked).toEqual([]);
    });

    it("rests a tall bottom sheet partly open by default, and moves it between partly and fully open", async () => {
        const expanded: boolean[] = [];
        const tall = window.innerHeight;
        await render(
            <View style={{ height: tall }}>
                <BottomSheet
                    modal={false}
                    open
                    onExpandedChange={(details) =>
                        expanded.push(details.expanded)
                    }
                >
                    <View style={{ height: tall }} />
                </BottomSheet>
            </View>,
        );
        const root = sheet("bottom-sheet")!;
        const frame = root.parentElement!.parentElement!;
        await laidOut(root);
        const partial = box(root).height - tall / 2;
        await until(
            () => Math.abs(box(root).top - box(frame).top - partial) < 2,
        );
        // Opening where it rests isn't a change of the user's.
        expect(expanded).toEqual([]);
        await press("Expand sheet");
        await until(() => Math.abs(box(root).top - box(frame).top) < 1);
        expect(expanded).toEqual([true]);
        await press("Collapse sheet");
        await until(
            () => Math.abs(box(root).top - box(frame).top - partial) < 2,
        );
        expect(expanded).toEqual([true, false]);
        // A short drag up, past Compose's 56px, goes on to fully open.
        const handle = document.querySelector<HTMLElement>(
            '[data-testid="pf-bottom-sheet-drag-handle"]',
        )!;
        await (
            await drag(
                handle,
                [
                    [0, -20],
                    [0, -40],
                    [0, -70],
                ],
                { x: 4, y: 4 },
            )
        )();
        await until(() => Math.abs(box(root).top - box(frame).top) < 1);
        expect(expanded).toEqual([true, false, true]);
    });

    it("reopens a bottom sheet partly open without reporting an expansion change", async () => {
        const expanded: boolean[] = [];
        const open = outside(true);
        const tall = window.innerHeight;
        await render(
            <open.Holder>
                {(shown) => (
                    <View style={{ height: tall }}>
                        <BottomSheet
                            modal={false}
                            open={shown}
                            onExpandedChange={(details) =>
                                expanded.push(details.expanded)
                            }
                        >
                            <View style={{ height: tall }} />
                        </BottomSheet>
                    </View>
                )}
            </open.Holder>,
        );
        for (let opening = 0; opening < 2; opening++) {
            if (opening > 0) await open.set(true);
            await until(() => sheet("bottom-sheet") !== null);
            const root = sheet("bottom-sheet")!;
            const frame = root.parentElement!.parentElement!;
            await laidOut(root);
            const offset = () => box(root).top - box(frame).top;
            const partial = box(root).height - tall / 2;
            await until(() => Math.abs(offset() - partial) < 2);
            expect(Math.abs(offset() - partial)).toBeLessThan(2);
            expect(expanded).toEqual(
                Array.from({ length: opening }, () => true),
            );
            await press("Expand sheet");
            await until(() => Math.abs(offset()) < 1);
            expect(Math.abs(offset())).toBeLessThan(1);
            expect(expanded).toEqual(
                Array.from({ length: opening + 1 }, () => true),
            );
            await open.set(false);
            await until(() => sheet("bottom-sheet") === null);
            expect(sheet("bottom-sheet")).toBeNull();
            expect(expanded).toHaveLength(opening + 1);
        }
    });

    it("opens a tall bottom sheet fully given partiallyExpandable={false} or defaultExpanded", async () => {
        const tall = window.innerHeight;
        for (const props of [
            { partiallyExpandable: false },
            { defaultExpanded: true },
        ]) {
            await render(
                <View style={{ height: tall }}>
                    <BottomSheet modal={false} open {...props}>
                        <View style={{ height: tall }} />
                    </BottomSheet>
                </View>,
            );
            const root = sheet("bottom-sheet")!;
            const frame = root.parentElement!.parentElement!;
            await laidOut(root);
            await settle(100);
            expect(Math.abs(box(root).top - box(frame).top)).toBeLessThan(1);
            expect(
                document.querySelector(
                    props.partiallyExpandable === false
                        ? '[aria-label="Close sheet"]'
                        : '[aria-label="Collapse sheet"]',
                ),
            ).not.toBeNull();
        }
    });

    it("follows a controlled expanded, and settles back where it says when the app doesn't follow", async () => {
        const expanded: boolean[] = [];
        const tall = window.innerHeight;
        const value = outside(true);
        await render(
            <value.Holder>
                {(expandedProp) => (
                    <View style={{ height: tall }}>
                        <BottomSheet
                            modal={false}
                            open
                            expanded={expandedProp}
                            onExpandedChange={(details) =>
                                expanded.push(details.expanded)
                            }
                        >
                            <View style={{ height: tall }} />
                        </BottomSheet>
                    </View>
                )}
            </value.Holder>,
        );
        const root = sheet("bottom-sheet")!;
        const frame = root.parentElement!.parentElement!;
        await laidOut(root);
        await settle(100);
        expect(Math.abs(box(root).top - box(frame).top)).toBeLessThan(1);
        const partial = box(root).height - tall / 2;
        // The prop moves it, without calling back.
        await value.set(false);
        await until(
            () => Math.abs(box(root).top - box(frame).top - partial) < 2,
        );
        expect(expanded).toEqual([]);
        // A press asks; kept partly open, it settles back.
        await press("Expand sheet");
        expect(expanded).toEqual([true]);
        await settle(600);
        expect(Math.abs(box(root).top - box(frame).top - partial)).toBeLessThan(
            2,
        );
    });

    it("places a partly open bottom sheet again when its content changes size", async () => {
        const tall = window.innerHeight;
        const content = outside(tall);
        await render(
            <content.Holder>
                {(height) => (
                    <View style={{ height: tall }}>
                        <BottomSheet modal={false} open>
                            <View style={{ height }} />
                        </BottomSheet>
                    </View>
                )}
            </content.Holder>,
        );
        const root = sheet("bottom-sheet")!;
        const frame = root.parentElement!.parentElement!;
        await laidOut(root);
        const offset = () => box(root).top - box(frame).top;
        await until(
            () => Math.abs(offset() - (box(root).height - tall / 2)) < 2,
        );
        await content.set(tall - 100);
        await until(
            () => Math.abs(offset() - (box(root).height - tall / 2)) < 2,
        );
        expect(box(root).height).toBeLessThan(tall);
        // Too short to rest partly open: fully open, and the handle closes it.
        await content.set(40);
        await until(() => Math.abs(offset()) < 1);
        expect(
            document.querySelector('[aria-label="Close sheet"]'),
        ).not.toBeNull();
    });

    it("holds a dragged bottom sheet until onClose answers, then springs back or leaves", async () => {
        const asked: boolean[] = [];
        let answer: (yes: boolean) => void = () => {};
        await render(
            <BottomSheet
                modal={false}
                open
                onOpenChange={(details) => asked.push(details.open)}
                onClose={() =>
                    new Promise<boolean>((resolve) => {
                        answer = resolve;
                    })
                }
            >
                Share to
            </BottomSheet>,
        );
        const root = sheet("bottom-sheet")!;
        const handle = document.querySelector<HTMLElement>(
            '[data-testid="pf-bottom-sheet-drag-handle"]',
        )!;
        await laidOut(root);
        const start = box(root).top;
        const drag = async () =>
            (await dragDown(handle, [20, 100, 200, 300]))();

        // The sheet follows the pointer as the frames come, so wait for it to rest past where the
        // drag began, and to stop, before taking where it is.
        const rested = async () => {
            let last = NaN;
            let still = 0;
            await until(() => {
                const top = box(root).top;
                still = top === last ? still + 1 : 0;
                last = top;
                return top > start + 100 && still >= 5;
            });
            return last;
        };
        // It holds where it was let go while the app thinks, then springs back on false.
        await drag();
        const held = await rested();
        await settle(100);
        expect(box(root).top).toBe(held);
        expect(asked).toEqual([]);
        await interact(async () => answer(false));
        await until(() => box(root).top === start);
        expect(box(root).top).toBe(start);
        expect(asked).toEqual([]);

        // On true, it asks to close (and, kept open here, settles back).
        await drag();
        await rested();
        await interact(async () => answer(true));
        expect(asked).toEqual([false]);
        await until(() => box(root).top === start);
        expect(box(root).top).toBe(start);
    });

    it("closes and reopens an uncontrolled standard side sheet", async () => {
        await render(
            <SideSheet
                modal={false}
                defaultOpen
                trigger="Filters"
                headline="Filters"
            >
                Narrow it down.
            </SideSheet>,
        );
        expect(sheet("side-sheet")).not.toBeNull();
        await press("Close");
        await until(() => sheet("side-sheet") === null);
        await press("Filters");
        await until(() => sheet("side-sheet") !== null);
        expect(sheet("side-sheet")).not.toBeNull();
    });

    it("closes a modal side sheet from its close button, and its back button calls onBack", async () => {
        const backs: number[] = [];
        await render(
            <SideSheet
                trigger="Filters"
                headline="Filters"
                onBack={() => backs.push(1)}
                actions={<Button label="Apply" />}
            >
                Narrow it down.
            </SideSheet>,
        );
        await press("Filters");
        await settle(600);
        expect(sheet("side-sheet")).not.toBeNull();
        expect(sheet("side-sheet")!.getAttribute("aria-label")).toBe("Filters");
        await press("Back");
        expect(backs).toEqual([1]);
        await press("Close");
        await until(() => sheet("side-sheet") === null);
        expect(sheet("side-sheet")).toBeNull();
    });

    it("drags a modal side sheet toward its edge, settling back short of halfway and closing past it", async () => {
        await render(
            <SideSheet trigger="Filters" headline="Filters">
                Narrow it down.
            </SideSheet>,
        );
        await press("Filters");
        await settle(600);
        const root = sheet("side-sheet")!;
        const start = box(root).left;
        // Slow moves, so the release isn't a flick.
        const slowly = async (
            moves: readonly (readonly [number, number])[],
        ) => {
            const from = box(root);
            const x = from.left + from.width / 2;
            const y = from.top + from.height / 2;
            const at = ([dx, dy]: readonly [number, number]) => ({
                bubbles: true,
                button: 0,
                buttons: 1,
                clientX: x + dx,
                clientY: y + dy,
            });
            await interact(() => {
                root.dispatchEvent(new MouseEvent("mousedown", at([0, 0])));
            });
            for (const move of moves) {
                await settle(120);
                await interact(() => {
                    root.dispatchEvent(new MouseEvent("mousemove", at(move)));
                });
            }
            return () =>
                interact(() => {
                    root.dispatchEvent(
                        new MouseEvent("mouseup", at(moves.at(-1) ?? [0, 0])),
                    );
                });
        };
        const short = await slowly([
            [20, 0],
            [40, 0],
            [42, 0],
        ]);
        // It follows the pointer once the move is past the slop.
        expect(box(root).left).toBeGreaterThan(start + 15);
        await short();
        await until(() => Math.abs(box(root).left - start) < 1);
        expect(sheet("side-sheet")).not.toBeNull();
        expect(Math.abs(box(root).left - start)).toBeLessThan(1);
        // Mostly down: its content's, not a drag.
        const down = await slowly([
            [2, 20],
            [4, 60],
        ]);
        expect(box(root).left).toBe(start);
        await down();
        const width = box(root).width;
        const far = await slowly([
            [20, 0],
            [width * 0.4, 0],
            [width * 0.7, 0],
            [width * 0.7 + 1, 0],
        ]);
        await far();
        await until(() => sheet("side-sheet") === null);
        expect(sheet("side-sheet")).toBeNull();
    });

    it.each([false, true])(
        "drags a standard side sheet (coplanar: %s) closed, asking through onOpenChange",
        async (coplanar) => {
            const onOpenChange =
                vi.fn<(details: ChangeDetails<"open", boolean>) => void>();
            await render(
                <SideSheet
                    modal={false}
                    coplanar={coplanar}
                    open
                    onOpenChange={onOpenChange}
                    headline="Details"
                >
                    Info
                </SideSheet>,
            );
            await settle(600);
            const root = sheet("side-sheet")!;
            const from = box(root);
            const x = from.left + from.width / 2;
            const y = from.top + from.height / 2;
            const at = (dx: number) => ({
                bubbles: true,
                button: 0,
                buttons: 1,
                clientX: x + dx,
                clientY: y,
            });
            await interact(() => {
                root.dispatchEvent(new MouseEvent("mousedown", at(0)));
            });
            for (const dx of [20, from.width * 0.4, from.width * 0.7]) {
                await settle(120);
                await interact(() => {
                    root.dispatchEvent(new MouseEvent("mousemove", at(dx)));
                });
            }
            expect(box(root).left).toBeGreaterThan(from.left + 15);
            await interact(() => {
                root.dispatchEvent(
                    new MouseEvent("mouseup", at(from.width * 0.7)),
                );
            });
            await until(() => onOpenChange.mock.calls.length > 0);
            expect(onOpenChange).toHaveBeenCalledWith({ open: false });
            // The app kept it open: it settles back.
            await until(() => Math.abs(box(root).left - from.left) < 1);
        },
    );

    it("renders a coplanar side sheet as its surface alone", async () => {
        await render(
            <SideSheet modal={false} coplanar headline="Details">
                Info
            </SideSheet>,
        );
        expect(sheet("side-sheet")).not.toBeNull();
        expect(sheet("side-sheet")!.closest('[aria-modal="true"]')).toBeNull();
        expect(
            document.querySelector(
                '[data-testid="pf-side-sheet-close-trigger"]',
            ),
        ).not.toBeNull();
    });
});

it("stacks open overlays by their layers: a menu, then a snackbar, then a tooltip", async () => {
    let snackbars!: Snackbars;
    function Grab(): ReactNode {
        snackbars = useSnackbar();
        return null;
    }
    await render(
        <>
            <Grab />
            <Tooltip
                defaultOpen
                supportingText="Tip"
                trigger={(trigger) => (
                    <IconButton {...trigger} aria-label="Tip" icon="?" />
                )}
            />
            <Menu defaultOpen trigger="Edit" items={ITEMS} />
        </>,
    );
    await interact(() => {
        snackbars.show({ supportingText: "Saved", duration: null });
    });
    await settle(400);
    const order = [
        ...document.querySelectorAll(
            '[role="menu"], [role="status"], [role="tooltip"]',
        ),
    ].map((element) => element.getAttribute("role"));
    expect(order).toEqual(["menu", "status", "tooltip"]);
});

describe("onClose on the dialog, the full-screen dialog and the side sheet", () => {
    const byRole = (name: string) =>
        [...document.querySelectorAll<HTMLElement>('[role="button"]')].find(
            (button) =>
                button.textContent === name ||
                button.getAttribute("aria-label") === name,
        )!;
    const press = (name: string) =>
        interact(() => userEvent.click(byRole(name)));
    const surface = (testId: string) =>
        document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);

    const cases = [
        {
            name: "dialog",
            testId: "pf-dialog-content",
            scrim: true,
            closer: "Cancel",
            view: (props: {
                onClose: () => boolean;
                onOpenChange: (details: { open: boolean }) => void;
            }) => (
                <Dialog
                    trigger="Open"
                    headline="Discard draft?"
                    {...props}
                    actions={({ close }) => (
                        <Button variant="text" label="Cancel" onPress={close} />
                    )}
                >
                    Your changes won't be saved.
                </Dialog>
            ),
        },
        {
            name: "full-screen dialog",
            testId: "pf-fullscreen-dialog-content",
            scrim: false,
            closer: "Close",
            view: (props: {
                onClose: () => boolean;
                onOpenChange: (details: { open: boolean }) => void;
            }) => (
                <FullscreenDialog
                    trigger="Open"
                    headline="New event"
                    {...props}
                >
                    Fill in the details.
                </FullscreenDialog>
            ),
        },
        {
            name: "side sheet",
            testId: "pf-side-sheet-content",
            scrim: true,
            closer: "Close",
            view: (props: {
                onClose: () => boolean;
                onOpenChange: (details: { open: boolean }) => void;
            }) => (
                <SideSheet trigger="Open" headline="Filters" {...props}>
                    Narrow it down.
                </SideSheet>
            ),
        },
    ];

    it.each(cases)(
        "asks onClose before Escape, the scrim or the close control closes the $name, refused and allowed",
        async ({ testId, scrim, closer, view }) => {
            const asked: boolean[] = [];
            let answer = false;
            let questions = 0;
            await render(
                view({
                    onClose: () => {
                        questions++;
                        return answer;
                    },
                    onOpenChange: (details) => asked.push(details.open),
                }),
            );
            await press("Open");
            await settle(600);
            expect(surface(testId)).not.toBeNull();
            await interact(() => userEvent.keyboard("{Escape}"));
            if (scrim) {
                const beside = document.elementFromPoint(4, 4) as HTMLElement;
                // oxlint-disable-next-line vitest/no-conditional-expect -- only an overlay with a scrim has a scrim to press beside it
                expect(surface(testId)!.contains(beside)).toBe(false);
                await interact(() =>
                    userEvent.click(beside, { position: { x: 4, y: 4 } }),
                );
            }
            await press(closer);
            await settle(100);
            expect(questions).toBe(scrim ? 3 : 2);
            expect(asked).toEqual([true]);
            expect(surface(testId)).not.toBeNull();
            answer = true;
            await press(closer);
            await until(() => surface(testId) === null);
            expect(questions).toBe(scrim ? 4 : 3);
            expect(asked).toEqual([true, false]);
        },
    );
});

it("keeps a Popover open when pressing a control inside a Dialog opened from its body", async () => {
    const dialogAction = vi.fn();
    await render(
        <Popover
            trigger="Open popover"
            heading="Details"
            body={
                <Dialog
                    trigger="Open dialog"
                    headline="Confirm"
                    actions={() => (
                        <Button
                            variant="text"
                            label="Confirm action"
                            onPress={dialogAction}
                        />
                    )}
                >
                    Are you sure?
                </Dialog>
            }
        />,
    );
    const byLabel = (name: string) =>
        [...document.querySelectorAll<HTMLElement>('[role="button"]')].find(
            (button) => button.textContent === name,
        )!;
    await interact(() => userEvent.click(byLabel("Open popover")));
    await until(
        () =>
            document.querySelector('[data-testid="pf-popover-content"]') !==
            null,
    );
    await interact(() => userEvent.click(byLabel("Open dialog")));
    await until(
        () =>
            document.querySelector('[data-testid="pf-dialog-content"]') !==
            null,
    );
    await interact(() => userEvent.click(byLabel("Confirm action")));
    await settle(150);
    expect(dialogAction).toHaveBeenCalledTimes(1);
    expect(
        document.querySelector('[data-testid="pf-popover-content"]'),
    ).not.toBeNull();
});

it("dismisses an earlier RichTooltip when pressing inside a sibling Popover", async () => {
    await render(
        <View style={{ flexDirection: "row", gap: 40 }}>
            <RichTooltip
                defaultOpen
                interactive
                subhead="Hint"
                supportingText="More info"
                trigger={(trigger) => (
                    <Button {...trigger} label="Tooltip trigger" />
                )}
            />
            <Popover
                defaultOpen
                heading="Sibling"
                body="Sibling body"
                trigger="Popover trigger"
            />
        </View>,
    );
    await until(
        () =>
            document.querySelector(
                '[data-testid="pf-rich-tooltip-content"]',
            ) !== null &&
            document.querySelector('[data-testid="pf-popover-content"]') !==
                null,
    );
    const popoverContent = document.querySelector<HTMLElement>(
        '[data-testid="pf-popover-content"]',
    )!;
    await interact(() => userEvent.click(popoverContent));
    await until(
        () =>
            document.querySelector(
                '[data-testid="pf-rich-tooltip-content"]',
            ) === null,
    );
    expect(
        document.querySelector('[data-testid="pf-popover-content"]'),
    ).not.toBeNull();
});
