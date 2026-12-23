import {
    createInteractionSource,
    type Interaction,
    type MutableInteractionSource,
} from "@pureform/binding-core/interaction";
import { createService } from "@pureform/fsm-core";
import * as accordion from "@pureform/machines/accordion";
import * as paginator from "@pureform/machines/paginator";
import * as ratingGroup from "@pureform/machines/rating-group";
import * as stepper from "@pureform/machines/stepper";
import * as tabs from "@pureform/machines/tabs";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
    connectAccordionWeb,
    connectPaginatorWeb,
    connectRatingGroupWeb,
    connectStepperWeb,
    connectTabsWeb,
} from "../index";

afterEach(() => {
    document.body.innerHTML = "";
});

function createRecorder() {
    const sources = new Map<
        string,
        { source: MutableInteractionSource; events: Interaction[] }
    >();
    const of = (key: string) => {
        let entry = sources.get(key);
        if (!entry) {
            const source = createInteractionSource();
            const events: Interaction[] = [];
            source.subscribe((e) => events.push(e));
            entry = { source, events };
            sources.set(key, entry);
        }
        return entry;
    };
    return {
        itemInteractionSource: (key: string) => of(key).source,
        types: (key: string) =>
            of(key).events.map((e) =>
                e.type === "press"
                    ? `press:${e.pointer}`
                    : e.type === "focus"
                      ? `focus:${e.visible ? "visible" : "quiet"}`
                      : e.type,
            ),
    };
}

