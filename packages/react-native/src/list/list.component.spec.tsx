import { testIds } from "@pureform/anatomy";
import type { ReactNode } from "react";
import { beforeAll, describe, expect, it } from "vitest";

import { List } from ".";
import { PureformProvider } from "..";
import { SelectionList } from "../selection-list";
import { presetRegistry } from "../testing/registry";
import type { TestRegistry } from "../testing/registry";
import { mount } from "../testing/render";

let registry: TestRegistry;

beforeAll(async () => {
    registry = await presetRegistry([
        "list",
        "listItem",
        "ripple",
        "separator",
    ]);
});

const render = (view: ReactNode) =>
    mount(
        <PureformProvider registry={registry} motion="reduce">
            {view}
        </PureformProvider>,
    );

const rows = () => [
    ...document.querySelectorAll<HTMLElement>(
        `[data-testid="${testIds.list.item}"]`,
    ),
];

describe("List's and SelectionList's item by item on React Native", () => {
    it("takes a function of each list item in the item's style and slotProps", async () => {
        await render(
            <List
                items={[{ headline: "Inbox" }, { headline: "Sent" }]}
                style={{
                    item: ({ index }) => (index ? { opacity: 0.5 } : undefined),
                }}
                slotProps={{
                    item: ({ item }) => ({
                        accessibilityHint:
                            typeof item.headline === "string"
                                ? item.headline
                                : undefined,
                    }),
                }}
            />,
        );
        expect(rows().map((row) => getComputedStyle(row).opacity)).toEqual([
            "1",
            "0.5",
        ]);
    });

    it("takes a function of each option in the item's style", async () => {
        await render(
            <SelectionList
                aria-label="Folders"
                items={[
                    { value: "inbox", headline: "Inbox" },
                    { value: "sent", headline: "Sent" },
                ]}
                style={{
                    item: ({ item }) =>
                        item.value === "inbox" ? { opacity: 0.5 } : undefined,
                }}
            />,
        );
        expect(rows().map((row) => getComputedStyle(row).opacity)).toEqual([
            "0.5",
            "1",
        ]);
    });

    it("mirrors only the marked icon under rtl on non-interactive list items", async () => {
        await mount(
            <PureformProvider registry={registry} motion="reduce" dir="rtl">
                <List
                    items={[
                        {
                            headline: "Inbox",
                            leading: "→",
                            trailing: "★",
                            mirrorLeading: true,
                        },
                    ]}
                />
            </PureformProvider>,
        );
        const leading = document.querySelector<HTMLElement>(
            `[data-testid="${testIds.listItem.leading}"]`,
        )!;
        const trailing = document.querySelector<HTMLElement>(
            `[data-testid="${testIds.listItem.trailing}"]`,
        )!;
        expect(new DOMMatrix(getComputedStyle(leading).transform).a).toBe(-1);
        expect(new DOMMatrix(getComputedStyle(trailing).transform).a).toBe(1);
    });

    it("renders subheaders, separators, and propagates group.disabled in List and SelectionList", async () => {
        await render(
            <List
                aria-label="Mailboxes"
                items={[
                    {
                        kind: "group",
                        id: "primary",
                        label: "Primary",
                        items: [{ headline: "Inbox" }],
                    },
                    { kind: "separator" },
                    {
                        kind: "group",
                        id: "archived",
                        label: "Archived",
                        disabled: true,
                        items: [{ headline: "Old" }],
                    },
                ]}
            />,
        );
        const subheaders = [
            ...document.querySelectorAll(
                `[data-testid="${testIds.list.subheader}"]`,
            ),
        ];
        expect(subheaders.map((el) => el.textContent)).toEqual([
            "Primary",
            "Archived",
        ]);
        expect(document.querySelectorAll('[role="separator"]')).toHaveLength(1);

        await render(
            <SelectionList
                aria-label="Folders"
                items={[
                    {
                        kind: "group",
                        label: "Active",
                        items: [{ value: "inbox", headline: "Inbox" }],
                    },
                    { kind: "separator" },
                    {
                        kind: "group",
                        label: "Locked",
                        disabled: true,
                        items: [{ value: "trash", headline: "Trash" }],
                    },
                ]}
            />,
        );
        const options = [...document.querySelectorAll('[role="option"]')];
        expect(options).toHaveLength(2);
        expect(options[1]?.getAttribute("aria-disabled")).toBe("true");
    });
});
