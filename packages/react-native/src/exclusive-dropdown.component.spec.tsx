import { useState } from "react";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";

import { PureformProvider } from ".";
import { Menu } from "./menu";
import { Popover } from "./popover";
import { presetRegistry } from "./testing/registry";
import type { TestRegistry } from "./testing/registry";
import { byTestId, mount, settle, until } from "./testing/render";

let registry: TestRegistry;

beforeAll(async () => {
    registry = await presetRegistry(["menu", "button", "popover", "ripple"]);
});

const render = (node: ReactNode) =>
    mount(
        <PureformProvider registry={registry} motion="reduce">
            <View style={{ width: 600, height: 400, padding: 40 }}>{node}</View>
        </PureformProvider>,
    );

describe("Exclusive dropdowns (React Native)", () => {
    it("closes the first uncontrolled Menu when two mount with defaultOpen", async () => {
        await render(
            <>
                <Menu
                    trigger="First"
                    defaultOpen
                    items={[{ value: "a", label: "A" }]}
                    testId={{ trigger: "menu-1-trigger" }}
                />
                <Menu
                    trigger="Second"
                    defaultOpen
                    items={[{ value: "b", label: "B" }]}
                    testId={{ trigger: "menu-2-trigger" }}
                />
            </>,
        );
        await until(
            () =>
                byTestId("menu-1-trigger").getAttribute("aria-expanded") ===
                    "false" &&
                byTestId("menu-2-trigger").getAttribute("aria-expanded") ===
                    "true",
        );
        expect(byTestId("menu-1-trigger").getAttribute("aria-expanded")).toBe(
            "false",
        );
        expect(byTestId("menu-2-trigger").getAttribute("aria-expanded")).toBe(
            "true",
        );
    });

    it("keeps a Popover open when a nested Popover opens inside it, and closes both when an outside Menu opens", async () => {
        function Harness() {
            const [outsideOpen, setOutsideOpen] = useState(false);
            return (
                <View style={{ flexDirection: "row", gap: 160 }}>
                    <Popover
                        trigger="Filters"
                        defaultOpen
                        closeOnInteractOutside={false}
                        testId={{ trigger: "pop-trigger" }}
                        body={
                            <Popover
                                trigger="Sort"
                                closeOnInteractOutside={false}
                                body="Sort options"
                                testId={{ trigger: "inner-trigger" }}
                            />
                        }
                    />
                    <Menu
                        trigger="Outside"
                        open={outsideOpen}
                        onOpenChange={({ open }) => setOutsideOpen(open)}
                        items={[{ value: "x", label: "X" }]}
                        testId={{ trigger: "outside-trigger" }}
                    />
                    <Pressable
                        testID="open-outside"
                        onPress={() => setOutsideOpen(true)}
                    >
                        <Text>Open outside</Text>
                    </Pressable>
                </View>
            );
        }

        await render(<Harness />);
        await until(
            () =>
                byTestId("pop-trigger").getAttribute("aria-expanded") ===
                "true",
        );

        await userEvent.click(byTestId("inner-trigger"));
        await until(
            () =>
                byTestId("inner-trigger").getAttribute("aria-expanded") ===
                "true",
        );
        expect(byTestId("pop-trigger").getAttribute("aria-expanded")).toBe(
            "true",
        );

        await userEvent.click(byTestId("open-outside"));
        await until(
            () =>
                byTestId("outside-trigger").getAttribute("aria-expanded") ===
                    "true" &&
                byTestId("pop-trigger").getAttribute("aria-expanded") ===
                    "false",
        );
        expect(byTestId("pop-trigger").getAttribute("aria-expanded")).toBe(
            "false",
        );
    });

    it("requests close on a controlled Popover without overriding its open prop", async () => {
        const onControlledChange =
            vi.fn<(details: { readonly open: boolean }) => void>();
        function Harness() {
            const [controlledOpen, setControlledOpen] = useState(true);
            return (
                <View style={{ flexDirection: "row", gap: 160 }}>
                    <Popover
                        trigger="Controlled"
                        open={controlledOpen}
                        onOpenChange={onControlledChange}
                        closeOnInteractOutside={false}
                        body="Controlled body"
                        testId={{ trigger: "controlled-trigger" }}
                    />
                    <Popover
                        trigger="Uncontrolled"
                        closeOnInteractOutside={false}
                        body="Body"
                        testId={{ trigger: "uncontrolled-trigger" }}
                    />
                    <Pressable
                        testID="toggle-controlled"
                        onPress={() => setControlledOpen((v) => !v)}
                    >
                        <Text>Toggle</Text>
                    </Pressable>
                </View>
            );
        }

        await render(<Harness />);
        await settle();
        expect(
            byTestId("controlled-trigger").getAttribute("aria-expanded"),
        ).toBe("true");

        await userEvent.click(byTestId("uncontrolled-trigger"));
        await until(
            () =>
                byTestId("uncontrolled-trigger").getAttribute(
                    "aria-expanded",
                ) === "true",
        );
        expect(onControlledChange).toHaveBeenCalledWith({ open: false });
        expect(
            byTestId("controlled-trigger").getAttribute("aria-expanded"),
        ).toBe("true");
    });
});
