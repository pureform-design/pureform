import { testIds } from "@pureform/anatomy";
import type { AnyWebRegistry } from "@pureform/styling-web";
import { createSignal } from "solid-js";
import { describe, expect, it } from "vitest";

import { PureformProvider, useIcon } from ".";
import {
    displayRegistry,
    overlaysRegistry,
    ratingRegistry,
} from "./__fixtures__/registry";
import { Accordion } from "./accordion";
import { CopyButton } from "./copy-button";
import { IconPartContext } from "./icon-style";
import { Rating } from "./rating";
import { Snackbar } from "./snackbar";
import { Table } from "./table";
import { byTestId, mount, settle } from "./testing/mount";
import { createToaster, Toaster } from "./toast";

const withCssIcons = (reg: AnyWebRegistry): AnyWebRegistry => ({
    ...reg,
    cssIcons: true,
});

const cssIconsRegistry = (): AnyWebRegistry => withCssIcons(overlaysRegistry());

describe("Solid centralized icon provision", () => {
    it("renders CSS mask span when registry.cssIcons is true", async () => {
        mount(() => (
            <PureformProvider registry={cssIconsRegistry()}>
                <Snackbar
                    defaultOpen
                    supportingText="Saved"
                    closeLabel="Dismiss"
                />
            </PureformProvider>
        ));
        await settle();
        const close = byTestId(testIds.snackbar.close);
        const icon = close.querySelector<HTMLElement>("[data-pf-icon]");
        expect(icon).not.toBeNull();
        expect(icon?.style.getPropertyValue("--pf-icon")).toBe(
            "var(--pf-icon-c-snackbar--close)",
        );
        expect(close.querySelector("svg")).toBeNull();
    });

    it("supports element, component, render function, and ResolvedIcon overrides with precedence", async () => {
        mount(() => (
            <PureformProvider
                registry={cssIconsRegistry()}
                icons={{
                    close: () => <span data-testid="semantic-close">S</span>,
                }}
            >
                <Snackbar
                    defaultOpen
                    supportingText="Outer"
                    closeLabel="Dismiss"
                />
                <PureformProvider
                    icons={{
                        components: {
                            snackbar: {
                                close: {
                                    viewBox: "0 0 16 16",
                                    paths: ["M0 0L16 16"],
                                },
                            },
                        },
                    }}
                >
                    <Snackbar
                        defaultOpen
                        testId="inner"
                        supportingText="Inner"
                        closeLabel="Dismiss"
                    />
                    <Snackbar
                        defaultOpen
                        testId="prop"
                        supportingText="Prop"
                        closeLabel="Dismiss"
                        closeIcon={<span data-testid="prop-close-icon">P</span>}
                    />
                </PureformProvider>
            </PureformProvider>
        ));
        await settle();
        expect(byTestId("semantic-close").textContent).toBe("S");
        const innerClose = byTestId("inner-close");
        const svg = innerClose.querySelector("svg");
        expect(svg?.getAttribute("viewBox")).toBe("0 0 16 16");
        expect(svg?.querySelector("path")?.getAttribute("d")).toBe(
            "M0 0L16 16",
        );
        expect(byTestId("prop-close-icon").textContent).toBe("P");
    });

    it("resolves Toaster status and close icons from provider overrides", async () => {
        const toaster = createToaster();
        mount(() => (
            <PureformProvider
                registry={cssIconsRegistry()}
                icons={{
                    success: () => <span data-testid="custom-success">OK</span>,
                    close: () => <span data-testid="custom-close">X</span>,
                }}
            >
                <Toaster toaster={toaster} />
            </PureformProvider>
        ));
        toaster.success({ title: "Saved" });
        await settle();
        expect(byTestId("custom-success").textContent).toBe("OK");
        expect(byTestId("custom-close").textContent).toBe("X");
    });

    it("does not re-run icon consumers when theme switches", async () => {
        let runs = 0;
        const [theme, setTheme] = createSignal("light");
        function Probe() {
            const icon = useIcon("snackbar", "close");
            return (
                <>
                    {(() => {
                        runs += 1;
                        return icon();
                    })()}
                </>
            );
        }
        mount(() => (
            <PureformProvider registry={cssIconsRegistry()} theme={theme()}>
                <Probe />
            </PureformProvider>
        ));
        await settle();
        const before = runs;
        setTheme("dark");
        await settle();
        expect(runs).toBe(before);
    });

    it("resolves migrated Solid component icons (Accordion, CopyButton, Rating, Table)", async () => {
        mount(() => (
            <>
                <PureformProvider
                    registry={withCssIcons(displayRegistry())}
                    icons={{
                        arrowUpward: () => (
                            <span data-testid="tbl-sort">^</span>
                        ),
                        components: {
                            accordion: {
                                expand: () => (
                                    <span data-testid="acc-exp">V</span>
                                ),
                            },
                        },
                    }}
                >
                    <Accordion
                        items={[{ value: "a", title: "A", content: "Body" }]}
                    />
                    <Table
                        columns={[
                            { id: "name", header: "Name", sortable: true },
                        ]}
                        rows={[{ id: "1", name: "Ada" }]}
                    />
                </PureformProvider>
                <PureformProvider
                    registry={cssIconsRegistry()}
                    icons={{
                        copy: () => <span data-testid="cb-copy">CP</span>,
                    }}
                >
                    <CopyButton value="hello" />
                    <CopyButton
                        value="hello"
                        icon={<span data-testid="cb-prop">P</span>}
                    />
                </PureformProvider>
                <PureformProvider
                    registry={withCssIcons(ratingRegistry())}
                    icons={{
                        components: {
                            rating: {
                                star: (p) => (
                                    <span
                                        data-testid={
                                            p.filled
                                                ? "star-filled"
                                                : "star-empty"
                                        }
                                    >
                                        {p.filled ? "★" : "☆"}
                                    </span>
                                ),
                            },
                        },
                    }}
                >
                    <Rating count={2} defaultValue={1} />
                </PureformProvider>
            </>
        ));
        await settle();

        expect(byTestId("acc-exp").textContent).toBe("V");
        expect(byTestId("tbl-sort").textContent).toBe("^");
        expect(byTestId("cb-copy").textContent).toBe("CP");
        expect(byTestId("cb-prop").textContent).toBe("P");
        expect(
            document.querySelectorAll('[data-testid="star-empty"]').length,
        ).toBe(2);
        expect(
            document.querySelectorAll('[data-testid="star-filled"]').length,
        ).toBe(1);
    });

    it("gives each consumer an independent reactive instance that updates on signal changes", async () => {
        const [label, setLabel] = createSignal("X");
        mount(() => (
            <PureformProvider
                registry={cssIconsRegistry()}
                icons={{
                    close: () => (
                        <span data-testid="reactive-close">{label()}</span>
                    ),
                }}
            >
                <Snackbar
                    defaultOpen
                    testId="sb-1"
                    supportingText="First"
                    closeLabel="Dismiss"
                />
                <Snackbar
                    defaultOpen
                    testId="sb-2"
                    supportingText="Second"
                    closeLabel="Dismiss"
                />
            </PureformProvider>
        ));
        await settle();
        const first = byTestId("sb-1-close").querySelector(
            '[data-testid="reactive-close"]',
        );
        const second = byTestId("sb-2-close").querySelector(
            '[data-testid="reactive-close"]',
        );
        expect(first).not.toBeNull();
        expect(second).not.toBeNull();
        expect(first).not.toBe(second);
        expect(first?.textContent).toBe("X");
        expect(second?.textContent).toBe("X");

        setLabel("Close");
        await settle();
        expect(first?.textContent).toBe("Close");
        expect(second?.textContent).toBe("Close");
    });

    it("applies inherited IconPartContext filled state to ResolvedIcon overrides", async () => {
        const filledHost = document.createElement("span");
        filledHost.style.fontVariationSettings = "'FILL' 1";
        document.body.appendChild(filledHost);
        try {
            function Probe() {
                const icon = useIcon("snackbar", "close");
                return <span data-testid="resolved-probe">{icon()}</span>;
            }
            mount(() => (
                <PureformProvider
                    registry={cssIconsRegistry()}
                    icons={{
                        close: {
                            viewBox: "0 0 24 24",
                            paths: ["M0 0L1 1"],
                            filledPaths: ["M2 2L3 3"],
                        },
                    }}
                >
                    <IconPartContext value={() => filledHost}>
                        <Probe />
                    </IconPartContext>
                </PureformProvider>
            ));
            await settle();
            const path = byTestId("resolved-probe").querySelector("svg path");
            expect(path?.getAttribute("d")).toBe("M2 2L3 3");
        } finally {
            filledHost.remove();
        }
    });

    it("falls back to built-in SVG when a CssIconManifest omits the requested icon", async () => {
        const partialRegistry: AnyWebRegistry = {
            ...overlaysRegistry(),
            cssIcons: {
                components: { snackbar: ["close"] },
            },
        };
        mount(() => (
            <PureformProvider registry={partialRegistry}>
                <Snackbar
                    defaultOpen
                    supportingText="Saved"
                    closeLabel="Dismiss"
                />
                <CopyButton testId={{ root: "partial-copy" }} value="hello" />
            </PureformProvider>
        ));
        await settle();
        const snackbarClose = byTestId(testIds.snackbar.close);
        expect(snackbarClose.querySelector("[data-pf-icon]")).not.toBeNull();
        expect(snackbarClose.querySelector("svg")).toBeNull();

        const copyButton = byTestId("partial-copy");
        expect(copyButton.querySelector("[data-pf-icon]")).toBeNull();
        expect(copyButton.querySelector("svg")).not.toBeNull();
    });

    it("mirrors provider icon overrides under rtl when mirror is true", async () => {
        function Probe(props: { readonly id: string }) {
            const icon = useIcon("sideSheet", "back", { mirror: true });
            return <span data-testid={props.id}>{icon()}</span>;
        }
        mount(() => (
            <>
                <PureformProvider
                    registry={cssIconsRegistry()}
                    dir="rtl"
                    icons={{
                        components: {
                            sideSheet: {
                                back: () => <span>←</span>,
                            },
                        },
                    }}
                >
                    <Probe id="mirror-rtl" />
                </PureformProvider>
                <PureformProvider
                    registry={cssIconsRegistry()}
                    dir="ltr"
                    icons={{
                        components: {
                            sideSheet: {
                                back: () => <span>←</span>,
                            },
                        },
                    }}
                >
                    <Probe id="mirror-ltr" />
                </PureformProvider>
            </>
        ));
        await settle();
        const rtlWrap =
            byTestId("mirror-rtl").querySelector<HTMLElement>(
                "[data-pf-mirror]",
            );
        const ltrWrap =
            byTestId("mirror-ltr").querySelector<HTMLElement>(
                "[data-pf-mirror]",
            );
        expect(rtlWrap?.style.transform).toBe("scaleX(-1)");
        expect(ltrWrap?.style.transform).toBe("");
    });
});
