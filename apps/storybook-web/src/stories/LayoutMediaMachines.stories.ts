import {
    connectCarouselWeb,
    connectCollapsibleWeb,
    connectScrollAreaWeb,
    connectSplitterWeb,
} from "@pureform/binding-web";
import { createService } from "@pureform/fsm-core";
import * as carousel from "@pureform/machines/carousel";
import * as collapsible from "@pureform/machines/collapsible";
import * as scrollArea from "@pureform/machines/scroll-area";
import * as splitter from "@pureform/machines/splitter";
import type { Meta, StoryObj } from "@storybook/html-vite";
import { expect, fireEvent, waitFor } from "storybook/test";

import {
    createMachineStory,
    h,
    identityNormalize,
    nextStoryId,
    STORY_STYLES,
} from "./machine-story-utils";

export default {
    title: "Machines/Layout & Media",
} satisfies Meta;

export const SplitterCollapsibleAndRegistry = {
    render: () =>
        createMachineStory((render, onTeardown) => {
            const hId = nextStoryId("splitter-h");
            const vId = nextStoryId("splitter-v");
            const registry = splitter.createSplitterRegistry({
                hitAreaMargins: { fine: 8, coarse: 16 },
            });
            let draw = () => {};

            const horizontalService = createService(splitter.machine, {
                props: {
                    id: hId,
                    orientation: "horizontal",
                    registry,
                    panels: [
                        {
                            id: "nav",
                            minSize: 18,
                            maxSize: 50,
                            collapsible: true,
                            collapsedSize: 0,
                        },
                        { id: "main", minSize: 40 },
                    ],
                    defaultSize: [28, 72],
                },
                onChange: () => draw(),
            });

            const verticalService = createService(splitter.machine, {
                props: {
                    id: vId,
                    orientation: "vertical",
                    registry,
                    panels: [
                        { id: "editor", minSize: 30 },
                        { id: "console", minSize: 20 },
                    ],
                    defaultSize: [65, 35],
                },
                onChange: () => draw(),
            });

            horizontalService.start();
            verticalService.start();
            onTeardown(() => {
                horizontalService.stop();
                verticalService.stop();
                registry.clear();
            });

            draw = () => {
                render((cleanups) => {
                    const hApi = connectSplitterWeb(
                        horizontalService,
                        identityNormalize,
                    );
                    const vApi = connectSplitterWeb(
                        verticalService,
                        identityNormalize,
                    );
                    const navCollapsed = hApi.isPanelCollapsed("nav");
                    const navSize = Math.round(hApi.getPanelSize("nav"));
                    const editorSize = Math.round(vApi.getPanelSize("editor"));

                    return h(
                        "div",
                        {
                            style: {
                                display: "flex",
                                flexDirection: "column",
                                gap: "10px",
                            },
                        },
                        [
                            h("div", { style: STORY_STYLES.row }, [
                                h("span", { style: STORY_STYLES.heading }, [
                                    "2D Splitter Registry & Collapsible Pane",
                                ]),
                                h(
                                    "span",
                                    {
                                        "data-testid": "splitter-status",
                                        style: STORY_STYLES.badge,
                                    },
                                    [
                                        `Nav: ${navCollapsed ? "collapsed" : `${navSize}%`} · Editor: ${editorSize}% · Registered: ${registry.getEntries().length}`,
                                    ],
                                ),
                            ]),
                            h(
                                "div",
                                { style: STORY_STYLES.row },
                                [
                                    h(
                                        "button",
                                        {
                                            type: "button",
                                            "data-testid": "collapse-nav",
                                            style: STORY_STYLES.button,
                                            onClick: () =>
                                                hApi.collapsePanel("nav"),
                                        },
                                        ["Collapse Nav"],
                                        cleanups,
                                    ),
                                    h(
                                        "button",
                                        {
                                            type: "button",
                                            "data-testid": "expand-nav",
                                            style: STORY_STYLES.button,
                                            onClick: () =>
                                                hApi.expandPanel("nav"),
                                        },
                                        ["Expand Nav"],
                                        cleanups,
                                    ),
                                    h("span", { style: STORY_STYLES.muted }, [
                                        "Focus a divider and press Enter to toggle collapse, or drag near the 2D intersection.",
                                    ]),
                                ],
                                cleanups,
                            ),
                            h(
                                "div",
                                {
                                    ...hApi.getRootProps(),
                                    style: {
                                        display: "flex",
                                        flexDirection: "row",
                                        height: "220px",
                                        border: "1px solid #9ca3af",
                                        borderRadius: "8px",
                                        overflow: "hidden",
                                    },
                                },
                                [
                                    (() => {
                                        const navProps = hApi.getPanelProps({
                                            id: "nav",
                                        });
                                        return h(
                                            "div",
                                            {
                                                ...navProps,
                                                "data-testid":
                                                    "splitter-panel-nav",
                                                style: {
                                                    ...(navProps.style as
                                                        | Record<
                                                              string,
                                                              unknown
                                                          >
                                                        | undefined),
                                                    backgroundColor: "#f3f4f6",
                                                    padding: navCollapsed
                                                        ? "0"
                                                        : "10px",
                                                    overflow: "hidden",
                                                    boxSizing: "border-box",
                                                },
                                            },
                                            [
                                                h(
                                                    "strong",
                                                    {
                                                        style: {
                                                            fontSize: "13px",
                                                        },
                                                    },
                                                    ["Side Nav"],
                                                ),
                                            ],
                                            cleanups,
                                        );
                                    })(),
                                    h(
                                        "div",
                                        {
                                            ...hApi.getResizeTriggerProps({
                                                id: "nav:main",
                                            }),
                                            "aria-label":
                                                "Resize navigation panel",
                                            "data-focus-key": "splitter-nav",
                                            style: {
                                                width: "8px",
                                                backgroundColor: "#9ca3af",
                                                cursor: "col-resize",
                                                flexShrink: "0",
                                            },
                                        },
                                        [],
                                        cleanups,
                                    ),
                                    (() => {
                                        const mainProps = hApi.getPanelProps({
                                            id: "main",
                                        });
                                        return h(
                                            "div",
                                            {
                                                ...mainProps,
                                                style: {
                                                    ...(mainProps.style as
                                                        | Record<
                                                              string,
                                                              unknown
                                                          >
                                                        | undefined),
                                                    display: "flex",
                                                    flexDirection: "column",
                                                    overflow: "hidden",
                                                },
                                            },
                                            [
                                                h(
                                                    "div",
                                                    {
                                                        ...vApi.getRootProps(),
                                                        style: {
                                                            display: "flex",
                                                            flexDirection:
                                                                "column",
                                                            height: "100%",
                                                            width: "100%",
                                                        },
                                                    },
                                                    [
                                                        (() => {
                                                            const editorProps =
                                                                vApi.getPanelProps(
                                                                    {
                                                                        id: "editor",
                                                                    },
                                                                );
                                                            return h(
                                                                "div",
                                                                {
                                                                    ...editorProps,
                                                                    style: {
                                                                        ...(editorProps.style as
                                                                            | Record<
                                                                                  string,
                                                                                  unknown
                                                                              >
                                                                            | undefined),
                                                                        padding:
                                                                            "10px",
                                                                        backgroundColor:
                                                                            "#ffffff",
                                                                        overflow:
                                                                            "hidden",
                                                                    },
                                                                },
                                                                [
                                                                    h(
                                                                        "strong",
                                                                        {
                                                                            style: {
                                                                                fontSize:
                                                                                    "13px",
                                                                            },
                                                                        },
                                                                        [
                                                                            "Editor",
                                                                        ],
                                                                    ),
                                                                ],
                                                                cleanups,
                                                            );
                                                        })(),
                                                        h(
                                                            "div",
                                                            {
                                                                ...vApi.getResizeTriggerProps(
                                                                    {
                                                                        id: "editor:console",
                                                                    },
                                                                ),
                                                                "aria-label":
                                                                    "Resize editor and console",
                                                                "data-focus-key":
                                                                    "splitter-editor",
                                                                style: {
                                                                    height: "8px",
                                                                    backgroundColor:
                                                                        "#9ca3af",
                                                                    cursor: "row-resize",
                                                                    flexShrink:
                                                                        "0",
                                                                },
                                                            },
                                                            [],
                                                            cleanups,
                                                        ),
                                                        (() => {
                                                            const consoleProps =
                                                                vApi.getPanelProps(
                                                                    {
                                                                        id: "console",
                                                                    },
                                                                );
                                                            return h(
                                                                "div",
                                                                {
                                                                    ...consoleProps,
                                                                    style: {
                                                                        ...(consoleProps.style as
                                                                            | Record<
                                                                                  string,
                                                                                  unknown
                                                                              >
                                                                            | undefined),
                                                                        padding:
                                                                            "10px",
                                                                        backgroundColor:
                                                                            "#f9fafb",
                                                                        overflow:
                                                                            "hidden",
                                                                    },
                                                                },
                                                                [
                                                                    h(
                                                                        "strong",
                                                                        {
                                                                            style: {
                                                                                fontSize:
                                                                                    "13px",
                                                                            },
                                                                        },
                                                                        [
                                                                            "Console",
                                                                        ],
                                                                    ),
                                                                ],
                                                                cleanups,
                                                            );
                                                        })(),
                                                    ],
                                                    cleanups,
                                                ),
                                            ],
                                            cleanups,
                                        );
                                    })(),
                                ],
                                cleanups,
                            ),
                        ],
                    );
                });
            };

            draw();
        }),
    play: async ({ canvasElement }) => {
        const collapseBtn = canvasElement.querySelector<HTMLButtonElement>(
            '[data-testid="collapse-nav"]',
        );
        await expect(collapseBtn).not.toBeNull();
        await fireEvent.click(collapseBtn!);

        await waitFor(() => {
            const status = canvasElement.querySelector(
                '[data-testid="splitter-status"]',
            );
            expect(status?.textContent).toContain("Nav: collapsed");
            const navPanel = canvasElement.querySelector<HTMLElement>(
                '[data-testid="splitter-panel-nav"]',
            );
            expect(Number(navPanel?.style.flexGrow)).toBe(0);
            expect(navPanel?.getBoundingClientRect().width).toBe(0);
        });

        // Press Enter on the nav:main divider to expand it back.
        const getDivider = () =>
            canvasElement.querySelector<HTMLElement>(
                '[data-focus-key="splitter-nav"]',
            );
        await expect(getDivider()).not.toBeNull();
        getDivider()!.focus();
        await fireEvent.keyDown(getDivider()!, { key: "Enter" });

        await waitFor(() => {
            const status = canvasElement.querySelector(
                '[data-testid="splitter-status"]',
            );
            expect(status?.textContent).not.toContain("Nav: collapsed");
            const navPanel = canvasElement.querySelector<HTMLElement>(
                '[data-testid="splitter-panel-nav"]',
            );
            expect(Number(navPanel?.style.flexGrow)).toBeGreaterThan(0);
            expect(navPanel?.getBoundingClientRect().width).toBeGreaterThan(0);
        });
    },
} satisfies StoryObj;

