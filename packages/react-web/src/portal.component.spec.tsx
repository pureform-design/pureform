import { compositeTestIds } from "@pureform/anatomy";
import { createWebRegistry } from "@pureform/styling-web";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { Portal, PureformProvider } from ".";
import { button, overlaysRegistry } from "./__fixtures__/registry";
import { Dialog } from "./dialog";
import { RichTooltip } from "./rich-tooltip";
import { interact, mount, settle, until } from "./testing/render";
import { Tooltip } from "./tooltip";

const byTestId = (id: string): HTMLElement => {
    const el = document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
    if (!el) throw new Error(`no element with data-testid="${id}"`);
    return el;
};

describe("Portal", () => {
    it("mounts children into document.body by default and preserves provider attributes and overrides", async () => {
        const host = mount(
            <PureformProvider
                registry={createWebRegistry(
                    { button },
                    { themeAttribute: "data-theme" },
                )}
                dir="rtl"
                motion="reduce"
                theme="dark"
                overrides={{ "colors.primary": "rgb(0, 106, 96)" }}
            >
                <div data-testid="inside">
                    <Portal>
                        <div data-testid="portalled">Hello</div>
                    </Portal>
                </div>
            </PureformProvider>,
        );
        await settle();

        const portalled = byTestId("portalled");
        expect(host.contains(portalled)).toBe(false);
        expect(document.body.contains(portalled)).toBe(true);

        const wrapper = portalled.parentElement!;
        expect(wrapper.hasAttribute("data-pf-portal")).toBe(true);
        expect(wrapper.style.display).toBe("contents");
        expect(wrapper.getAttribute("dir")).toBe("rtl");
        expect(wrapper.getAttribute("data-pf-motion")).toBe("reduce");
        expect(wrapper.getAttribute("data-theme")).toBe("dark");
        expect(wrapper.style.getPropertyValue("--colors-primary")).toBe(
            "rgb(0, 106, 96)",
        );
    });

    it("mounts into a custom container when given", async () => {
        const custom = document.createElement("div");
        document.body.append(custom);
        try {
            mount(
                <PureformProvider>
                    <Portal container={custom}>
                        <div data-testid="custom-portalled">Custom</div>
                    </Portal>
                </PureformProvider>,
            );
            await settle();

            expect(custom.contains(byTestId("custom-portalled"))).toBe(true);
        } finally {
            custom.remove();
        }
    });

    it("renders children inline when disabled", async () => {
        const host = mount(
            <PureformProvider>
                <div data-testid="inline-parent">
                    <Portal disabled>
                        <div data-testid="inline-child">Inline</div>
                    </Portal>
                </div>
            </PureformProvider>,
        );
        await settle();

        const child = byTestId("inline-child");
        expect(host.contains(child)).toBe(true);
        expect(child.parentElement).toBe(byTestId("inline-parent"));
    });

    it("lets ready-made overlays opt out via portalled={false} or target a portalContainer", async () => {
        const custom = document.createElement("div");
        document.body.append(custom);
        try {
            mount(
                <PureformProvider registry={overlaysRegistry()}>
                    <Tooltip
                        trigger="Inline"
                        supportingText="Inline tip"
                        portalled={false}
                        testId="inline-tip"
                    />
                    <Tooltip
                        trigger="Custom"
                        supportingText="Custom tip"
                        portalContainer={custom}
                        testId="custom-tip"
                    />
                </PureformProvider>,
            );
            await settle();

            const inlineRoot = byTestId("inline-tip-root");
            const inlineContent = byTestId("inline-tip-content");
            expect(inlineRoot.contains(inlineContent)).toBe(true);
            expect(inlineContent.closest("[data-pf-portal]")).toBeNull();

            const customRoot = byTestId("custom-tip-root");
            const customContent = byTestId("custom-tip-content");
            expect(customRoot.contains(customContent)).toBe(false);
            expect(custom.contains(customContent)).toBe(true);
        } finally {
            custom.remove();
        }
    });

    it("routes Tab from trigger into portalled RichTooltip actions and Shift+Tab back", async () => {
        mount(
            <PureformProvider registry={overlaysRegistry()}>
                <RichTooltip
                    trigger="Info"
                    subhead="Details"
                    supportingText="More info."
                    actions={
                        <button type="button" data-testid="tip-action">
                            Learn more
                        </button>
                    }
                    openDelay={0}
                />
            </PureformProvider>,
        );
        await settle();

        const trigger = byTestId(compositeTestIds.richTooltip.trigger);
        await interact(async () => trigger.focus());
        await until(() =>
            expect(
                byTestId(compositeTestIds.richTooltip.positioner).hidden,
            ).toBe(false),
        );

        await interact(() => userEvent.keyboard("{Tab}"));
        expect(document.activeElement).toBe(byTestId("tip-action"));

        await interact(() => userEvent.keyboard("{Shift>}{Tab}{/Shift}"));
        expect(document.activeElement).toBe(trigger);
    });

    it("mounts into the nearest fixed [data-pf-portal-host] and ignores non-fixed hosts", async () => {
        mount(
            <PureformProvider>
                <div
                    data-testid="fixed-host"
                    data-pf-portal-host=""
                    style={{ position: "fixed" }}
                >
                    <Portal>
                        <div data-testid="nested-fixed">Inside modal</div>
                    </Portal>
                </div>
                <div
                    data-testid="static-host"
                    data-pf-portal-host=""
                    style={{ position: "static" }}
                >
                    <Portal>
                        <div data-testid="nested-static">Inside coplanar</div>
                    </Portal>
                </div>
                <div
                    data-testid="outer-fixed-host"
                    data-pf-portal-host=""
                    style={{ position: "fixed" }}
                >
                    <div
                        data-testid="inner-static-host"
                        data-pf-portal-host=""
                        style={{ position: "static" }}
                    >
                        <Portal>
                            <div data-testid="nested-ancestor-fixed">
                                Escaped inner static host
                            </div>
                        </Portal>
                    </div>
                </div>
            </PureformProvider>,
        );
        await settle();

        expect(byTestId("fixed-host").contains(byTestId("nested-fixed"))).toBe(
            true,
        );
        expect(
            byTestId("static-host").contains(byTestId("nested-static")),
        ).toBe(false);
        expect(document.body.contains(byTestId("nested-static"))).toBe(true);
        expect(
            byTestId("inner-static-host").contains(
                byTestId("nested-ancestor-fixed"),
            ),
        ).toBe(false);
        expect(
            byTestId("outer-fixed-host").contains(
                byTestId("nested-ancestor-fixed"),
            ),
        ).toBe(true);
    });

    it("keeps focus on controls inside a nested portal mounted in a modal Dialog", async () => {
        mount(
            <PureformProvider registry={overlaysRegistry()}>
                <Dialog
                    defaultOpen
                    headline="Modal"
                    style={{ positioner: { position: "fixed" } }}
                    body={
                        <Portal>
                            <button type="button" data-testid="nested-control">
                                Nested action
                            </button>
                        </Portal>
                    }
                    actions={<button type="button">Close</button>}
                />
            </PureformProvider>,
        );
        await settle();

        const positioner = byTestId(compositeTestIds.dialog.positioner);
        const nestedButton = byTestId("nested-control");
        expect(positioner.contains(nestedButton)).toBe(true);
        await until(() =>
            byTestId(compositeTestIds.dialog.content).contains(
                document.activeElement,
            ),
        );
        await interact(async () => nestedButton.focus());
        expect(document.activeElement).toBe(nestedButton);
    });

    it("refreshes modal isolation when an open Dialog moves between portal containers", async () => {
        const containerA = document.createElement("div");
        const containerB = document.createElement("div");
        document.body.append(containerA, containerB);
        try {
            let moveToB!: () => void;
            function Harness() {
                const [container, setContainer] =
                    useState<HTMLElement>(containerA);
                moveToB = () => setContainer(containerB);
                return (
                    <PureformProvider registry={overlaysRegistry()}>
                        <Dialog
                            defaultOpen
                            headline="Relocating"
                            portalContainer={container}
                            body={<button type="button">Inside</button>}
                        />
                    </PureformProvider>
                );
            }
            mount(<Harness />);
            await settle();

            const dialog = byTestId(compositeTestIds.dialog.content);
            expect(containerA.contains(dialog)).toBe(true);
            expect(containerA.getAttribute("aria-hidden")).toBeNull();
            expect(containerB.getAttribute("aria-hidden")).toBe("true");

            await interact(async () => moveToB());
            await settle();

            const movedDialog = byTestId(compositeTestIds.dialog.content);
            expect(containerB.contains(movedDialog)).toBe(true);
            expect(containerB.getAttribute("aria-hidden")).toBeNull();
            expect(containerB.hasAttribute("inert")).toBe(false);
            expect(movedDialog.getAttribute("data-state")).toBe("open");
            expect(containerA.getAttribute("aria-hidden")).toBe("true");
        } finally {
            containerA.remove();
            containerB.remove();
        }
    });
});
