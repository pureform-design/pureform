import { testIds } from "@pureform/anatomy";
import type { AnyWebRegistry } from "@pureform/styling-web";
import { screen } from "@testing-library/react";
import { forwardRef, memo, useState } from "react";
import { describe, expect, it } from "vitest";

import { PureformProvider, useIcon } from ".";
import {
    displayRegistry,
    overlaysRegistry,
    paginatorRegistry,
    ratingRegistry,
} from "./__fixtures__/registry";
import { Accordion } from "./accordion";
import { CopyButton } from "./copy-button";
import { IconPartContext } from "./icon-style";
import { Paginator } from "./paginator";
import { Rating } from "./rating";
import { SideSheet } from "./side-sheet";
import { Snackbar } from "./snackbar";
import { Table } from "./table";
import { interact, mount, settle } from "./testing/render";
import { createToaster, Toaster } from "./toast";

const byTestId = <E extends HTMLElement = HTMLElement>(id: string): E =>
    screen.getByTestId(id) as E;

const withCssIcons = (reg: AnyWebRegistry): AnyWebRegistry => ({
    ...reg,
    cssIcons: true,
});

const cssIconsRegistry = (): AnyWebRegistry => withCssIcons(overlaysRegistry());

describe("React centralized icon provision", () => {
    it("renders CSS mask span when registry.cssIcons is true", async () => {
        mount(
            <PureformProvider registry={cssIconsRegistry()}>
                <Snackbar
                    defaultOpen
                    supportingText="Saved"
                    closeLabel="Dismiss"
                />
            </PureformProvider>,
        );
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
        mount(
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
            </PureformProvider>,
        );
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
        mount(
            <PureformProvider
                registry={cssIconsRegistry()}
                icons={{
                    success: <span data-testid="custom-success">OK</span>,
                    close: () => <span data-testid="custom-close">X</span>,
                }}
            >
                <Toaster toaster={toaster} />
            </PureformProvider>,
        );
        await interact(async () => {
            toaster.success({ title: "Saved" });
        });
        await settle();
        expect(byTestId("custom-success").textContent).toBe("OK");
        expect(byTestId("custom-close").textContent).toBe("X");
    });

    it("does not re-render icon consumers when theme switches", async () => {
        let renders = 0;
        const registry = cssIconsRegistry();
        const Probe = memo(function Probe() {
            renders += 1;
            return <>{useIcon("snackbar", "close")}</>;
        });
        let setTheme!: (next: string) => void;
        function Harness() {
            const [theme, update] = useState("light");
            setTheme = update;
            return (
                <PureformProvider registry={registry} theme={theme}>
                    <Probe />
                </PureformProvider>
            );
        }
        mount(<Harness />);
        await settle();
        const before = renders;
        await interact(async () => {
            setTheme("dark");
        });
        await settle();
        expect(renders).toBe(before);
    });

    it("updates computed mask-image under nested theme wrapper when semantic icon is overridden", async () => {
        const themeAttr = "data-theme";
        const reg: AnyWebRegistry = {
            ...cssIconsRegistry(),
            themeAttribute: themeAttr,
            themeAttributes: (name) => (name ? { [themeAttr]: name } : {}),
        };
        const style = document.createElement("style");
        style.textContent = `
            :root {
                --pf-icon-s-close: url("data:image/svg+xml,%3Csvg%3Ebase%3C/svg%3E");
                --pf-icon-c-snackbar--close: var(--pf-icon-s-close);
            }
            [${themeAttr}="compact"] {
                --pf-icon-s-close: url("data:image/svg+xml,%3Csvg%3Ecompact%3C/svg%3E");
                --pf-icon-c-snackbar--close: var(--pf-icon-s-close);
            }
            [data-pf-icon] {
                mask-image: var(--pf-icon);
            }
        `;
        document.head.appendChild(style);
        try {
            mount(
                <PureformProvider registry={reg}>
                    <Snackbar
                        defaultOpen
                        testId="base"
                        supportingText="Base"
                        closeLabel="Dismiss"
                    />
                    <PureformProvider theme="compact">
                        <Snackbar
                            defaultOpen
                            testId="themed"
                            supportingText="Compact"
                            closeLabel="Dismiss"
                        />
                    </PureformProvider>
                </PureformProvider>,
            );
            await settle();
            const baseSpan =
                byTestId("base-close").querySelector("[data-pf-icon]")!;
            const themedSpan =
                byTestId("themed-close").querySelector("[data-pf-icon]")!;
            expect(getComputedStyle(baseSpan).maskImage).toContain("base");
            expect(getComputedStyle(themedSpan).maskImage).toContain("compact");
        } finally {
            style.remove();
        }
    });

    it("resolves Accordion expand icon from CSS mask, semantic, and component overrides", async () => {
        const reg = withCssIcons(displayRegistry());
        mount(
            <PureformProvider registry={reg}>
                <Accordion
                    testId="css-acc"
                    items={[{ value: "a", title: "A", content: "Body" }]}
                />
                <PureformProvider
                    icons={{
                        expand: (
                            <span data-testid="acc-semantic-expand">E</span>
                        ),
                    }}
                >
                    <Accordion
                        testId="sem-acc"
                        items={[{ value: "a", title: "A", content: "Body" }]}
                    />
                    <PureformProvider
                        icons={{
                            components: {
                                accordion: {
                                    expand: (
                                        <span data-testid="acc-comp-expand">
                                            C
                                        </span>
                                    ),
                                },
                            },
                        }}
                    >
                        <Accordion
                            testId="comp-acc"
                            items={[
                                { value: "a", title: "A", content: "Body" },
                            ]}
                        />
                    </PureformProvider>
                </PureformProvider>
            </PureformProvider>,
        );
        await settle();
        const cssIndicator = byTestId("css-acc-indicator");
        const cssIcon =
            cssIndicator.querySelector<HTMLElement>("[data-pf-icon]");
        expect(cssIcon?.style.getPropertyValue("--pf-icon")).toBe(
            "var(--pf-icon-c-accordion--expand)",
        );
        expect(byTestId("acc-semantic-expand").textContent).toBe("E");
        expect(byTestId("acc-comp-expand").textContent).toBe("C");
    });

    it("resolves Paginator directional icons via CSS masks, semantic keys, and component overrides", async () => {
        const reg = withCssIcons(paginatorRegistry());
        mount(
            <PureformProvider registry={reg}>
                <Paginator
                    testId="css-pg"
                    count={100}
                    pageSize={10}
                    showFirstLastButtons
                />
                <PureformProvider
                    icons={{
                        firstPage: <span data-testid="pg-first">F</span>,
                        chevronStart: <span data-testid="pg-prev">P</span>,
                        chevronEnd: <span data-testid="pg-next">N</span>,
                        lastPage: <span data-testid="pg-last">L</span>,
                        components: {
                            paginator: {
                                prev: (
                                    <span data-testid="pg-comp-prev">CP</span>
                                ),
                            },
                        },
                    }}
                >
                    <Paginator
                        testId="ovr-pg"
                        count={100}
                        pageSize={10}
                        showFirstLastButtons
                    />
                </PureformProvider>
            </PureformProvider>,
        );
        await settle();
        const cssPrev = byTestId(
            "css-pg-prev-trigger",
        ).querySelector<HTMLElement>("[data-pf-icon]");
        expect(cssPrev?.style.getPropertyValue("--pf-icon")).toBe(
            "var(--pf-icon-c-paginator--prev, var(--pf-icon-s-chevron-start))",
        );
        expect(byTestId("pg-first").textContent).toBe("F");
        expect(byTestId("pg-comp-prev").textContent).toBe("CP");
        expect(screen.queryByTestId("pg-prev")).toBeNull();
        expect(byTestId("pg-next").textContent).toBe("N");
        expect(byTestId("pg-last").textContent).toBe("L");
    });

    it("resolves CopyButton icons via semantic overrides and respects instance props", async () => {
        mount(
            <PureformProvider
                registry={cssIconsRegistry()}
                icons={{
                    copy: <span data-testid="cb-sem-copy">Copy</span>,
                    check: <span data-testid="cb-sem-check">Done</span>,
                }}
            >
                <CopyButton value="hello" />
                <CopyButton
                    value="hello"
                    icon={<span data-testid="cb-prop-copy">Prop</span>}
                />
            </PureformProvider>,
        );
        await settle();
        expect(byTestId("cb-sem-copy").textContent).toBe("Copy");
        expect(byTestId("cb-prop-copy").textContent).toBe("Prop");
    });

    it("passes filled state to Rating star icon override and respects instance icon prop", async () => {
        const reg = withCssIcons(ratingRegistry());
        mount(
            <PureformProvider
                registry={reg}
                icons={{
                    components: {
                        rating: {
                            star: ({ filled }) => (
                                <span
                                    data-testid={
                                        filled ? "star-filled" : "star-empty"
                                    }
                                >
                                    {filled ? "★" : "☆"}
                                </span>
                            ),
                        },
                    },
                }}
            >
                <Rating count={2} defaultValue={1} />
                <Rating
                    count={1}
                    defaultValue={1}
                    icon={<span data-testid="rating-prop-icon">♦</span>}
                />
            </PureformProvider>,
        );
        await settle();
        expect(screen.getAllByTestId("star-empty").length).toBe(2);
        expect(screen.getAllByTestId("star-filled").length).toBe(1);
        expect(screen.getAllByTestId("rating-prop-icon").length).toBe(2);
    });

    it("resolves SideSheet and Table icons via provider overrides, CSS masks, and instance props", async () => {
        mount(
            <>
                <PureformProvider registry={withCssIcons(displayRegistry())}>
                    <Table
                        testId="css-tbl"
                        columns={[
                            { id: "name", header: "Name", sortable: true },
                        ]}
                        rows={[{ id: "1", name: "Ada" }]}
                    />
                    <PureformProvider
                        icons={{
                            arrowUpward: <span data-testid="tbl-sort">↑</span>,
                        }}
                    >
                        <Table
                            testId="ovr-tbl"
                            columns={[
                                { id: "name", header: "Name", sortable: true },
                            ]}
                            rows={[{ id: "1", name: "Ada" }]}
                        />
                    </PureformProvider>
                </PureformProvider>
                <PureformProvider
                    registry={cssIconsRegistry()}
                    icons={{
                        components: {
                            sideSheet: {
                                back: <span data-testid="ss-back">B</span>,
                                close: <span data-testid="ss-close">X</span>,
                            },
                        },
                    }}
                >
                    <SideSheet
                        defaultOpen
                        testId="ovr-ss"
                        headline="Details"
                        onBack={() => {}}
                    />
                    <SideSheet
                        defaultOpen
                        testId="prop-ss"
                        headline="Prop"
                        onBack={() => {}}
                        backIcon={<span data-testid="ss-prop-back">PB</span>}
                        closeIcon={<span data-testid="ss-prop-close">PX</span>}
                    />
                </PureformProvider>
            </>,
        );
        await settle();
        const cssSort = byTestId(
            "css-tbl-sort-indicator",
        ).querySelector<HTMLElement>("[data-pf-icon]");
        expect(cssSort?.style.getPropertyValue("--pf-icon")).toBe(
            "var(--pf-icon-c-data-table--sort-asc, var(--pf-icon-s-arrow-upward))",
        );
        expect(byTestId("tbl-sort").textContent).toBe("↑");
        expect(byTestId("ss-back").textContent).toBe("B");
        expect(byTestId("ss-close").textContent).toBe("X");
        expect(byTestId("ss-prop-back").textContent).toBe("PB");
        expect(byTestId("ss-prop-close").textContent).toBe("PX");
    });

    it("renders memo() and forwardRef() icon overrides as components", async () => {
        const MemoIcon = memo(function MemoIcon({
            size,
        }: {
            readonly size?: number | undefined;
        }) {
            return <span data-testid="memo-icon">{size ?? "auto"}</span>;
        });
        const ForwardIcon = forwardRef<
            HTMLSpanElement,
            { readonly color?: string | undefined }
        >(function ForwardIcon({ color }, ref) {
            return (
                <span ref={ref} data-testid="forward-icon">
                    {color ?? "default"}
                </span>
            );
        });
        mount(
            <PureformProvider
                registry={cssIconsRegistry()}
                icons={{
                    close: MemoIcon,
                    copy: ForwardIcon,
                }}
            >
                <Snackbar
                    defaultOpen
                    supportingText="Saved"
                    closeLabel="Dismiss"
                />
                <CopyButton value="hello" />
            </PureformProvider>,
        );
        await settle();
        expect(byTestId("memo-icon").textContent).toBe("auto");
        expect(byTestId("forward-icon").textContent).not.toBe("");
    });

    it("applies inherited IconPartContext filled state to ResolvedIcon overrides", async () => {
        const filledHost = document.createElement("span");
        filledHost.style.fontVariationSettings = "'FILL' 1";
        document.body.appendChild(filledHost);
        try {
            function Probe() {
                const icon = useIcon("snackbar", "close");
                return <span data-testid="resolved-probe">{icon}</span>;
            }
            mount(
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
                    <IconPartContext.Provider value={filledHost}>
                        <Probe />
                    </IconPartContext.Provider>
                </PureformProvider>,
            );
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
        mount(
            <PureformProvider registry={partialRegistry}>
                <Snackbar
                    defaultOpen
                    supportingText="Saved"
                    closeLabel="Dismiss"
                />
                <CopyButton testId={{ root: "partial-copy" }} value="hello" />
            </PureformProvider>,
        );
        await settle();
        const snackbarClose = byTestId(testIds.snackbar.close);
        expect(snackbarClose.querySelector("[data-pf-icon]")).not.toBeNull();
        expect(snackbarClose.querySelector("svg")).toBeNull();

        const copyButton = byTestId("partial-copy");
        expect(copyButton.querySelector("[data-pf-icon]")).toBeNull();
        expect(copyButton.querySelector("svg")).not.toBeNull();
    });

    it("mirrors provider icon overrides under rtl when mirror is true", async () => {
        function Probe({ id }: { readonly id: string }) {
            const icon = useIcon("sideSheet", "back", { mirror: true });
            return <span data-testid={id}>{icon}</span>;
        }
        mount(
            <>
                <PureformProvider
                    registry={cssIconsRegistry()}
                    dir="rtl"
                    icons={{
                        components: {
                            sideSheet: {
                                back: <span>←</span>,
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
                                back: <span>←</span>,
                            },
                        },
                    }}
                >
                    <Probe id="mirror-ltr" />
                </PureformProvider>
            </>,
        );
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
