// The carousel: a horizontal `ScrollView` of items, each a pressable mask (the rounded item people
// see) around its content. The row's layout and scroll size each item as on the web: its slot and
// content keep the large size, and its mask's width and offset follow the scroll, so the content
// stays put as the mask around it shrinks. The row snaps to each item's start; `page` scrolls it,
// at once under reduced motion.

import { carouselAnatomy } from "@pureform/anatomy";
import type { IndicationAnatomy, TestIdOverride } from "@pureform/anatomy";
import {
    CAROUSEL_SIZES,
    carouselItemSizes,
    carouselSelection,
} from "@pureform/binding-core";
import type {
    CarouselInstances,
    CarouselItem,
    CarouselItemInstance,
    CarouselItemSize,
    CarouselMetrics,
    CarouselPart,
    CarouselVariantProps,
    ChangeDetails,
} from "@pureform/binding-core";
import type { Indication } from "@pureform/binding-core/indication";
import { useMachine } from "@pureform/fsm-react-native";
import * as carousel from "@pureform/machines/carousel";
import { rovingIndex } from "@pureform/machines/interaction";
import { useReducedMotion } from "@pureform/rn-adapter/react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Platform, ScrollView } from "react-native";
import type {
    ScrollViewInstance,
    LayoutChangeEvent,
    NativeScrollEvent,
    NativeSyntheticEvent,
} from "react-native";

import { ownText } from "../icon-style";
import { useSurfaceIndication } from "../indication";
import { testIdOf, unselectable, withEngine } from "../parts";
import { useDirection } from "../provider";
import { resolveText } from "../resolve-text";
import { useNativeSlotReader } from "../slot-props";
import type { NativeSlotProps, PartSlots } from "../slot-props";
import { useComponentSlots } from "../styles";
import type { ComponentSlots } from "../styles";

const MASK_INDICATION = carouselAnatomy.indication![0] as IndicationAnatomy;

/** What each part renders as, for its keyed `style` and `slotProps`. */
export interface CarouselHosts {
    readonly item: "View";
    readonly mask: "Pressable";
    readonly content: "View";
    readonly root: "View";
    readonly itemGroup: "ScrollView";
}

/** The carousel's props, with `style` and `slotProps` keyed by part (an item's parts also by item,
 *  `CarouselItemInstance`). */
export interface CarouselProps
    extends
        CarouselVariantProps,
        NativeSlotProps<CarouselHosts, CarouselInstances<ReactNode>> {
    /** The items, in order. */
    readonly items: readonly CarouselItem<ReactNode>[];
    /** Its name, for assistive technology. */
    readonly "aria-label"?: string | undefined;
    /** A large item's width. @default 186 */
    readonly itemWidth?: number | undefined;
    /** Whether a mouse can drag the row (web parity). @default false */
    readonly allowMouseDrag?: boolean | undefined;
    /** Number of slides visible per page. @default 1 */
    readonly slidesPerPage?: number | undefined;
    /** Number of slides to advance per step. */
    readonly slidesPerMove?: number | "auto" | undefined;
    /** Whether navigation wraps around from the last slide to the first. @default false */
    readonly loop?: boolean | undefined;
    /** Auto-advance slides (`true` uses the default delay, or pass `{ delay }`). */
    readonly autoplay?: boolean | { readonly delay: number } | undefined;
    /** The item the row is snapped to. */
    readonly page?: number | undefined;
    readonly defaultPage?: number | undefined;
    readonly onPageChange?:
        | ((details: ChangeDetails<"page", number>) => void)
        | undefined;
    /** Called when an item is pressed, with its index. */
    readonly onItemPress?: ((index: number) => void) | undefined;
    readonly indication?: Indication | undefined;
    readonly testId?: TestIdOverride<CarouselPart> | undefined;
}

const number = (value: unknown): number =>
    typeof value === "number" ? value : 0;

interface ItemProps {
    readonly item: CarouselItem<ReactNode>;
    readonly index: number;
    /** Whether it's the current page's: `aria-current`, as the web's mask says. */
    readonly current: boolean;
    readonly size: CarouselItemSize;
    readonly selection: Record<string, unknown>;
    readonly indication: Indication | undefined;
    readonly onPress: ((index: number) => void) | undefined;
    readonly testId: TestIdOverride<CarouselPart> | undefined;
    readonly slot: PartSlots;
    /** Web only: the mask's ref, and the arrow keys moving focus between masks. */
    readonly maskRef: ((mask: unknown) => void) | undefined;
    readonly onKey: ((index: number, key: string) => boolean) | undefined;
    readonly onFocus: ((index: number) => void) | undefined;
}

