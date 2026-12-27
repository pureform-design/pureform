import { screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";

import type { ChangeDetails } from ".";
import { PureformProvider } from ".";
import { overlaysRegistry, textInputsRegistry } from "./__fixtures__/registry";
import { Autocomplete } from "./autocomplete";
import { FabMenu } from "./fab-menu";
import { Menu } from "./menu";
import { Popover } from "./popover";
import { Select } from "./select";
import { mount, settle } from "./testing/render";

const byTestId = <E extends HTMLElement = HTMLElement>(id: string): E =>
    screen.getByTestId(id) as E;

const withOverlays = (view: ReactNode) =>
    mount(
        <PureformProvider registry={overlaysRegistry()}>
            {view}
        </PureformProvider>,
    );

const withInputs = (view: ReactNode) =>
    mount(
        <PureformProvider registry={textInputsRegistry()}>
            {view}
        </PureformProvider>,
    );

describe("Exclusive dropdowns (React)", () => {
    it("closes the first uncontrolled dropdown when two mount with defaultOpen", async () => {
        withOverlays(
            <>
                <Menu
                    trigger="First"
                    defaultOpen
                    items={[{ value: "a", label: "A" }]}
                    testId={{ positioner: "menu-1-pos" }}
                />
                <Menu
                    trigger="Second"
                    defaultOpen
                    items={[{ value: "b", label: "B" }]}
                    testId={{ positioner: "menu-2-pos" }}
                />
            </>,
        );
        await settle();
        expect(byTestId("menu-1-pos").hidden).toBe(true);
        expect(byTestId("menu-2-pos").hidden).toBe(false);
    });

    it("closes an open Popover (even with closeOnInteractOutside={false}) when a FabMenu opens", async () => {
        withOverlays(
            <div style={{ display: "flex", gap: 160 }}>
                <Popover
                    trigger="Filters"
                    defaultOpen
                    closeOnInteractOutside={false}
                    body="Filter controls"
                    testId={{ positioner: "pop-pos" }}
                />
                <FabMenu
                    fabLabel="Create"
                    items={[{ value: "note", label: "Note" }]}
                    testId={{
                        closeTrigger: "fab-trigger",
                        list: "fab-list",
                    }}
                />
            </div>,
        );
        await settle();
        expect(byTestId("pop-pos").hidden).toBe(false);

        await userEvent.click(byTestId("fab-trigger"));
        await settle();
        expect(byTestId("pop-pos").hidden).toBe(true);
        expect(byTestId("fab-list").hidden).toBe(false);
    });

    it("closes an open Select when an Autocomplete opens", async () => {
        withInputs(
            <>
                <Select
                    label="Fruit"
                    defaultOpen
                    items={[{ value: "apple", label: "Apple" }]}
                    menuProps={{ testId: { positioner: "select-pos" } }}
                />
                <Autocomplete
                    label="City"
                    items={[{ value: "paris", label: "Paris" }]}
                    testId={{ trailingIcon: "auto-trigger" }}
                    menuProps={{ testId: { positioner: "auto-pos" } }}
                />
            </>,
        );
        await settle();
        expect(byTestId("select-pos").hidden).toBe(false);

        await userEvent.click(byTestId("auto-trigger"));
        await settle();
        expect(byTestId("select-pos").hidden).toBe(true);
        expect(byTestId("auto-pos").hidden).toBe(false);
    });

    it("keeps a Popover open when a nested Menu opens inside it, and closes sibling Menus inside it", async () => {
        withOverlays(
            <div style={{ display: "flex", gap: 240 }}>
                <Popover
                    trigger="Filters"
                    defaultOpen
                    closeOnInteractOutside={false}
                    testId={{ positioner: "pop-pos" }}
                    body={
                        <div style={{ display: "flex", gap: 120 }}>
                            <Menu
                                trigger="Sort"
                                items={[{ value: "asc", label: "Ascending" }]}
                                testId={{
                                    trigger: "inner-1-trigger",
                                    positioner: "inner-1-pos",
                                }}
                            />
                            <Menu
                                trigger="Group"
                                items={[{ value: "date", label: "Date" }]}
                                testId={{
                                    trigger: "inner-2-trigger",
                                    positioner: "inner-2-pos",
                                }}
                            />
                        </div>
                    }
                />
                <Menu
                    trigger="Outside"
                    items={[{ value: "x", label: "X" }]}
                    testId={{
                        trigger: "outside-trigger",
                        positioner: "outside-pos",
                    }}
                />
            </div>,
        );
        await settle();
        expect(byTestId("pop-pos").hidden).toBe(false);

        await userEvent.click(byTestId("inner-1-trigger"));
        await settle();
        expect(byTestId("pop-pos").hidden).toBe(false);
        expect(byTestId("inner-1-pos").hidden).toBe(false);

        await userEvent.click(byTestId("inner-2-trigger"));
        await settle();
        expect(byTestId("pop-pos").hidden).toBe(false);
        expect(byTestId("inner-1-pos").hidden).toBe(true);
        expect(byTestId("inner-2-pos").hidden).toBe(false);

        await userEvent.click(byTestId("outside-trigger"));
        await settle();
        expect(byTestId("outside-pos").hidden).toBe(false);
        expect(byTestId("inner-2-pos").hidden).toBe(true);
        expect(byTestId("pop-pos").hidden).toBe(true);
    });

    it("requests close on a controlled dropdown without overriding its open prop, and closes uncontrolled siblings when controlled opens", async () => {
        const onControlledChange =
            vi.fn<(details: ChangeDetails<"open", boolean>) => void>();
        function Harness() {
            const [controlledOpen, setControlledOpen] = useState(true);
            return (
                <>
                    <Menu
                        trigger="Controlled"
                        open={controlledOpen}
                        onOpenChange={onControlledChange}
                        items={[{ value: "a", label: "A" }]}
                        testId={{ positioner: "controlled-pos" }}
                    />
                    <Menu
                        trigger="Uncontrolled"
                        items={[{ value: "b", label: "B" }]}
                        testId={{
                            trigger: "uncontrolled-trigger",
                            positioner: "uncontrolled-pos",
                        }}
                    />
                    <button
                        type="button"
                        data-testid="reopen-controlled"
                        onClick={() => setControlledOpen((v) => !v)}
                    >
                        Toggle
                    </button>
                </>
            );
        }

        withOverlays(<Harness />);
        await settle();
        expect(byTestId("controlled-pos").hidden).toBe(false);

        // Opening the uncontrolled menu requests close on the controlled one, but does not override it.
        await userEvent.click(byTestId("uncontrolled-trigger"));
        await settle();
        expect(onControlledChange).toHaveBeenCalledWith({ open: false });
        expect(byTestId("controlled-pos").hidden).toBe(false);
        expect(byTestId("uncontrolled-pos").hidden).toBe(false);

        // Toggling the controlled menu off then back on closes the uncontrolled sibling.
        await userEvent.click(byTestId("reopen-controlled"));
        await settle();
        await userEvent.click(byTestId("reopen-controlled"));
        await settle();
        expect(byTestId("controlled-pos").hidden).toBe(false);
        expect(byTestId("uncontrolled-pos").hidden).toBe(true);
    });
});
