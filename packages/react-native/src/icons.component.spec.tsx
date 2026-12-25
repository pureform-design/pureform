import { testIds } from "@pureform/anatomy";
import type { AnyRegistry } from "@pureform/binding-core";
import type { NativeIconTable } from "@pureform/styling";
import { forwardRef, memo } from "react";
import { Text } from "react-native";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { PureformProvider, useIcon } from ".";
import { Accordion } from "./accordion";
import { CopyButton } from "./copy-button";
import { animatedSvg } from "./engines/svg";
import { IconSlot } from "./icon-style";
import { Rating } from "./rating";
import { Snackbar } from "./snackbar";
import { Table } from "./table";
import { presetRegistry } from "./testing/registry";
import type { TestRegistry } from "./testing/registry";
import { byTestId, mount, settle } from "./testing/render";
import { createToaster, Toaster } from "./toast";

let baseRegistry: TestRegistry;

beforeAll(async () => {
    baseRegistry = await presetRegistry([
        "snackbar",
        "toast",
        "ripple",
        "accordion",
        "iconButton",
        "rating",
        "dataTable",
    ]);
});

const withIcons = (
    icons: Readonly<Record<string, NativeIconTable>>,
): AnyRegistry => ({
    ...baseRegistry,
    icons,
});

const SAMPLE_ICONS: Readonly<Record<string, NativeIconTable>> = {
    base: {
        semantic: {
            close: {
                viewBox: "0 0 24 24",
                paths: ["M1 1L23 23"],
                fallback: "✕",
            },
            noFallback: {
                viewBox: "0 0 24 24",
                paths: ["M0 0L10 10"],
            },
        },
        components: {
            snackbar: {
                close: {
                    viewBox: "0 0 24 24",
                    paths: ["M1 1L23 23"],
                    fallback: "✕",
                },
            },
            toast: {
                close: {
                    viewBox: "0 0 24 24",
                    paths: ["M1 1L23 23"],
                    fallback: "✕",
                },
                success: {
                    viewBox: "0 0 24 24",
                    paths: ["M5 13L9 17L19 7"],
                    fallback: "✓",
                },
            },
        },
    },
    compact: {
        semantic: {
            close: {
                viewBox: "0 0 16 16",
                paths: ["M2 2L14 14"],
                fallback: "x",
            },
        },
        components: {
            snackbar: {
                close: {
                    viewBox: "0 0 16 16",
                    paths: ["M2 2L14 14"],
                    fallback: "x",
                },
            },
        },
    },
};