function ItemImpl({
    item,
    index,
    current,
    size,
    selection,
    indication: given,
    onPress,
    testId,
    slot,
    maskRef,
    onKey,
    onFocus,
}: ItemProps): ReactNode {
    const indication = useSurfaceIndication(MASK_INDICATION, {
        indication: given,
        interactionSource: item.interactionSource,
        disabled: item.disabled,
    });
    const {
        styles: s,
        selected,
        views: v,
    }: ComponentSlots<CarouselPart> = useComponentSlots<CarouselPart>(
        "carousel",
        indication.select(selection),
        indication.states(item.disabled ? { disabled: true } : {}),
    );
    const id = (part: CarouselPart) => testIdOf(carouselAnatomy, part, testId);
    const each: CarouselItemInstance<ReactNode> | undefined =
        slot.each("item") || slot.each("mask") || slot.each("content")
            ? { index, item }
            : undefined;
    return (
        <v.item.View
            {...slot.props("item", each)}
            style={slot.style("item", { ...s.item, width: size.slot }, each)}
            testID={id("item")}
        >
            <v.mask.Pressable
                {...slot.props("mask", each)}
                ref={maskRef as never}
                {...(onKey
                    ? ({
                          onKeyDown: (event: {
                              nativeEvent: { key: string };
                              preventDefault?: () => void;
                          }) => {
                              if (onKey(index, event.nativeEvent.key))
                                  event.preventDefault?.();
                          },
                      } as object)
                    : {})}
                {...slot.with(
                    "mask",
                    {
                        ...indication.handlers,
                        onFocus: (
                            ...args: Parameters<
                                NonNullable<typeof indication.handlers.onFocus>
                            >
                        ) => {
                            indication.handlers.onFocus?.(...args);
                            onFocus?.(index);
                        },
                    },
                    each,
                )}
                role="button"
                {...(item["aria-label"] === undefined
                    ? {}
                    : { "aria-label": item["aria-label"] })}
                {...(current ? { "aria-current": true } : {})}
                disabled={item.disabled}
                onPress={slot.on(
                    "mask",
                    "onPress",
                    onPress ? () => onPress(index) : undefined,
                    each,
                )}
                style={slot.style(
                    "mask",
                    {
                        ...s.mask,
                        ...unselectable,
                        width: size.mask,
                        marginStart: size.offset,
                    },
                    each,
                )}
                testID={id("mask")}
            >
                <v.content.View
                    {...slot.props("content", each)}
                    style={slot.style(
                        "content",
                        {
                            ...s.content,
                            width: size.slot,
                        },
                        each,
                    )}
                    testID={id("content")}
                >
                    {resolveText(item.content, v.content, ownText(s.content))}
                </v.content.View>
                {indication.layer(selected)}
            </v.mask.Pressable>
        </v.item.View>
    );
}

const Item = withEngine(ItemImpl, "CarouselItem");

