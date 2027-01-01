import {
    connectNumberInputWeb,
    connectPaginatorWeb,
    connectProgressWeb,
} from "@pureform/binding-web";
import { createService } from "@pureform/fsm-core";
import * as numberInput from "@pureform/machines/number-input";
import * as paginator from "@pureform/machines/paginator";
import * as progress from "@pureform/machines/progress";
import * as toast from "@pureform/machines/toast";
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
    title: "Machines/Controls",
} satisfies Meta;

export const PaginatorNumberedPages = {
    render: () =>
        createMachineStory((render, onTeardown) => {
            const id = nextStoryId("paginator");
            let draw = () => {};

            const service = createService(paginator.machine, {
                props: {
                    id,
                    count: 120,
                    pageSize: 10,
                    defaultPage: 1,
                    siblingCount: 1,
                    boundaryCount: 1,
                },
                onChange: () => draw(),
            });
            service.start();
            onTeardown(() => service.stop());

            draw = () => {
                render((cleanups) => {
                    const api = connectPaginatorWeb(service, identityNormalize);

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
                                    "Numbered Paginator (siblingCount: 1, boundaryCount: 1)",
                                ]),
                                h(
                                    "span",
                                    {
                                        "data-testid": "paginator-summary",
                                        style: STORY_STYLES.badge,
                                    },
                                    [
                                        `Page ${api.page} of ${api.totalPages} (${api.pageRange.start + 1}–${api.pageRange.end} of 120)`,
                                    ],
                                ),
                            ]),
                            h(
                                "nav",
                                {
                                    "aria-label": "Pagination",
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
                                        ["Previous page"],
                                        cleanups,
                                    ),
                                    ...api.pages.map((entry, idx) =>
                                        entry.type === "page"
                                            ? h(
                                                  "button",
                                                  {
                                                      ...api.getItemProps({
                                                          type: "page",
                                                          value: entry.value,
                                                      }),
                                                      style:
                                                          api.page ===
                                                          entry.value
                                                              ? STORY_STYLES.primaryButton
                                                              : STORY_STYLES.button,
                                                  },
                                                  [String(entry.value)],
                                                  cleanups,
                                              )
                                            : h(
                                                  "span",
                                                  {
                                                      ...api.getEllipsisProps({
                                                          index: idx,
                                                      }),
                                                      style: {
                                                          padding: "0 6px",
                                                          color: "#4b5563",
                                                      },
                                                  },
                                                  ["…"],
                                                  cleanups,
                                              ),
                                    ),
                                    h(
                                        "button",
                                        {
                                            ...api.getNextTriggerProps(),
                                            "aria-label": undefined,
                                            style: STORY_STYLES.button,
                                        },
                                        ["Next page"],
                                        cleanups,
                                    ),
                                ],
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
        const ellipsis = canvasElement.querySelector('[data-part="ellipsis"]');
        await expect(ellipsis).not.toBeNull();

        const nextBtn = canvasElement.querySelector<HTMLButtonElement>(
            '[data-part="nextTrigger"]',
        );
        await expect(nextBtn).not.toBeNull();
        await fireEvent.click(nextBtn!);

        await waitFor(() => {
            const summary = canvasElement.querySelector(
                '[data-testid="paginator-summary"]',
            );
            expect(summary?.textContent).toContain("Page 2 of 12");
        });

        const lastPageBtn = Array.from(
            canvasElement.querySelectorAll<HTMLButtonElement>(
                '[data-part="item"]',
            ),
        ).find((btn) => btn.textContent === "12");
        await expect(lastPageBtn).not.toBeNull();
        await fireEvent.click(lastPageBtn!);

        await waitFor(() => {
            const summary = canvasElement.querySelector(
                '[data-testid="paginator-summary"]',
            );
            expect(summary?.textContent).toContain("Page 12 of 12");
        });
    },
} satisfies StoryObj;