export const CarouselMultiSlideAutoplay = {
    render: () =>
        createMachineStory((render, onTeardown) => {
            const id = nextStoryId("carousel");
            const slides = [
                { title: "01 · Tokens", bg: "#dbeafe", fg: "#1e3a8a" },
                { title: "02 · Machines", bg: "#dcfce7", fg: "#14532d" },
                { title: "03 · Connectors", bg: "#fef3c7", fg: "#78350f" },
                { title: "04 · Themes", bg: "#fce7f3", fg: "#831843" },
                { title: "05 · Motion", bg: "#ede9fe", fg: "#4c1d95" },
                { title: "06 · A11y", bg: "#e0f2fe", fg: "#0c4a6e" },
            ];
            let draw = () => {};

            const service = createService(carousel.machine, {
                props: {
                    id,
                    slideCount: slides.length,
                    slidesPerPage: 2,
                    slidesPerMove: 2,
                    loop: true,
                    autoplay: { delay: 1800 },
                },
                onChange: () => draw(),
            });
            service.start();
            onTeardown(() => service.stop());

            draw = () => {
                render((cleanups) => {
                    const api = connectCarouselWeb(service, identityNormalize);

                    return h(
                        "div",
                        {
                            ...api.getRootProps(),
                            style: {
                                display: "flex",
                                flexDirection: "column",
                                gap: "10px",
                            },
                        },
                        [
                            h("div", { style: STORY_STYLES.row }, [
                                h("span", { style: STORY_STYLES.heading }, [
                                    "Multi-slide Carousel (2 per page) + Autoplay",
                                ]),
                                h(
                                    "span",
                                    {
                                        "data-testid": "carousel-status",
                                        style: STORY_STYLES.badge,
                                    },
                                    [
                                        `Page ${Math.floor(api.page / api.slidesPerPage) + 1} / ${Math.ceil(slides.length / api.slidesPerPage)} · Autoplay: ${api.isPlaying ? "playing" : "paused"}`,
                                    ],
                                ),
                            ]),
                            h(
                                "div",
                                {
                                    ...api.getControlProps(),
                                    style: STORY_STYLES.row,
                                },
                                [
                                    h(
                                        "button",
                                        {
                                            ...api.getPrevTriggerProps(),
                                            "aria-label": undefined,
                                            style: STORY_STYLES.button,
                                        },
                                        ["Previous slide"],
                                        cleanups,
                                    ),
                                    h(
                                        "button",
                                        {
                                            ...api.getNextTriggerProps(),
                                            "aria-label": undefined,
                                            style: STORY_STYLES.button,
                                        },
                                        ["Next slide"],
                                        cleanups,
                                    ),
                                    h(
                                        "button",
                                        {
                                            ...api.getAutoplayTriggerProps(),
                                            "aria-label": undefined,
                                            style: api.isPlaying
                                                ? STORY_STYLES.primaryButton
                                                : STORY_STYLES.button,
                                        },
                                        [
                                            api.isPlaying
                                                ? "Pause Autoplay"
                                                : "Start Autoplay",
                                        ],
                                        cleanups,
                                    ),
                                ],
                                cleanups,
                            ),
                            h(
                                "div",
                                {
                                    ...api.getItemGroupProps(),
                                    tabIndex: 0,
                                    "aria-label": "Carousel slides",
                                    style: {
                                        display: "grid",
                                        gridAutoFlow: "column",
                                        gridAutoColumns: "calc(50% - 4px)",
                                        gap: "8px",
                                        overflowX: "auto",
                                        scrollSnapType: "x mandatory",
                                        padding: "4px 0",
                                    },
                                },
                                slides.map((slide, index) =>
                                    h(
                                        "div",
                                        {
                                            ...api.getItemProps({ index }),
                                            style: {
                                                height: "92px",
                                                borderRadius: "8px",
                                                backgroundColor: slide.bg,
                                                color: slide.fg,
                                                display: "flex",
                                                alignItems: "center",
                                                justifyContent: "center",
                                                fontWeight: "600",
                                                border:
                                                    index >= api.page &&
                                                    index <
                                                        api.page +
                                                            api.slidesPerPage
                                                        ? "2px solid #1d4ed8"
                                                        : "1px solid #d1d5db",
                                            },
                                        },
                                        [slide.title],
                                        cleanups,
                                    ),
                                ),
                                cleanups,
                            ),
                            h(
                                "div",
                                {
                                    ...api.getIndicatorGroupProps(),
                                    style: STORY_STYLES.row,
                                },
                                Array.from(
                                    {
                                        length: Math.ceil(
                                            slides.length / api.slidesPerPage,
                                        ),
                                    },
                                    (_, pageIndex) =>
                                        h(
                                            "button",
                                            {
                                                ...api.getIndicatorProps({
                                                    index:
                                                        pageIndex *
                                                        api.slidesPerPage,
                                                }),
                                                "aria-label": undefined,
                                                style:
                                                    Math.floor(
                                                        api.page /
                                                            api.slidesPerPage,
                                                    ) === pageIndex
                                                        ? STORY_STYLES.primaryButton
                                                        : STORY_STYLES.button,
                                            },
                                            [`Page ${pageIndex + 1}`],
                                            cleanups,
                                        ),
                                ),
                                cleanups,
                            ),
                        ],
                        cleanups,
                    );
                });
            };

            draw();
        }),
    play: async ({ canvasElement }) => {
        const nextBtn = canvasElement.querySelector<HTMLButtonElement>(
            '[data-part="next-trigger"]',
        );
        await expect(nextBtn).not.toBeNull();
        await fireEvent.click(nextBtn!);

        await waitFor(() => {
            const status = canvasElement.querySelector(
                '[data-testid="carousel-status"]',
            );
            expect(status?.textContent).toContain("Page 2 / 3");
        });

        const autoplayBtn = canvasElement.querySelector<HTMLButtonElement>(
            '[data-part="autoplay-trigger"]',
        );
        await expect(autoplayBtn).not.toBeNull();
        const beforeText = autoplayBtn!.textContent;
        await fireEvent.click(autoplayBtn!);

        await waitFor(() => {
            const updatedBtn = canvasElement.querySelector<HTMLButtonElement>(
                '[data-part="autoplay-trigger"]',
            );
            expect(updatedBtn?.textContent).not.toBe(beforeText);
        });
    },
} satisfies StoryObj;