function CarouselImpl(props: CarouselProps): ReactNode {
    const nativeSlots = useNativeSlotReader("carousel");
    const selection = carouselSelection(props);
    const { styles: s, views: v } = useComponentSlots<CarouselPart>(
        "carousel",
        selection,
    );
    const reducedMotion = useReducedMotion();
    const generatedId = useId();
    const dir = useDirection();
    const service = useMachine(carousel.machine, {
        id: generatedId,
        dir,
        slideCount: props.items.length,
        slidesPerPage: props.slidesPerPage,
        slidesPerMove: props.slidesPerMove,
        loop: props.loop,
        autoplay: props.autoplay,
        page: props.page,
        defaultPage: props.defaultPage,
        reducedMotion,
        onPageChange: (details) => props.onPageChange?.({ page: details.page }),
    });
    const api = carousel.createApi(service);
    const page = api.page;
    const setPage = (next: number) => api.scrollTo(next);
    const serviceRef = useRef(service);
    serviceRef.current = service;
    const autoplayDelay =
        typeof props.autoplay === "object"
            ? (props.autoplay.delay ?? 4000)
            : 4000;
    useEffect(() => {
        if (!api.isPlaying || reducedMotion) return;
        const timer = setInterval(() => {
            serviceRef.current.send({ type: "AUTOPLAY.TICK" });
        }, autoplayDelay);
        return () => clearInterval(timer);
    }, [api.isPlaying, reducedMotion, autoplayDelay]);
    const [box, setBox] = useState<{ width: number; height: number }>();
    const [scroll, setScroll] = useState(0);
    const row = useRef<ScrollViewInstance>(null);
    const id = (part: CarouselPart) =>
        testIdOf(carouselAnatomy, part, props.testId);
    const slot = nativeSlots(props);
    const {
        gap: rawGap,
        paddingStart,
        paddingEnd,
        paddingLeft,
        paddingRight,
        alignItems,
        ...rowStyle
    } = s.itemGroup as Record<string, unknown>;
    const gap = number(rawGap);
    const padding = {
        start: number(paddingStart ?? paddingLeft),
        end: number(paddingEnd ?? paddingRight),
    };
    const itemWidth = props.itemWidth ?? CAROUSEL_SIZES.itemWidth;
    const metrics: CarouselMetrics | undefined = box && {
        viewport: Math.max(box.width - padding.start - padding.end, 0),
        height: box.height,
        gap,
        scroll,
    };
    const sizes = useMemo(
        () =>
            carouselItemSizes(
                {
                    layout: props.layout,
                    count: props.items.length,
                    itemWidth,
                    slidesPerPage: props.slidesPerPage,
                    aspectRatios: props.items.map((item) => item.aspectRatio),
                },
                metrics ?? {
                    viewport: itemWidth,
                    height: 0,
                    gap,
                    scroll: 0,
                },
            ),
        // oxlint-disable-next-line react-hooks/exhaustive-deps -- keyed by the metrics' fields, not the object's identity
        [
            props.layout,
            props.items,
            props.slidesPerPage,
            itemWidth,
            gap,
            metrics?.viewport,
            metrics?.height,
            metrics?.scroll,
        ],
    );
    // Where each item's slot starts along the row: the offsets it snaps to.
    const offsets = useMemo(() => {
        const starts: number[] = [];
        let at = 0;
        for (const size of sizes) {
            starts.push(at);
            at += size.slot + gap;
        }
        return starts;
    }, [sizes, gap]);
    const pageOf = (x: number) =>
        offsets.reduce(
            (closest, offset, index) =>
                Math.abs(offset - x) < Math.abs(offsets[closest]! - x)
                    ? index
                    : closest,
            0,
        );
    // Scroll to the page when it changes from outside the row or after a drag settles.
    const shown = useRef(page);
    const handledSettleTick = useRef(0);
    const [settleTick, setSettleTick] = useState(0);
    useEffect(() => {
        const settling = settleTick !== handledSettleTick.current;
        if (shown.current === page && !settling) return;
        shown.current = page;
        handledSettleTick.current = settleTick;
        row.current?.scrollTo({
            x: offsets[page] ?? 0,
            animated: !reducedMotion,
        });
    }, [page, offsets, reducedMotion, settleTick]);
    // On the web (react-native-web), as the web carousel's: the arrow keys, Home and End move
    // focus between the items and bring the focused one into view. Touch scrolling is untouched.
    const masks = useRef(new Map<number, { focus?: () => void }>());
    const rtl = dir === "rtl";
    const onKey = (index: number, key: string) => {
        const next = rovingIndex(key, index, props.items.length, {
            rtl,
            loop: Boolean(props.loop),
        });
        if (next === undefined) return false;
        masks.current.get(next)?.focus?.();
        shown.current = next;
        if (next !== page) setPage(next);
        row.current?.scrollTo({
            x: offsets[next] ?? 0,
            animated: !reducedMotion,
        });
        return true;
    };
    const onFocus = (index: number) => {
        const start = offsets[index] ?? 0;
        const end = start + (sizes[index]?.slot ?? 0);
        const viewport = metrics?.viewport;
        if (
            viewport !== undefined &&
            start >= scroll - 1 &&
            end <= scroll + viewport + 1
        ) {
            return;
        }
        if (viewport === undefined && index === shown.current) return;
        shown.current = index;
        if (index !== page) setPage(index);
        row.current?.scrollTo({
            x: start,
            animated: !reducedMotion,
        });
    };
    const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) =>
        setScroll(Math.abs(event.nativeEvent.contentOffset.x));
    const onSettle = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
        const next = pageOf(Math.abs(event.nativeEvent.contentOffset.x));
        shown.current = next;
        if (next !== page) setPage(next);
    };
    const dragRef = useRef<{
        pointerId: number | null;
        startX: number;
        scrollStart: number;
    }>({ pointerId: null, startX: 0, scrollStart: 0 });
    const [dragging, setDragging] = useState(false);
    const dragLatest = useRef({ page, pageOf, setPage });
    dragLatest.current = { page, pageOf, setPage };
    useEffect(() => {
        if (Platform.OS !== "web" || !props.allowMouseDrag) return;
        const node = (
            row.current as unknown as {
                getScrollableNode?: () => HTMLElement | null;
            }
        )?.getScrollableNode?.();
        if (!node) return;
        const resetDragStyles = (pointerId: number) => {
            dragRef.current.pointerId = null;
            node.style.scrollSnapType = "";
            node.style.userSelect = "";
            try {
                node.releasePointerCapture?.(pointerId);
            } catch {
                // Ignore if capture was already released.
            }
            setDragging(false);
        };
        const onPointerDown = (event: PointerEvent) => {
            if (event.pointerType !== "mouse" || event.button !== 0) return;
            dragRef.current = {
                pointerId: event.pointerId,
                startX: event.clientX,
                scrollStart: node.scrollLeft,
            };
            node.style.scrollSnapType = "none";
            node.style.userSelect = "none";
            node.setPointerCapture?.(event.pointerId);
            setDragging(true);
        };
        const onPointerMove = (event: PointerEvent) => {
            if (dragRef.current.pointerId !== event.pointerId) return;
            const delta = event.clientX - dragRef.current.startX;
            node.scrollLeft = dragRef.current.scrollStart - delta;
            setScroll(Math.abs(node.scrollLeft));
        };
        const finishDrag = (event: PointerEvent) => {
            if (dragRef.current.pointerId !== event.pointerId) return;
            resetDragStyles(event.pointerId);
            const latest = dragLatest.current;
            const landed = latest.pageOf(Math.abs(node.scrollLeft));
            shown.current = -1;
            if (landed !== latest.page) latest.setPage(landed);
            setSettleTick((tick) => tick + 1);
        };
        node.addEventListener("pointerdown", onPointerDown);
        node.addEventListener("pointermove", onPointerMove);
        node.addEventListener("pointerup", finishDrag);
        node.addEventListener("pointercancel", finishDrag);
        return () => {
            if (dragRef.current.pointerId !== null) {
                resetDragStyles(dragRef.current.pointerId);
            }
            node.removeEventListener("pointerdown", onPointerDown);
            node.removeEventListener("pointermove", onPointerMove);
            node.removeEventListener("pointerup", finishDrag);
            node.removeEventListener("pointercancel", finishDrag);
        };
    }, [props.allowMouseDrag]);
    return (
        <v.root.View
            {...slot.props("root")}
            role="region"
            aria-roledescription="carousel"
            {...(props["aria-label"] === undefined
                ? {}
                : { "aria-label": props["aria-label"] })}
            style={slot.style("root", s.root)}
            testID={id("root")}
        >
            <ScrollView
                {...slot.props("itemGroup")}
                ref={row}
                horizontal
                showsHorizontalScrollIndicator={false}
                snapToOffsets={offsets}
                decelerationRate="fast"
                scrollEventThrottle={16}
                onScroll={slot.on("itemGroup", "onScroll", onScroll)}
                onMomentumScrollEnd={slot.on(
                    "itemGroup",
                    "onMomentumScrollEnd",
                    // oxlint-disable-next-line react/refs -- slot.on wraps a handler that runs on the event, reading its refs then, not during render
                    onSettle,
                )}
                onScrollEndDrag={slot.on(
                    "itemGroup",
                    "onScrollEndDrag",
                    // oxlint-disable-next-line react/refs -- slot.on wraps a handler that runs on the event, reading its refs then, not during render
                    onSettle,
                )}
                onLayout={(event: LayoutChangeEvent) =>
                    setBox({
                        width: event.nativeEvent.layout.width,
                        height: event.nativeEvent.layout.height,
                    })
                }
                style={slot.style("itemGroup", {
                    ...rowStyle,
                    ...(Platform.OS === "web" && props.allowMouseDrag
                        ? ({ cursor: dragging ? "grabbing" : "grab" } as object)
                        : {}),
                })}
                contentContainerStyle={{
                    flexDirection: "row",
                    gap,
                    paddingStart: padding.start,
                    paddingEnd: padding.end,
                    ...(alignItems === undefined
                        ? {}
                        : { alignItems: alignItems as "stretch" }),
                }}
                testID={id("itemGroup")}
            >
                {props.items.map((item, index) => (
                    <Item
                        key={index}
                        item={item}
                        index={index}
                        current={index === page}
                        size={sizes[index]!}
                        selection={selection}
                        indication={props.indication}
                        onPress={props.onItemPress}
                        testId={props.testId}
                        slot={slot}
                        maskRef={
                            Platform.OS === "web"
                                ? (mask) => {
                                      if (mask) masks.current.set(index, mask);
                                      else masks.current.delete(index);
                                  }
                                : undefined
                        }
                        onKey={Platform.OS === "web" ? onKey : undefined}
                        onFocus={onFocus}
                    />
                ))}
            </ScrollView>
        </v.root.View>
    );
}

/** Material's carousel: `<Carousel aria-label="Trips" items={[{ content: <Image … />,
 *  "aria-label": "Lisbon" }, …]} />`, `layout` `multiBrowse` (the default), `hero`,
 *  `uncontained`, `multiAspect` or `fullScreen`. */
export const Carousel = withEngine(CarouselImpl, "Carousel");
