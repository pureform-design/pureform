import { createService } from "@pureform/fsm-core";
import * as carousel from "@pureform/machines/carousel";
import { afterEach, describe, expect, it, vi } from "vitest";

import { connectCarouselWeb, endCarouselInteractions } from "./carousel";

afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
});

describe("connectCarouselWeb", () => {
    it("renders control, prev/next triggers, indicators, spacing, snapType, snapAlign, and slidesPerPage styles (S11)", () => {
        const service = createService(carousel.machine, {
            props: {
                id: "car-s11",
                slideCount: 6,
                slidesPerPage: 2,
                slidesPerMove: 2,
                spacing: "12px",
                snapType: "proximity",
                translations: {
                    root: "Featured items",
                    prevTrigger: "Back",
                    nextTrigger: "Forward",
                    indicator: (i) => `Page ${i + 1}`,
                    item: (i, count) => `Card ${i + 1}/${count}`,
                },
            },
        });
        service.start();

        const api = connectCarouselWeb(service);
        expect(api.getRootProps()["aria-label"]).toBe("Featured items");

        const groupProps = api.getItemGroupProps();
        const groupStyle = groupProps.style as Record<string, unknown>;
        expect(groupStyle.gap).toBe("12px");
        expect(groupStyle.scrollSnapType).toBe("x proximity");

        const itemProps = api.getItemProps({ index: 0, snapAlign: "center" });
        expect(itemProps["aria-label"]).toBe("Card 1/6");
        expect(
            (itemProps.style as Record<string, unknown>).scrollSnapAlign,
        ).toBe("center");
        expect((itemProps.style as Record<string, unknown>).flex).toBe(
            "0 0 calc((100% - 12px * 1) / 2)",
        );

        const controlProps = api.getControlProps();
        expect(controlProps["data-part"]).toBe("control");

        const prevProps = api.getPrevTriggerProps();
        expect(prevProps["aria-label"]).toBe("Back");
        expect(prevProps.disabled).toBe(true);

        const nextProps = api.getNextTriggerProps();
        expect(nextProps["aria-label"]).toBe("Forward");
        expect(nextProps.disabled).toBe(false);
        (nextProps.onClick as () => void)();
        expect(connectCarouselWeb(service).page).toBe(2);

        const indicatorGroup = api.getIndicatorGroupProps();
        expect(indicatorGroup["data-part"]).toBe("indicator-group");
        expect(indicatorGroup.role).toBe("tablist");

        const ind0 = connectCarouselWeb(service).getIndicatorProps({
            index: 0,
        });
        expect(ind0["aria-label"]).toBe("Page 1");
        expect(ind0["aria-selected"]).toBe(false);
        (ind0.onClick as () => void)();
        expect(connectCarouselWeb(service).page).toBe(0);

        // readOnly indicator ignores click
        const indReadOnly = connectCarouselWeb(service).getIndicatorProps({
            index: 2,
            readOnly: true,
        });
        (indReadOnly.onClick as () => void)();
        expect(connectCarouselWeb(service).page).toBe(0);

        service.stop();
    });

    it("runs autoplay timer, pauses on hover/focus, toggles via autoplay trigger, and cleans up on stop (S12)", () => {
        vi.useFakeTimers();

        const service = createService(carousel.machine, {
            props: {
                id: "car-auto",
                slideCount: 3,
                loop: true,
                autoplay: { delay: 500 },
            },
        });
        service.start();

        const api = connectCarouselWeb(service);
        const autoplayBtn = api.getAutoplayTriggerProps();
        expect(autoplayBtn["data-part"]).toBe("autoplay-trigger");
        expect(autoplayBtn["aria-pressed"]).toBe(true);

        vi.advanceTimersByTime(500);
        expect(connectCarouselWeb(service).page).toBe(1);

        // Pause on hover
        const rootProps = connectCarouselWeb(service).getRootProps();
        (rootProps.onPointerEnter as () => void)();
        vi.advanceTimersByTime(1500);
        expect(connectCarouselWeb(service).page).toBe(1);

        // Resume on pointer leave
        (rootProps.onPointerLeave as () => void)();
        vi.advanceTimersByTime(500);
        expect(connectCarouselWeb(service).page).toBe(2);

        // Pause on focus, resume on blur
        (rootProps.onFocus as () => void)();
        vi.advanceTimersByTime(1000);
        expect(connectCarouselWeb(service).page).toBe(2);

        (rootProps.onBlur as (e: FocusEvent) => void)({
            currentTarget: null,
            relatedTarget: null,
        } as unknown as FocusEvent);
        vi.advanceTimersByTime(500);
        expect(connectCarouselWeb(service).page).toBe(0);

        // Toggle via autoplay trigger button pauses
        (
            connectCarouselWeb(service).getAutoplayTriggerProps()
                .onClick as () => void
        )();
        expect(connectCarouselWeb(service).isPlaying).toBe(false);
        vi.advanceTimersByTime(1000);
        expect(connectCarouselWeb(service).page).toBe(0);

        // Start playing again, then stop service -> timer cleaned up
        connectCarouselWeb(service).play();
        service.stop();
        vi.advanceTimersByTime(2000);
        expect(service.context.get("page")).toBe(0);
    });

    it("tracks slidesInView via IntersectionObserver and disconnects on unmount and stop (S12)", async () => {
        const disconnectSpy = vi.fn();
        let capturedCallback: IntersectionObserverCallback | null = null;

        class MockIntersectionObserver {
            readonly root: Element | Document | null;
            readonly rootMargin = "0px";
            readonly scrollMargin = "0px";
            readonly thresholds: readonly number[];
            constructor(
                cb: IntersectionObserverCallback,
                options?: IntersectionObserverInit,
            ) {
                capturedCallback = cb;
                this.root = options?.root ?? null;
                this.thresholds = Array.isArray(options?.threshold)
                    ? options.threshold
                    : [options?.threshold ?? 0];
            }
            observe() {}
            unobserve() {}
            disconnect() {
                disconnectSpy();
            }
            takeRecords(): IntersectionObserverEntry[] {
                return [];
            }
        }

        const originalIO = globalThis.IntersectionObserver;
        globalThis.IntersectionObserver =
            MockIntersectionObserver as unknown as typeof IntersectionObserver;

        try {
            const service = createService(carousel.machine, {
                props: {
                    id: "car-io",
                    slideCount: 3,
                    inViewThreshold: 0.75,
                },
            });
            service.start();

            const group = document.createElement("div");
            group.id = "carousel:car-io:item-group";
            const item0 = document.createElement("div");
            item0.setAttribute("data-part", "item");
            item0.dataset.index = "0";
            const item1 = document.createElement("div");
            item1.setAttribute("data-part", "item");
            item1.dataset.index = "1";
            group.append(item0, item1);
            document.body.appendChild(group);

            const api = connectCarouselWeb(service);
            const groupRef = api.getItemGroupProps().ref as (
                el: HTMLElement | null,
            ) => void;
            groupRef(group);

            expect(capturedCallback).not.toBeNull();
            capturedCallback!(
                [
                    {
                        target: item0,
                        isIntersecting: false,
                    } as unknown as IntersectionObserverEntry,
                    {
                        target: item1,
                        isIntersecting: true,
                    } as unknown as IntersectionObserverEntry,
                ],
                {} as IntersectionObserver,
            );

            expect(connectCarouselWeb(service).slidesInView).toEqual([1]);
            expect(connectCarouselWeb(service).isInView(1)).toBe(true);
            expect(connectCarouselWeb(service).isInView(0)).toBe(false);
            expect(
                connectCarouselWeb(service).getItemProps({ index: 1 })[
                    "data-inview"
                ],
            ).toBe("");

            // Unmount disconnects observer
            groupRef(null);
            expect(disconnectSpy).toHaveBeenCalledTimes(1);

            // Remount and stop service -> disconnects observer again
            groupRef(group);
            service.stop();
            expect(disconnectSpy).toHaveBeenCalledTimes(2);
            endCarouselInteractions(service);
        } finally {
            globalThis.IntersectionObserver = originalIO;
        }
    });

    it("supports roving tabIndex and arrow-key navigation on indicator tabs", () => {
        const service = createService(carousel.machine, {
            props: {
                id: "car-tabs",
                slideCount: 3,
                orientation: "horizontal",
            },
        });
        service.start();

        const group = document.createElement("div");
        group.setAttribute("data-part", "indicator-group");
        const buttons = [0, 1, 2].map((index) => {
            const btn = document.createElement("button");
            btn.setAttribute("data-part", "indicator");
            btn.dataset.index = String(index);
            group.appendChild(btn);
            return btn;
        });
        document.body.appendChild(group);

        const api = connectCarouselWeb(service);
        const tab0 = api.getIndicatorProps({ index: 0 });
        const tab1 = api.getIndicatorProps({ index: 1 });
        expect(tab0.tabIndex).toBe(0);
        expect(tab1.tabIndex).toBe(-1);

        const preventDefault = vi.fn();
        (tab0.onKeyDown as (e: KeyboardEvent) => void)({
            key: "ArrowRight",
            defaultPrevented: false,
            preventDefault,
            currentTarget: buttons[0],
        } as unknown as KeyboardEvent);

        expect(preventDefault).toHaveBeenCalledTimes(1);
        expect(connectCarouselWeb(service).page).toBe(1);
        expect(document.activeElement).toBe(buttons[1]);
        service.stop();
    });

    it("refreshes autoplay scroll axis when orientation changes without changing delay", () => {
        vi.useFakeTimers();
        const service = createService(carousel.machine, {
            props: {
                id: "car-orient-autoplay",
                slideCount: 3,
                orientation: "horizontal",
                autoplay: { delay: 500 },
            },
        });
        service.start();

        const group = document.createElement("div");
        group.id = "carousel:car-orient-autoplay:item-group";
        group.style.cssText =
            "width:100px;height:100px;overflow:auto;display:flex;flex-direction:column;";
        const scrollToSpy = vi.fn();
        group.scrollTo = scrollToSpy;
        for (let i = 0; i < 3; i++) {
            const item = document.createElement("div");
            item.setAttribute("data-part", "item");
            item.style.cssText = "width:100px;height:100px;flex:0 0 auto;";
            group.appendChild(item);
        }
        document.body.appendChild(group);

        connectCarouselWeb(service);

        // Change orientation to vertical while keeping delay 500
        service.updateProps({
            id: "car-orient-autoplay",
            slideCount: 3,
            orientation: "vertical",
            autoplay: { delay: 500 },
        });
        connectCarouselWeb(service);

        vi.advanceTimersByTime(500);
        expect(scrollToSpy).toHaveBeenCalledWith(
            expect.objectContaining({ top: 100 }),
        );

        endCarouselInteractions(service);
        service.stop();
        vi.useRealTimers();
    });

    it("wraps item arrow-key navigation when loop is true and clamps when false", () => {
        const setup = (loop: boolean) => {
            const service = createService(carousel.machine, {
                props: { id: `car-loop-${loop}`, slideCount: 3, loop },
            });
            service.start();
            const group = document.createElement("div");
            group.id = `carousel:car-loop-${loop}:item-group`;
            group.scrollTo = vi.fn();
            const masks = [0, 1, 2].map(() => {
                const item = document.createElement("div");
                item.setAttribute("data-part", "item");
                const mask = document.createElement("button");
                mask.setAttribute("data-part", "mask");
                item.appendChild(mask);
                group.appendChild(item);
                return mask;
            });
            document.body.appendChild(group);
            return { service, group, masks };
        };

        const looping = setup(true);
        const loopKey = connectCarouselWeb(looping.service).getItemGroupProps()
            .onKeyDown as (e: KeyboardEvent) => void;
        loopKey({
            key: "ArrowLeft",
            defaultPrevented: false,
            preventDefault: vi.fn(),
            currentTarget: looping.group,
            target: looping.masks[0],
        } as unknown as KeyboardEvent);
        expect(connectCarouselWeb(looping.service).page).toBe(2);
        expect(document.activeElement).toBe(looping.masks[2]);

        loopKey({
            key: "ArrowRight",
            defaultPrevented: false,
            preventDefault: vi.fn(),
            currentTarget: looping.group,
            target: looping.masks[2],
        } as unknown as KeyboardEvent);
        expect(connectCarouselWeb(looping.service).page).toBe(0);
        expect(document.activeElement).toBe(looping.masks[0]);
        looping.service.stop();

        const clamped = setup(false);
        const clampKey = connectCarouselWeb(clamped.service).getItemGroupProps()
            .onKeyDown as (e: KeyboardEvent) => void;
        clampKey({
            key: "ArrowLeft",
            defaultPrevented: false,
            preventDefault: vi.fn(),
            currentTarget: clamped.group,
            target: clamped.masks[0],
        } as unknown as KeyboardEvent);
        expect(connectCarouselWeb(clamped.service).page).toBe(0);
        clamped.service.stop();
    });
});