export const NumberInputScrubber = {
    render: () =>
        createMachineStory((render, onTeardown) => {
            const id = nextStoryId("number-input");
            let draw = () => {};

            const service = createService(numberInput.machine, {
                props: {
                    id,
                    defaultValue: "24",
                    min: 0,
                    max: 100,
                    step: 1,
                },
                onChange: () => draw(),
            });
            service.start();
            onTeardown(() => service.stop());

            draw = () => {
                render((cleanups) => {
                    const api = connectNumberInputWeb(
                        service,
                        identityNormalize,
                    );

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
                                h(
                                    "label",
                                    {
                                        ...api.getLabelProps(),
                                        style: STORY_STYLES.heading,
                                    },
                                    [
                                        "Playback speed / value (with pointer scrubber)",
                                    ],
                                    cleanups,
                                ),
                                h(
                                    "span",
                                    {
                                        ...api.getValueTextProps(),
                                        "data-testid": "number-value",
                                        style: STORY_STYLES.badge,
                                    },
                                    [`Value: ${api.value}`],
                                    cleanups,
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
                                        "div",
                                        {
                                            ...api.getScrubberProps(),
                                            title: "Drag horizontally to scrub value",
                                            style: {
                                                padding: "6px 10px",
                                                border: "1px dashed #1d4ed8",
                                                borderRadius: "6px",
                                                backgroundColor: api.scrubbing
                                                    ? "#dbeafe"
                                                    : "#eff6ff",
                                                color: "#1e3a8a",
                                                fontWeight: "600",
                                                fontSize: "12px",
                                                cursor: "ew-resize",
                                                userSelect: "none",
                                            },
                                        },
                                        ["⇄ Scrub"],
                                        cleanups,
                                    ),
                                    h(
                                        "button",
                                        {
                                            ...api.getDecrementTriggerProps(),
                                            style: STORY_STYLES.button,
                                        },
                                        ["−"],
                                        cleanups,
                                    ),
                                    h(
                                        "input",
                                        {
                                            ...api.getInputProps(),
                                            "data-focus-key": "number-input",
                                            style: {
                                                width: "84px",
                                                padding: "6px 8px",
                                                border: "1px solid #9ca3af",
                                                borderRadius: "6px",
                                                textAlign: "center",
                                                fontSize: "14px",
                                            },
                                        },
                                        [],
                                        cleanups,
                                    ),
                                    h(
                                        "button",
                                        {
                                            ...api.getIncrementTriggerProps(),
                                            style: STORY_STYLES.button,
                                        },
                                        ["+"],
                                        cleanups,
                                    ),
                                ],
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
        const scrubber = canvasElement.querySelector<HTMLElement>(
            '[data-part="scrubber"]',
        );
        await expect(scrubber).not.toBeNull();

        await fireEvent.pointerDown(scrubber!, {
            button: 0,
            clientX: 100,
            clientY: 50,
            pointerId: 1,
        });
        await fireEvent.pointerMove(document, {
            clientX: 140,
            clientY: 50,
            pointerId: 1,
        });
        await fireEvent.pointerUp(document, { pointerId: 1 });

        await waitFor(() => {
            const valueText = canvasElement.querySelector(
                '[data-testid="number-value"]',
            );
            expect(valueText?.textContent).not.toBe("Value: 24");
        });

        const incBtn = canvasElement.querySelector<HTMLButtonElement>(
            '[data-part="increment-trigger"]',
        );
        const before = canvasElement.querySelector(
            '[data-testid="number-value"]',
        )?.textContent;
        await fireEvent.click(incBtn!);

        await waitFor(() => {
            const after = canvasElement.querySelector(
                '[data-testid="number-value"]',
            )?.textContent;
            expect(after).not.toBe(before);
        });
    },
} satisfies StoryObj;

export const ProgressAndToastPriority = {
    render: () =>
        createMachineStory((render, onTeardown) => {
            const detId = nextStoryId("progress-det");
            const indId = nextStoryId("progress-ind");
            let draw = () => {};

            const detService = createService(progress.machine, {
                props: {
                    id: detId,
                    defaultValue: 45,
                    min: 0,
                    max: 100,
                },
                onChange: () => draw(),
            });

            const indService = createService(progress.machine, {
                props: {
                    id: indId,
                    defaultValue: null,
                    min: 0,
                    max: 100,
                },
                onChange: () => draw(),
            });

            const store = toast.createStore({
                max: 2,
                duration: 60_000,
            });
            const unsubToast = store.subscribe(() => draw());

            detService.start();
            indService.start();
            onTeardown(() => {
                unsubToast();
                detService.stop();
                indService.stop();
            });

            let lowCounter = 0;

            draw = () => {
                render((cleanups) => {
                    const detApi = connectProgressWeb(
                        detService,
                        identityNormalize,
                    );
                    const indApi = connectProgressWeb(
                        indService,
                        identityNormalize,
                    );
                    const visibleToasts = store.getVisibleToasts();

                    return h(
                        "div",
                        {
                            style: {
                                display: "flex",
                                flexDirection: "column",
                                gap: "16px",
                            },
                        },
                        [
                            h(
                                "div",
                                {
                                    style: {
                                        display: "flex",
                                        flexDirection: "column",
                                        gap: "8px",
                                    },
                                },
                                [
                                    h("div", { style: STORY_STYLES.row }, [
                                        h(
                                            "span",
                                            {
                                                ...detApi.getLabelProps(),
                                                style: STORY_STYLES.heading,
                                            },
                                            ["Upload progress (determinate)"],
                                            cleanups,
                                        ),
                                        h(
                                            "span",
                                            {
                                                ...detApi.getValueTextProps(),
                                                "data-testid": "progress-value",
                                                style: STORY_STYLES.badge,
                                            },
                                            [detApi.valueText],
                                            cleanups,
                                        ),
                                        h(
                                            "button",
                                            {
                                                type: "button",
                                                "data-testid": "progress-inc",
                                                style: STORY_STYLES.button,
                                                onClick: () =>
                                                    detApi.setValue(
                                                        Math.min(
                                                            100,
                                                            (detApi.value ??
                                                                0) + 15,
                                                        ),
                                                    ),
                                            },
                                            ["+15%"],
                                            cleanups,
                                        ),
                                    ]),
                                    h(
                                        "div",
                                        {
                                            ...detApi.getRootProps(),
                                            style: {
                                                width: "100%",
                                            },
                                        },
                                        [
                                            h(
                                                "div",
                                                {
                                                    ...detApi.getTrackProps(),
                                                    style: {
                                                        height: "10px",
                                                        backgroundColor:
                                                            "#e5e7eb",
                                                        borderRadius: "9999px",
                                                        overflow: "hidden",
                                                    },
                                                },
                                                [
                                                    (() => {
                                                        const rangeProps =
                                                            detApi.getRangeProps();
                                                        return h(
                                                            "div",
                                                            {
                                                                ...rangeProps,
                                                                "data-testid":
                                                                    "progress-range",
                                                                style: {
                                                                    ...(rangeProps.style as
                                                                        | Record<
                                                                              string,
                                                                              unknown
                                                                          >
                                                                        | undefined),
                                                                    height: "100%",
                                                                    backgroundColor:
                                                                        "#1d4ed8",
                                                                    transition:
                                                                        "width 150ms ease",
                                                                },
                                                            },
                                                            [],
                                                            cleanups,
                                                        );
                                                    })(),
                                                ],
                                                cleanups,
                                            ),
                                        ],
                                        cleanups,
                                    ),
                                ],
                            ),
                            h(
                                "div",
                                {
                                    style: {
                                        display: "flex",
                                        flexDirection: "column",
                                        gap: "6px",
                                    },
                                },
                                [
                                    h(
                                        "span",
                                        {
                                            ...indApi.getLabelProps(),
                                            style: STORY_STYLES.heading,
                                        },
                                        ["Background sync (indeterminate)"],
                                        cleanups,
                                    ),
                                    h(
                                        "div",
                                        {
                                            ...indApi.getRootProps(),
                                            style: { width: "100%" },
                                        },
                                        [
                                            h(
                                                "div",
                                                {
                                                    ...indApi.getTrackProps(),
                                                    style: {
                                                        height: "10px",
                                                        backgroundColor:
                                                            "#e5e7eb",
                                                        borderRadius: "9999px",
                                                        overflow: "hidden",
                                                    },
                                                },
                                                [
                                                    h(
                                                        "div",
                                                        {
                                                            ...indApi.getRangeProps(),
                                                            style: {
                                                                width: "35%",
                                                                height: "100%",
                                                                backgroundColor:
                                                                    "#4f46e5",
                                                            },
                                                        },
                                                        [],
                                                        cleanups,
                                                    ),
                                                ],
                                                cleanups,
                                            ),
                                        ],
                                        cleanups,
                                    ),
                                ],
                            ),
                            h(
                                "div",
                                {
                                    style: {
                                        borderTop: "1px solid #e5e7eb",
                                        paddingTop: "12px",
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
                                            ["Toast Priority Queue (max: 2)"],
                                        ),
                                        h(
                                            "span",
                                            {
                                                "data-testid": "toast-count",
                                                style: STORY_STYLES.badge,
                                            },
                                            [
                                                `Visible: ${visibleToasts.length} · Total: ${store.getCount()}`,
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
                                                        "enqueue-low",
                                                    style: STORY_STYLES.button,
                                                    onClick: () => {
                                                        lowCounter += 1;
                                                        store.create({
                                                            title: `Low priority #${lowCounter}`,
                                                            description:
                                                                "Priority 2 background notice",
                                                            priority: 2,
                                                            type: "info",
                                                        });
                                                    },
                                                },
                                                ["Enqueue Low (p=2)"],
                                                cleanups,
                                            ),
                                            h(
                                                "button",
                                                {
                                                    type: "button",
                                                    "data-testid":
                                                        "enqueue-high",
                                                    style: STORY_STYLES.primaryButton,
                                                    onClick: () => {
                                                        store.create({
                                                            title: "Critical alert",
                                                            description:
                                                                "Priority 8 preempts lower-priority toasts",
                                                            priority: 8,
                                                            type: "error",
                                                        });
                                                    },
                                                },
                                                ["Enqueue Critical (p=8)"],
                                                cleanups,
                                            ),
                                            h(
                                                "button",
                                                {
                                                    type: "button",
                                                    style: STORY_STYLES.button,
                                                    onClick: () =>
                                                        store.dismiss(),
                                                },
                                                ["Dismiss All"],
                                                cleanups,
                                            ),
                                        ],
                                        cleanups,
                                    ),
                                    h(
                                        "div",
                                        {
                                            "data-testid": "toast-list",
                                            style: {
                                                display: "flex",
                                                flexDirection: "column",
                                                gap: "6px",
                                            },
                                        },
                                        visibleToasts.length === 0
                                            ? [
                                                  h(
                                                      "span",
                                                      {
                                                          style: STORY_STYLES.muted,
                                                      },
                                                      ["No active toasts."],
                                                  ),
                                              ]
                                            : visibleToasts.map((item) =>
                                                  h(
                                                      "div",
                                                      {
                                                          role: "status",
                                                          "data-priority":
                                                              item.priority,
                                                          style: {
                                                              display: "flex",
                                                              justifyContent:
                                                                  "space-between",
                                                              alignItems:
                                                                  "center",
                                                              padding:
                                                                  "8px 10px",
                                                              borderRadius:
                                                                  "6px",
                                                              border:
                                                                  item.priority >=
                                                                  7
                                                                      ? "1px solid #b91c1c"
                                                                      : "1px solid #9ca3af",
                                                              backgroundColor:
                                                                  item.priority >=
                                                                  7
                                                                      ? "#fef2f2"
                                                                      : "#f9fafb",
                                                          },
                                                      },
                                                      [
                                                          h("div", {}, [
                                                              h("strong", {}, [
                                                                  `${String(item.title)} (p=${item.priority})`,
                                                              ]),
                                                              h(
                                                                  "div",
                                                                  {
                                                                      style: STORY_STYLES.muted,
                                                                  },
                                                                  [
                                                                      String(
                                                                          item.description ??
                                                                              "",
                                                                      ),
                                                                  ],
                                                              ),
                                                          ]),
                                                          h(
                                                              "button",
                                                              {
                                                                  type: "button",
                                                                  "aria-label": `Dismiss ${String(item.title)}`,
                                                                  style: STORY_STYLES.button,
                                                                  onClick: () =>
                                                                      store.dismiss(
                                                                          item.id,
                                                                      ),
                                                              },
                                                              ["Dismiss"],
                                                              cleanups,
                                                          ),
                                                      ],
                                                  ),
                                              ),
                                    ),
                                ],
                            ),
                        ],
                    );
                });
            };

            draw();
        }),
    play: async ({ canvasElement }) => {
        const incBtn = canvasElement.querySelector<HTMLButtonElement>(
            '[data-testid="progress-inc"]',
        );
        await expect(incBtn).not.toBeNull();
        await fireEvent.click(incBtn!);

        await waitFor(() => {
            const val = canvasElement.querySelector(
                '[data-testid="progress-value"]',
            );
            expect(val?.textContent).toBe("60%");
            const range = canvasElement.querySelector<HTMLElement>(
                '[data-testid="progress-range"]',
            );
            expect(range?.style.width).toBe("60%");
        });

        // Fill max=2 with two low-priority toasts, then enqueue a critical p=8 toast.
        await fireEvent.click(
            canvasElement.querySelector<HTMLButtonElement>(
                '[data-testid="enqueue-low"]',
            )!,
        );
        await fireEvent.click(
            canvasElement.querySelector<HTMLButtonElement>(
                '[data-testid="enqueue-low"]',
            )!,
        );
        await fireEvent.click(
            canvasElement.querySelector<HTMLButtonElement>(
                '[data-testid="enqueue-high"]',
            )!,
        );

        await waitFor(() => {
            const list = canvasElement.querySelector(
                '[data-testid="toast-list"]',
            );
            expect(list?.textContent).toContain("Critical alert (p=8)");
        });
    },
} satisfies StoryObj;
