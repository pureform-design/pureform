import { testIds } from "@pureform/anatomy";
import { useState } from "react";
import type { ReactNode } from "react";
import { Pressable, Text } from "react-native";
import { beforeAll, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { NavigationRail } from ".";
import { PureformProvider } from "..";
import { NavigationBar } from "../navigation-bar";
import { Tabs } from "../tabs";
import { presetRegistry } from "../testing/registry";
import type { TestRegistry } from "../testing/registry";
import {
    byTestId,
    mount,
    startClock,
    stepClock,
    until,
} from "../testing/render";

let registry: TestRegistry;

beforeAll(async () => {
    registry = await presetRegistry([
        "navigationBar",
        "navigationRail",
        "tabs",
        "scrim",
        "ripple",
    ]);
});

const render = (node: ReactNode) =>
    mount(
        <PureformProvider registry={registry} motion="reduce">
            {node}
        </PureformProvider>,
    );

const DESTINATIONS = [
    { value: "mail", label: "Mail" },
    { value: "chat", label: "Chat" },
];

const all = (id: string) => [
    ...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`),
];

describe("NavigationBar and NavigationRail on React Native", () => {
    it("takes a function of each destination in its parts' style and slotProps", async () => {
        await render(
            <NavigationBar
                items={DESTINATIONS}
                defaultValue="chat"
                style={{
                    label: ({ selected }) =>
                        selected ? { opacity: 0.5 } : undefined,
                }}
                slotProps={{
                    item: ({ index }) => ({ accessibilityHint: `at ${index}` }),
                }}
            />,
        );
        expect(
            all(testIds.navigationBar.label).map(
                (each) => getComputedStyle(each).opacity,
            ),
        ).toEqual(["1", "0.5"]);
    });

    it("reaches a modal rail's scrim and dialog by their keys", async () => {
        await render(
            <NavigationRail
                items={DESTINATIONS}
                modal
                defaultOpen
                testId={{ scrim: "rail-scrim", dialog: "rail-dialog" }}
                style={{ scrim: { opacity: 0.25 }, dialog: { opacity: 0.75 } }}
            />,
        );
        await until(() => expect(byTestId("rail-dialog")).toBeTruthy());
        expect(byTestId("rail-dialog").getAttribute("role")).toBe("dialog");
        expect(getComputedStyle(byTestId("rail-dialog")).opacity).toBe("0.75");
        expect(getComputedStyle(byTestId("rail-scrim")).opacity).toBe("0.25");
    });

    it("transitions width when expanded toggles under full motion", async () => {
        function Harness() {
            const [expanded, setExpanded] = useState(false);
            return (
                <>
                    <NavigationRail
                        items={DESTINATIONS}
                        expanded={expanded}
                        testId={{ root: "rail-root" }}
                    />
                    <Pressable
                        testID="toggle-rail"
                        onPress={() => setExpanded((value) => !value)}
                    >
                        <Text>Toggle</Text>
                    </Pressable>
                </>
            );
        }

        await mount(
            <PureformProvider registry={registry} motion="full">
                <Harness />
            </PureformProvider>,
        );
        expect(getComputedStyle(byTestId("rail-root")).width).toBe("96px");
        startClock();
        await userEvent.click(byTestId("toggle-rail"));
        await stepClock(80);
        const midWidth = parseFloat(
            getComputedStyle(byTestId("rail-root")).width,
        );
        expect(midWidth).toBeGreaterThan(96);
        expect(midWidth).toBeLessThan(220);
        for (let i = 0; i < 60; i += 1) await stepClock(32);
        expect(getComputedStyle(byTestId("rail-root")).width).toBe("220px");
    });

    it("disables every tab when Tabs has disabled={true}", async () => {
        await render(
            <Tabs items={DESTINATIONS} defaultValue="mail" disabled />,
        );
        const tabs = all(testIds.tabs.tab);
        expect(tabs).toHaveLength(2);
        for (const tab of tabs) {
            expect(tab.getAttribute("aria-disabled")).toBe("true");
        }
        await userEvent.click(tabs[1]!, { force: true });
        expect(tabs[0]!.getAttribute("aria-selected")).toBe("true");
        expect(tabs[1]!.getAttribute("aria-selected")).toBe("false");
    });
});