export const CollapsibleAndScrollArea = {
    render: () =>
        createMachineStory((render, onTeardown) => {
            const colId = nextStoryId("collapsible");
            const scrollId = nextStoryId("scroll-area");
            let draw = () => {};

            const collapsibleService = createService(collapsible.machine, {
                props: {
                    id: colId,
                    defaultOpen: true,
                },
                onChange: () => draw(),
            });

            const scrollService = createService(scrollArea.machine, {
                props: {
                    id: scrollId,
                },
                onChange: () => draw(),
            });

            collapsibleService.start();
            scrollService.start();
            onTeardown(() => {
                collapsibleService.stop();
                scrollService.stop();
            });

            const logLines = Array.from(
                { length: 24 },
                (_, i) =>
                    `Event #${String(i + 1).padStart(2, "0")} — machine transition recorded`,
            );

            draw = () => {
                render((cleanups) => {
                    const colApi = connectCollapsibleWeb(
                        collapsibleService,
                        identityNormalize,
                    );
                    const scrollApi = connectScrollAreaWeb(
                        scrollService,
                        identityNormalize,
                    );

                    return h(
                        "div",
                        {
                            style: {
                                display: "flex",
                                flexDirection: "column",
                                gap: "14px",
                            },
                        },
                        [
                            h(
                                "div",
                                {
                                    ...colApi.getRootProps(),
                                    style: {
                                        border: "1px solid #d1d5db",
                                        borderRadius: "8px",
                                        padding: "10px",
                                        display: "flex",
                                        flexDirection: "column",
                                        gap: "8px",
                                    },
                                },
                                [
                                    h("div", { style: STORY_STYLES.row }, [
                                        h(
                                            "button",
                                            {
                                                ...colApi.getTriggerProps(),
                                                style: STORY_STYLES.button,
                                            },
                                            [
                                                colApi.open
                                                    ? "▾ Hide Release Notes"
                                                    : "▸ Show Release Notes",
                                            ],
                                            cleanups,
                                        ),
                                        h(
                                            "span",
                                            {
                                                "data-testid":
                                                    "collapsible-state",
                                                style: STORY_STYLES.badge,
                                            },
                                            [colApi.open ? "Open" : "Closed"],
                                        ),
                                    ]),
                                    h(
                                        "div",
                                        {
                                            ...colApi.getContentProps(),
                                            style: {
                                                padding: "8px 10px",
                                                backgroundColor: "#f9fafb",
                                                borderRadius: "6px",
                                                color: "#111827",
                                            },
                                        },
                                        [
                                            "The collapsible primitive manages open/closing/closed state transitions and measures content dimensions automatically.",
                                        ],
                                        cleanups,
                                    ),
                                ],
                                cleanups,
                            ),
                            h(
                                "div",
                                {
                                    ...scrollApi.getRootProps(),
                                    style: {
                                        border: "1px solid #d1d5db",
                                        borderRadius: "8px",
                                        padding: "10px",
                                        display: "flex",
                                        flexDirection: "column",
                                        gap: "8px",
                                    },
                                },
                                [
                                    h("div", { style: STORY_STYLES.row }, [
                                        h(
                                            "span",
                                            { style: STORY_STYLES.heading },
                                            ["Scroll Area"],
                                        ),
                                        h(
                                            "span",
                                            {
                                                "data-testid": "scroll-status",
                                                style: STORY_STYLES.badge,
                                            },
                                            [
                                                `Overflow Y: ${scrollApi.hasOverflowY ? "yes" : "no"} · Top: ${scrollApi.isAtTop ? "yes" : "no"} · Bottom: ${scrollApi.isAtBottom ? "yes" : "no"}`,
                                            ],
                                        ),
                                    ]),
                                    h(
                                        "div",
                                        { style: STORY_STYLES.row },
                                        [
                                            h(
                                                "button",
                                                {
                                                    type: "button",
                                                    "data-testid":
                                                        "scroll-top-btn",
                                                    style: STORY_STYLES.button,
                                                    onClick: () =>
                                                        scrollApi.scrollToEdge({
                                                            edge: "top",
                                                        }),
                                                },
                                                ["Scroll to Top"],
                                                cleanups,
                                            ),
                                            h(
                                                "button",
                                                {
                                                    type: "button",
                                                    "data-testid":
                                                        "scroll-bottom-btn",
                                                    style: STORY_STYLES.button,
                                                    onClick: () =>
                                                        scrollApi.scrollToEdge({
                                                            edge: "bottom",
                                                        }),
                                                },
                                                ["Scroll to Bottom"],
                                                cleanups,
                                            ),
                                        ],
                                        cleanups,
                                    ),
                                    h(
                                        "div",
                                        {
                                            ...scrollApi.getViewportProps(),
                                            "aria-label": "Activity log",
                                            tabIndex: 0,
                                            style: {
                                                height: "130px",
                                                overflowY: "auto",
                                                border: "1px solid #e5e7eb",
                                                borderRadius: "6px",
                                                padding: "8px",
                                                backgroundColor: "#f9fafb",
                                            },
                                        },
                                        [
                                            h(
                                                "div",
                                                {
                                                    ...scrollApi.getContentProps(),
                                                    style: {
                                                        display: "flex",
                                                        flexDirection: "column",
                                                        gap: "4px",
                                                    },
                                                },
                                                logLines.map((line) =>
                                                    h(
                                                        "div",
                                                        {
                                                            style: {
                                                                fontSize:
                                                                    "13px",
                                                            },
                                                        },
                                                        [line],
                                                    ),
                                                ),
                                                cleanups,
                                            ),
                                        ],
                                        cleanups,
                                    ),
                                ],
                                cleanups,
                            ),
                        ],
                    );
                });
            };

            draw();
        }),
    play: async ({ canvasElement }) => {
        const trigger = canvasElement.querySelector<HTMLButtonElement>(
            '[data-scope="collapsible"][data-part="trigger"]',
        );
        await expect(trigger).not.toBeNull();
        await fireEvent.click(trigger!);

        await waitFor(() => {
            const state = canvasElement.querySelector(
                '[data-testid="collapsible-state"]',
            );
            expect(state?.textContent).toBe("Closed");
        });

        const bottomBtn = canvasElement.querySelector<HTMLButtonElement>(
            '[data-testid="scroll-bottom-btn"]',
        );
        await expect(bottomBtn).not.toBeNull();
        await fireEvent.click(bottomBtn!);

        await waitFor(() => {
            const status = canvasElement.querySelector(
                '[data-testid="scroll-status"]',
            );
            expect(status?.textContent).toContain("Bottom: yes");
        });
    },
} satisfies StoryObj;
