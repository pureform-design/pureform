import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { beforeAll, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { Menu } from ".";
import { PureformProvider } from "..";
import { Dialog } from "../dialog";
import { Popover } from "../popover";
import { presetRegistry } from "../testing/registry";
import type { TestRegistry } from "../testing/registry";
import { byTestId, interact, mount, settle, until } from "../testing/render";

let registry: TestRegistry;

beforeAll(async () => {
    registry = await presetRegistry([
        "menu",
        "button",
        "popover",
        "dialog",
        "scrim",
        "ripple",
    ]);
});

const render = (node: ReactNode) =>
    mount(
        <PureformProvider registry={registry} motion="reduce">
            <View style={{ width: 600, height: 400, padding: 40 }}>{node}</View>
        </PureformProvider>,
    );

const items = () => [
    ...document.querySelectorAll<HTMLElement>('[role="menuitem"]'),
];

describe("Menu's parts on React Native", () => {
    it("takes a function of each row in an item's style and slotProps", async () => {
        await render(
            <Menu
                trigger="Edit"
                defaultOpen
                items={[
                    { value: "cut", label: "Cut" },
                    { value: "copy", label: "Copy" },
                ]}
                style={{
                    item: ({ index, depth }) =>
                        index === 1 && depth === 0
                            ? { opacity: 0.5 }
                            : undefined,
                }}
                slotProps={{
                    itemLabel: ({ item }) => ({
                        accessibilityHint: item.value,
                    }),
                }}
            />,
        );
        await until(() => expect(items()).toHaveLength(2));
        expect(items().map((item) => getComputedStyle(item).opacity)).toEqual([
            "1",
            "0.5",
        ]);
    });

    it("reaches the trigger drawn as a button and the context trigger by their keys", async () => {
        await render(
            <Menu
                trigger="Edit"
                contextTrigger={<Text>Hold</Text>}
                items={[{ value: "cut", label: "Cut" }]}
                testId={{ trigger: "edit", contextTrigger: "area" }}
                style={{
                    trigger: { opacity: 0.5 },
                    contextTrigger: { opacity: 0.25 },
                }}
                slotProps={{
                    trigger: { accessibilityHint: "Opens the menu" },
                }}
            />,
        );
        const trigger = byTestId("edit");
        expect(trigger.getAttribute("role")).toBe("button");
        expect(getComputedStyle(trigger).opacity).toBe("0.5");
        expect(getComputedStyle(byTestId("area")).opacity).toBe("0.25");
        await interact(() => userEvent.click(trigger));
        await settle(300);
        expect(items()).toHaveLength(1);
    });

    it("reaches a dialog's and a popover's trigger by its key, and prefixes its test id", async () => {
        await render(
            <>
                <Dialog
                    trigger="Open"
                    headline="Hi"
                    testId="note"
                    style={{ trigger: { opacity: 0.5 } }}
                />
                <Popover
                    trigger="More"
                    testId={{ trigger: "more" }}
                    style={{ trigger: { opacity: 0.25 } }}
                    body={<Text>Body</Text>}
                />
            </>,
        );
        expect(getComputedStyle(byTestId("note-trigger")).opacity).toBe("0.5");
        expect(getComputedStyle(byTestId("more")).opacity).toBe("0.25");
    });

    it("keeps menu and item widths consistent during submenu drill transitions", async () => {
        await mount(
            <PureformProvider registry={registry} motion="full">
                <View style={{ width: 600, height: 400, padding: 40 }}>
                    <Menu
                        trigger="Edit"
                        defaultOpen
                        submenu="drill"
                        testId={{ content: "drill-menu" }}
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
                    />
                </View>
            </PureformProvider>,
        );
        await until(() => expect(items()).toHaveLength(2));
        await settle(300);

        const root = () => byTestId("drill-menu");
        const initialWidth = root().getBoundingClientRect().width;
        expect(initialWidth).toBeGreaterThanOrEqual(112);

        const sampleWidths = async () => {
            const rootWidths: number[] = [];
            const itemWidths: number[] = [];
            for (let i = 0; i < 20; i++) {
                rootWidths.push(
                    Math.round(root().getBoundingClientRect().width),
                );
                const firstItem = items()[0];
                if (firstItem) {
                    itemWidths.push(
                        Math.round(firstItem.getBoundingClientRect().width),
                    );
                }
                await new Promise((r) => requestAnimationFrame(r));
            }
            return { rootWidths, itemWidths };
        };

        await interact(() => userEvent.click(items()[1]!));
        await until(() => expect(items()).toHaveLength(3));
        const drillIn = await sampleWidths();
        await settle(600);
        const settledInRoot = Math.round(root().getBoundingClientRect().width);
        const settledInItem = Math.round(
            items()[0]!.getBoundingClientRect().width,
        );

        // During drill-in, neither root nor items should shrink below minWidth (112) or jump
        // wildly past the settled width.
        expect(Math.min(...drillIn.itemWidths)).toBeGreaterThanOrEqual(
            Math.min(Math.round(initialWidth), settledInItem) - 2,
        );
        expect(Math.max(...drillIn.rootWidths)).toBeLessThanOrEqual(
            Math.max(Math.round(initialWidth), settledInRoot) + 2,
        );

        await interact(() => userEvent.click(items()[0]!));
        await until(() => expect(items()).toHaveLength(2));
        const drillOut = await sampleWidths();
        await settle(600);
        const settledOutRoot = Math.round(root().getBoundingClientRect().width);
        const settledOutItem = Math.round(
            items()[0]!.getBoundingClientRect().width,
        );

        expect(Math.min(...drillOut.itemWidths)).toBeGreaterThanOrEqual(
            Math.min(settledInItem, settledOutItem) - 2,
        );
        expect(Math.max(...drillOut.rootWidths)).toBeLessThanOrEqual(
            Math.max(settledInRoot, settledOutRoot) + 2,
        );
    });
});