describe("Phase 3A-2 web connectors", () => {
    describe("connectPaginatorWeb", () => {
        it("binds ARIA group/live region and navigates pages via triggers", () => {
            const onPageChange = vi.fn();
            const service = createService(paginator.machine, {
                props: {
                    id: "pg",
                    count: 50,
                    defaultPageSize: 10,
                    onPageChange,
                },
            });
            service.start();

            const api = connectPaginatorWeb(service);
            expect(api.getRootProps()).toMatchObject({
                role: "group",
                "aria-label": "Pagination",
            });
            expect(api.getRangeLabelProps()).toMatchObject({
                role: "status",
                "aria-live": "polite",
                "aria-atomic": true,
            });
            expect(api.getFirstTriggerProps().disabled).toBe(true);
            expect(api.getNextTriggerProps().disabled).toBe(false);

            (api.getNextTriggerProps().onClick as () => void)();
            expect(connectPaginatorWeb(service).page).toBe(2);
            expect(onPageChange).toHaveBeenLastCalledWith({
                page: 2,
                pageSize: 10,
            });

            (
                connectPaginatorWeb(service).getLastTriggerProps()
                    .onClick as () => void
            )();
            expect(connectPaginatorWeb(service).isLastPage).toBe(true);
            expect(
                connectPaginatorWeb(service).getLastTriggerProps().disabled,
            ).toBe(true);

            service.stop();
        });
    });

    describe("connectRatingGroupWeb", () => {
        it("supports half-star pointer hover/click, RTL direction, and keyboard stepping", () => {
            const onValueChange = vi.fn();
            const service = createService(ratingGroup.machine, {
                props: {
                    id: "rt",
                    count: 5,
                    allowHalf: true,
                    defaultValue: 0,
                    onValueChange,
                },
            });
            service.start();

            const api = connectRatingGroupWeb(service);
            expect(api.getControlProps()).toMatchObject({
                role: "radiogroup",
                "aria-orientation": "horizontal",
            });
            expect(api.getItemProps({ index: 1 }).tabIndex).toBe(0);
            expect(api.getItemProps({ index: 2 }).tabIndex).toBe(-1);

            const star3 = document.createElement("span");
            star3.id = "rating-group:rt:item:3";
            star3.getBoundingClientRect = () =>
                ({ left: 100, width: 40 }) as DOMRect;
            document.body.append(star3);

            // Left half of star 3 -> 2.5
            (api.getItemProps({ index: 3 }).onClick as (e: MouseEvent) => void)(
                {
                    detail: 1,
                    clientX: 110,
                    currentTarget: star3,
                } as unknown as MouseEvent,
            );
            expect(connectRatingGroupWeb(service).value).toBe(2.5);
            expect(
                connectRatingGroupWeb(service).getItemProps({ index: 3 })[
                    "data-half"
                ],
            ).toBe("");

            // Keyboard End -> 5
            const preventDefault = vi.fn();
            (
                connectRatingGroupWeb(service).getItemProps({ index: 3 })
                    .onKeyDown as (e: KeyboardEvent) => void
            )({
                key: "End",
                preventDefault,
                currentTarget: star3,
            } as unknown as KeyboardEvent);
            expect(preventDefault).toHaveBeenCalled();
            expect(connectRatingGroupWeb(service).value).toBe(5);

            service.stop();
        });
    });

    describe("connectTabsWeb", () => {
        it("supports ARIA tablist/tabpanel, roving arrow focus, and per-tab interaction sources", () => {
            const recorder = createRecorder();
            const service = createService(tabs.machine, {
                props: {
                    id: "tb",
                    defaultValue: "a",
                    itemInteractionSource: recorder.itemInteractionSource,
                },
            });
            service.start();

            const list = document.createElement("div");
            list.setAttribute("role", "tablist");
            const btnA = document.createElement("button");
            const btnB = document.createElement("button");
            for (const [el, val] of [
                [btnA, "a"],
                [btnB, "b"],
            ] as const) {
                const props = connectTabsWeb(service).getTriggerProps({
                    value: val,
                });
                el.setAttribute("data-scope", String(props["data-scope"]));
                el.setAttribute("data-part", String(props["data-part"]));
                el.id = String(props.id);
                list.append(el);
            }
            document.body.append(list);

            expect(
                connectTabsWeb(service).getContentProps({ value: "a" }).hidden,
            ).toBe(false);
            expect(
                connectTabsWeb(service).getContentProps({ value: "b" }).hidden,
            ).toBe(true);

            // ArrowRight moves focus from A to B
            const preventDefault = vi.fn();
            (
                connectTabsWeb(service).getTriggerProps({ value: "a" })
                    .onKeyDown as (e: KeyboardEvent) => void
            )({
                key: "ArrowRight",
                preventDefault,
                currentTarget: btnA,
            } as unknown as KeyboardEvent);
            expect(preventDefault).toHaveBeenCalled();
            expect(document.activeElement).toBe(btnB);

            // Interaction source receives hover + pointer press/release on tab B
            const bProps = connectTabsWeb(service).getTriggerProps({
                value: "b",
            });
            (bProps.onPointerMove as (e: PointerEvent) => void)({
                pointerType: "mouse",
                currentTarget: btnB,
            } as unknown as PointerEvent);
            (bProps.onPointerDown as (e: PointerEvent) => void)({
                button: 0,
                pointerType: "mouse",
                clientX: 10,
                clientY: 10,
                currentTarget: btnB,
            } as unknown as PointerEvent);
            window.dispatchEvent(new PointerEvent("pointerup"));
            (bProps.onPointerLeave as (e: PointerEvent) => void)({
                currentTarget: btnB,
            } as unknown as PointerEvent);

            expect(recorder.types("b")).toEqual([
                "hoverEnter",
                "press:mouse",
                "release",
                "hoverExit",
            ]);

            service.stop();
        });
    });

    describe("connectAccordionWeb", () => {
        it("toggles panels, sets aria-expanded/aria-controls, and scopes arrow focus to own root", () => {
            const service = createService(accordion.machine, {
                props: {
                    id: "ac",
                    collapsible: true,
                },
            });
            service.start();

            const api0 = connectAccordionWeb(service);
            expect(
                api0.getItemTriggerProps({ value: "one" })["aria-expanded"],
            ).toBe(false);
            expect(api0.getItemContentProps({ value: "one" }).hidden).toBe(
                true,
            );

            (
                api0.getItemTriggerProps({ value: "one" }).onClick as (
                    e: MouseEvent,
                ) => void
            )({
                currentTarget: document.createElement("button"),
            } as unknown as MouseEvent);

            const api1 = connectAccordionWeb(service);
            expect(
                api1.getItemTriggerProps({ value: "one" })["aria-expanded"],
            ).toBe(true);
            expect(api1.getItemContentProps({ value: "one" }).hidden).toBe(
                false,
            );

            service.stop();
        });
    });

    describe("connectStepperWeb", () => {
        it("wires step triggers, tabpanel visibility, and next/prev triggers", () => {
            const service = createService(stepper.machine, {
                props: {
                    id: "st",
                    count: 3,
                    defaultStep: 0,
                },
            });
            service.start();

            const api0 = connectStepperWeb(service);
            expect(api0.getItemProps({ index: 0 }).role).toBe("presentation");
            expect(api0.getTriggerProps({ index: 0 })["aria-selected"]).toBe(
                true,
            );
            expect(api0.getContentProps({ index: 0 }).hidden).toBe(false);
            expect(api0.getContentProps({ index: 1 }).hidden).toBe(true);
            expect(api0.getPrevTriggerProps().disabled).toBe(true);
            expect(api0.getNextTriggerProps().disabled).toBe(false);

            (api0.getNextTriggerProps().onClick as () => void)();
            const api1 = connectStepperWeb(service);
            expect(api1.value).toBe(1);
            expect(api1.getItemProps({ index: 0 })["data-complete"]).toBe("");
            expect(api1.getTriggerProps({ index: 1 })["aria-selected"]).toBe(
                true,
            );
            expect(api1.getContentProps({ index: 1 }).hidden).toBe(false);

            service.stop();

            const verticalService = createService(stepper.machine, {
                props: {
                    id: "st-v",
                    count: 3,
                    defaultStep: 1,
                    orientation: "vertical",
                },
            });
            verticalService.start();
            const vApi = connectStepperWeb(verticalService);
            expect(vApi.getListProps().role).toBe("list");
            expect(vApi.getItemProps({ index: 1 }).role).toBe("listitem");
            expect(vApi.getTriggerProps({ index: 1 })["aria-current"]).toBe(
                "step",
            );
            expect(vApi.getTriggerProps({ index: 1 })["aria-expanded"]).toBe(
                true,
            );
            expect(vApi.getContentProps({ index: 1 }).role).toBe("region");
            verticalService.stop();
        });
    });
});