describe("React Native centralized icon provision", () => {
    it("renders text fallback glyph under non-SVG engine and switches on theme", async () => {
        const reg = withIcons(SAMPLE_ICONS);
        function ThemeProbe() {
            return (
                <Text testID="themed-close">
                    {useIcon("snackbar", "close")}
                </Text>
            );
        }
        await mount(
            <PureformProvider registry={reg}>
                <Snackbar supportingText="Saved" closeLabel="Dismiss" />
                <PureformProvider theme="compact">
                    <ThemeProbe />
                </PureformProvider>
            </PureformProvider>,
        );
        await settle();
        expect(byTestId(testIds.snackbar.close).textContent).toBe("✕");
        expect(byTestId("themed-close").textContent).toBe("x");
    });

    it("renders vector SVG via react-native-svg under animatedSvg engine", async () => {
        const reg = withIcons(SAMPLE_ICONS);
        await mount(
            <PureformProvider registry={reg} engine={animatedSvg}>
                <Snackbar supportingText="Saved" closeLabel="Dismiss" />
            </PureformProvider>,
        );
        await settle();
        const close = byTestId(testIds.snackbar.close);
        const svg = close.querySelector("svg");
        expect(svg).not.toBeNull();
        expect(svg?.querySelector("path")?.getAttribute("d")).toBe(
            "M1 1L23 23",
        );
    });

    it("returns null and warns once in dev when a non-SVG engine resolves an icon without fallback", async () => {
        const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
        function Probe() {
            return (
                <Text testID="probe">
                    {useIcon("snackbar", "noFallback" as never)}
                </Text>
            );
        }
        await mount(
            <PureformProvider registry={withIcons(SAMPLE_ICONS)}>
                <Probe />
            </PureformProvider>,
        );
        await settle();
        expect(byTestId("probe").textContent).toBe("");
        expect(warn).toHaveBeenCalledWith(
            expect.stringContaining(
                'icon "snackbar.noFallback" has no text fallback',
            ),
        );
        warn.mockRestore();
    });

    it("supports runtime provider overrides, nesting, and instance prop precedence", async () => {
        const reg = withIcons(SAMPLE_ICONS);
        await mount(
            <PureformProvider
                registry={reg}
                icons={{
                    close: () => <Text testID="semantic-close">S</Text>,
                }}
            >
                <Snackbar supportingText="Outer" closeLabel="Dismiss" />
                <PureformProvider
                    icons={{
                        components: {
                            snackbar: {
                                close: <Text testID="cmp-close">C</Text>,
                            },
                        },
                    }}
                >
                    <Snackbar
                        testId="inner"
                        supportingText="Inner"
                        closeLabel="Dismiss"
                    />
                    <Snackbar
                        testId="prop"
                        supportingText="Prop"
                        closeLabel="Dismiss"
                        closeIcon={<Text testID="prop-close-icon">P</Text>}
                    />
                </PureformProvider>
            </PureformProvider>,
        );
        await settle();
        expect(byTestId("semantic-close").textContent).toBe("S");
        expect(byTestId("cmp-close").textContent).toBe("C");
        expect(byTestId("prop-close-icon").textContent).toBe("P");
    });

    it("passes IconSlot color/size into Snackbar and Toaster icons and renders Toast icons under SVG and non-SVG engines", async () => {
        const reg = withIcons(SAMPLE_ICONS);
        let receivedColor: string | undefined;
        const toaster = createToaster();
        toaster.success({ title: "Done" });

        await mount(
            <PureformProvider
                registry={reg}
                engine={animatedSvg}
                icons={{
                    components: {
                        snackbar: {
                            close: ({ color }) => {
                                receivedColor = color;
                                return <Text testID="styled-close">X</Text>;
                            },
                        },
                    },
                }}
            >
                <Snackbar supportingText="Saved" closeLabel="Dismiss" />
                <Toaster toaster={toaster} />
            </PureformProvider>,
        );
        await settle();

        expect(receivedColor).toBeDefined();
        expect(receivedColor).not.toBe("currentColor");

        const toastIcon = byTestId(testIds.toast.icon);
        const toastSvg = toastIcon.querySelector("svg");
        expect(toastSvg).not.toBeNull();
        expect(toastSvg?.querySelector("path")?.getAttribute("d")).toBe(
            "M5 13L9 17L19 7",
        );

        const toastClose = byTestId(testIds.toast.closeTrigger);
        const closeSvg = toastClose.querySelector("svg");
        expect(closeSvg).not.toBeNull();
        expect(closeSvg?.querySelector("path")?.getAttribute("d")).toBe(
            "M1 1L23 23",
        );
    });

    it("resolves migrated component icons (Accordion, CopyButton, Rating, Table) with overrides and prop precedence", async () => {
        const reg = withIcons({
            base: {
                semantic: {
                    copy: {
                        viewBox: "0 0 24 24",
                        paths: ["M4 4H20V20H4Z"],
                        fallback: "CP",
                    },
                },
                components: {
                    ...SAMPLE_ICONS.base!.components,
                    dataTable: {
                        sortAsc: {
                            viewBox: "0 0 24 24",
                            paths: ["M12 4L4 20H20Z"],
                            fallback: "^",
                        },
                    },
                },
            },
        });
        await mount(
            <PureformProvider
                registry={reg}
                icons={{
                    components: {
                        accordion: {
                            expand: <Text testID="acc-exp">V</Text>,
                        },
                        rating: {
                            star: <Text testID="rating-star">*</Text>,
                        },
                    },
                }}
            >
                <Accordion
                    items={[{ value: "one", title: "First", content: "Body" }]}
                />
                <CopyButton testId={{ root: "copy" }} value="hello" />
                <Rating testId="rating" count={1} defaultValue={0} />
                <Rating
                    testId="rating-prop"
                    count={1}
                    defaultValue={0}
                    icon={<Text testID="rating-prop-star">P</Text>}
                />
                <Table
                    columns={[{ id: "name", header: "Name", sortable: true }]}
                    rows={[{ id: "1", name: "Alpha" }]}
                />
            </PureformProvider>,
        );
        await settle();

        expect(byTestId("acc-exp").textContent).toBe("V");
        expect(byTestId("copy").textContent).toBe("CP");
        expect(byTestId("rating-star").textContent).toBe("*");
        expect(byTestId("rating-prop-star").textContent).toBe("P");
        expect(byTestId(testIds.dataTable.sortIndicator).textContent).toBe("^");
    });

    it("inherits IconSlot style when useIcon() is called in a parent outside IconSlot", async () => {
        let receivedProps:
            | {
                  size?: number | undefined;
                  color?: string | undefined;
                  filled?: boolean | undefined;
              }
            | undefined;

        function ParentCaller() {
            const overrideIcon = useIcon("snackbar", "close");
            const buildTimeIcon = useIcon("toast", "close");
            return (
                <>
                    <IconSlot
                        style={{ fontSize: 20, color: "#abcdef" }}
                        iconFill={1}
                        motion={undefined}
                    >
                        {overrideIcon}
                    </IconSlot>
                    <IconSlot
                        style={{ fontSize: 18, color: "#123456" }}
                        iconFill={1}
                        motion={undefined}
                    >
                        {buildTimeIcon}
                    </IconSlot>
                </>
            );
        }

        const reg = withIcons({
            base: {
                semantic: {},
                components: {
                    toast: {
                        close: {
                            viewBox: "0 0 24 24",
                            paths: ["M0 0L1 1"],
                            filledPaths: ["M2 2L3 3"],
                            fallback: "X",
                        },
                    },
                },
            },
        });

        await mount(
            <PureformProvider
                registry={reg}
                engine={animatedSvg}
                icons={{
                    components: {
                        snackbar: {
                            close: (props) => {
                                receivedProps = {
                                    size: props.size,
                                    color: props.color,
                                    filled: props.filled,
                                };
                                return <Text testID="slot-fn">FN</Text>;
                            },
                        },
                    },
                }}
            >
                <ParentCaller />
            </PureformProvider>,
        );
        await settle();

        expect(byTestId("slot-fn").textContent).toBe("FN");
        expect(receivedProps).toEqual({
            size: 20,
            color: "#abcdef",
            filled: true,
        });
        const svg = document.querySelector("svg");
        expect(svg).not.toBeNull();
        expect(svg?.getAttribute("width")).toBe("18");
        expect(svg?.getAttribute("height")).toBe("18");
        const path = svg?.querySelector("path");
        expect(path?.getAttribute("d")).toBe("M2 2L3 3");
        expect(path?.getAttribute("fill")).toBe("#123456");
    });

    it("renders memo() and forwardRef() icon overrides as components", async () => {
        const MemoIcon = memo(function MemoIcon({
            size,
        }: {
            readonly size?: number | undefined;
        }) {
            return <Text testID="memo-icon">{size ?? "auto"}</Text>;
        });
        const ForwardIcon = forwardRef<
            never,
            { readonly color?: string | undefined }
        >(function ForwardIcon({ color }) {
            return <Text testID="forward-icon">{color ?? "default"}</Text>;
        });
        await mount(
            <PureformProvider
                registry={withIcons(SAMPLE_ICONS)}
                icons={{
                    close: MemoIcon,
                    copy: ForwardIcon,
                }}
            >
                <Snackbar supportingText="Saved" closeLabel="Dismiss" />
                <CopyButton value="hello" />
            </PureformProvider>,
        );
        await settle();
        expect(byTestId("memo-icon")).toBeDefined();
        expect(byTestId("forward-icon")).toBeDefined();
    });

    it("preserves explicit Snackbar closeIcon={false} without falling back to default icon", async () => {
        await mount(
            <PureformProvider registry={withIcons(SAMPLE_ICONS)}>
                <Snackbar
                    testId="no-icon"
                    supportingText="Saved"
                    closeLabel="Dismiss"
                    closeIcon={false}
                />
            </PureformProvider>,
        );
        await settle();
        expect(byTestId("no-icon-close").textContent).toBe("");
    });

    it("forwards effective Toaster style.icon overrides into the status icon", async () => {
        const toaster = createToaster();
        toaster.success({ title: "Done" });
        let receivedColor: string | undefined;
        let receivedSize: number | undefined;
        await mount(
            <PureformProvider
                registry={withIcons(SAMPLE_ICONS)}
                icons={{
                    success: ({ color, size }) => {
                        receivedColor = color;
                        receivedSize = size;
                        return <Text testID="styled-toast-icon">OK</Text>;
                    },
                }}
            >
                <Toaster
                    toaster={toaster}
                    style={{ icon: { color: "#ff00aa", fontSize: 22 } }}
                />
            </PureformProvider>,
        );
        await settle();
        expect(byTestId("styled-toast-icon").textContent).toBe("OK");
        expect(receivedColor).toBe("#ff00aa");
        expect(receivedSize).toBe(22);
    });
});
