// State transitions: each property with a transition moves from the value on screen to its
// new one through Animated, and each step of a transform moves on its own. A value stays plain
// until it first changes, so a component that mounts and never changes makes no animated values.

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Animated, I18nManager, Platform } from "react-native";

import { resolveLayoutRtl } from "../direction";
import {
    CORNER_RADII,
    LOGICAL_CORNER_RADII,
    animatable,
    blend,
    cornerCounterpart,
    cornerFallback,
    expandTransitions,
    interpolates,
    sameUnits,
    stops,
} from "../motion";
import type { Style } from "../select";
import type { Concrete, Transition } from "../values";
import { animate } from "./curve";

// One value in motion: where it's going from and to, and how far along it is.
interface Track {
    progress: Animated.Value;
    from: Concrete;
    to: Concrete;
    at: number;
    animation?: Animated.CompositeAnimation | undefined;
}

// A change waiting to start once the render commits.
interface Pending {
    key: string;
    track: Track;
    transition: Transition;
    previous: Animated.CompositeAnimation | undefined;
    previousProgress: Animated.Value | undefined;
}

// A progress value whose listener keeps its track's `at` current, for interruptions.
const progressOf = (start: number, track: () => Track): Animated.Value => {
    const progress = new Animated.Value(start);
    progress.addListener(({ value }) => {
        if (track().progress === progress) track().at = value;
    });
    return progress;
};

/** A function that puts a slot's transitioned values into its animated style. Changes start
 *  once the render commits, since a live animated value can't change during render (the
 *  views bound to it would update mid-render). */
export const useTransitions = () => {
    const [, setReleaseTick] = useState(0);
    const tracks = useRef(new Map<string, Track>());
    // Each value that hasn't moved yet, as it was last drawn.
    const still = useRef(new Map<string, Concrete>());
    const mounted = useRef(new Set<string>());
    // Last rendered style per slot, so newly added corner overrides seed from the prior effective corner.
    const lastStyle = useRef(new Map<string, Style>());
    const renderStyles = new Map<string, Style>();
    const renderTracks = new Map<string, Track>();
    const renderTrackDeletes = new Set<string>();
    const renderStill = new Map<string, Concrete | undefined>();
    const renderPending: Pending[] = [];
    const renderStale: Track[] = [];

    const readTrack = (key: string): Track | undefined =>
        renderTrackDeletes.has(key)
            ? undefined
            : (renderTracks.get(key) ?? tracks.current.get(key));

    const readStill = (key: string): Concrete | undefined =>
        renderStill.has(key) ? renderStill.get(key) : still.current.get(key);

    // One value under a transition: the animated value, or the target where it can't move.
    const drive = (
        key: string,
        target: Concrete,
        transition: Transition,
        parent: Style | undefined,
    ): unknown => {
        const to = animatable(target);
        let track = readTrack(key);
        if (!track) {
            const drawn = readStill(key);
            renderStill.set(key, to);
            if (drawn === undefined || drawn === to) return target;
            // Its first change: it moves from where it was drawn.
            renderStill.set(key, undefined);
            const created: Track = {
                progress: progressOf(0, () => created),
                from: drawn,
                to,
                at: 0,
            };
            track = created;
            renderTrackDeletes.delete(key);
            renderTracks.set(key, track);
            renderPending.push({
                key,
                track,
                transition,
                previous: undefined,
                previousProgress: undefined,
            });
        } else if (track.to !== to) {
            // Start from what's on screen, so an interrupted change doesn't jump.
            const previous = track;
            const created: Track = {
                progress: progressOf(0, () => created),
                from: blend(previous.from, previous.to, previous.at),
                to,
                at: 0,
            };
            track = created;
            renderTrackDeletes.delete(key);
            renderTracks.set(key, track);
            renderPending.push({
                key,
                track,
                transition,
                previous: previous.animation,
                previousProgress: previous.progress,
            });
        }
        const [from, end] = sameUnits(
            transition.property,
            track.from,
            track.to,
            parent,
        );
        if (!interpolates(from, end)) return target;
        const { inputRange, outputRange } = stops(from, end);
        return track.progress.interpolate({
            inputRange,
            // Both numbers or both strings, which `interpolates` checked.
            outputRange: outputRange as unknown as number[],
        });
    };

    useLayoutEffect(() => {
        for (const [slot, style] of renderStyles) {
            mounted.current.add(slot);
            lastStyle.current.set(slot, style);
        }
        for (const old of renderStale) {
            old.animation?.stop();
            old.progress.removeAllListeners();
        }
        for (const key of renderTrackDeletes) {
            tracks.current.delete(key);
        }
        for (const [key, track] of renderTracks) {
            tracks.current.set(key, track);
        }
        for (const [key, value] of renderStill) {
            if (value === undefined) still.current.delete(key);
            else still.current.set(key, value);
        }
        for (const {
            key,
            track,
            transition,
            previous,
            previousProgress,
        } of renderPending) {
            previous?.stop();
            previousProgress?.removeAllListeners();
            // Colors and layout can't use the native driver, so transitions stay in JS.
            const animation = animate(track.progress, transition, false);
            track.animation = animation;
            animation.start(({ finished }) => {
                if (
                    finished &&
                    tracks.current.get(key) === track &&
                    track.animation === animation
                ) {
                    track.progress.removeAllListeners();
                    tracks.current.delete(key);
                    still.current.set(key, track.to);
                    const dot = key.indexOf(".");
                    if (dot >= 0) {
                        const slotName = key.slice(0, dot);
                        const propName = key.slice(dot + 1);
                        const slotStyle = lastStyle.current.get(slotName);
                        const isRemovedCorner =
                            (CORNER_RADII as readonly string[]).includes(
                                propName,
                            ) &&
                            slotStyle !== undefined &&
                            !(propName in slotStyle);
                        const hasPendingRemovedCorner =
                            propName === "borderRadius" &&
                            slotStyle !== undefined &&
                            (CORNER_RADII as readonly string[]).some(
                                (c) =>
                                    !(c in slotStyle) &&
                                    still.current.has(`${slotName}.${c}`),
                            );
                        if (isRemovedCorner || hasPendingRemovedCorner) {
                            setReleaseTick((n) => n + 1);
                        }
                    }
                }
            });
        }
    });

    useEffect(
        () => () => {
            for (const track of tracks.current.values()) {
                track.animation?.stop();
                track.progress.removeAllListeners();
            }
        },
        [],
    );

    return (
        slot: string,
        style: Style,
        transitions: readonly Transition[],
        animated: Record<string, unknown>,
        /** The parent slot's style, for percentages that move to or from pixels. */
        parent?: Style,
    ) => {
        const rtl = resolveLayoutRtl(style);
        const swapLeftRightInRtl =
            Platform.OS !== "web" &&
            (I18nManager.doLeftAndRightSwapInRTL ?? true);
        const active = [
            ...expandTransitions(transitions, style, rtl, swapLeftRightInRtl),
        ];
        const byProp = new Map<string, Transition>();
        for (const t of transitions) byProp.set(t.property, t);
        const radiusTransition = byProp.get("borderRadius");
        const isMounted = mounted.current.has(slot);
        renderStyles.set(slot, style);
        const prevStyle = lastStyle.current.get(slot);
        const shorthandKey = `${slot}.borderRadius`;
        const shorthandTrack = readTrack(shorthandKey);
        const prevShorthand =
            typeof prevStyle?.borderRadius === "number" ||
            typeof prevStyle?.borderRadius === "string"
                ? prevStyle.borderRadius
                : undefined;
        const shorthandDrawn = shorthandTrack
            ? blend(shorthandTrack.from, shorthandTrack.to, shorthandTrack.at)
            : (readStill(shorthandKey) ?? prevShorthand);
        const shorthandTarget: Concrete =
            typeof style.borderRadius === "number" ||
            typeof style.borderRadius === "string"
                ? style.borderRadius
                : 0;
        const cornerTargets = new Map<string, Concrete>();
        const activeProps = new Set(active.map((t) => t.property));
        for (const corner of CORNER_RADII) {
            const mate = cornerCounterpart(corner, rtl, swapLeftRightInRtl);
            const hasExplicit = activeProps.has(corner);
            const mateTransition = mate ? byProp.get(mate) : undefined;
            if (!radiusTransition && !hasExplicit && !mateTransition) continue;
            const cornerKey = `${slot}.${corner}`;
            const hasTracked =
                readTrack(cornerKey) !== undefined ||
                readStill(cornerKey) !== undefined;
            if (corner in style) {
                const mateKey = mate ? `${slot}.${mate}` : undefined;
                const mateTrack = mateKey ? readTrack(mateKey) : undefined;
                const mateDrawn = mateTrack
                    ? blend(mateTrack.from, mateTrack.to, mateTrack.at)
                    : mateKey
                      ? readStill(mateKey)
                      : undefined;
                const isLogical = (
                    LOGICAL_CORNER_RADII as readonly string[]
                ).includes(corner);
                const isFabric =
                    (globalThis as { nativeFabricUIManager?: unknown })
                        .nativeFabricUIManager != null;
                // Logical corners outrank physical on Android and iOS legacy Paper;
                // physical corners outrank logical on iOS Fabric and web.
                const logicalOutranksPhysical =
                    Platform.OS === "android" ||
                    (Platform.OS === "ios" && !isFabric);
                const mateWasHigherPrecedence = logicalOutranksPhysical
                    ? !isLogical
                    : isLogical;
                const prevMate =
                    mateWasHigherPrecedence &&
                    mate &&
                    !(mate in style) &&
                    prevStyle &&
                    (typeof prevStyle[mate] === "number" ||
                        typeof prevStyle[mate] === "string")
                        ? (prevStyle[mate] as Concrete)
                        : undefined;
                // When a higher-precedence counterpart (physical on iOS/web, logical on Android)
                // was just removed, reseed the remaining corner from the previously visible value
                // even when it was already tracked.
                if (prevMate !== undefined && isMounted) {
                    const existing = readTrack(cornerKey);
                    if (existing) {
                        renderStale.push(existing);
                        renderTrackDeletes.add(cornerKey);
                        renderTracks.delete(cornerKey);
                    }
                    renderStill.set(cornerKey, mateDrawn ?? prevMate);
                } else if (!hasTracked && isMounted) {
                    // Newly added corner override (or newly enabled transition on an existing corner)
                    // seeds from the previously effective corner value before falling back to
                    // its logical/physical counterpart, previous borderRadius, or 0.
                    const prevCorner =
                        prevStyle &&
                        (typeof prevStyle[corner] === "number" ||
                            typeof prevStyle[corner] === "string")
                            ? (prevStyle[corner] as Concrete)
                            : undefined;
                    const seed =
                        prevCorner ??
                        mateDrawn ??
                        (prevStyle
                            ? cornerFallback(
                                  corner,
                                  prevStyle,
                                  shorthandDrawn ?? 0,
                                  rtl,
                                  swapLeftRightInRtl,
                              )
                            : (shorthandDrawn ?? 0));
                    renderStill.set(cornerKey, seed);
                }
            } else if (hasTracked) {
                if (mate && mate in style) {
                    // Counterpart takes precedence; expandTransitions has already mapped any
                    // explicit transition to the active counterpart, so drop this removed key.
                    continue;
                }
                const fallbackTarget = cornerFallback(
                    corner,
                    style,
                    shorthandTarget,
                    rtl,
                    swapLeftRightInRtl,
                );
                const shorthandWillAnimate =
                    radiusTransition !== undefined &&
                    "borderRadius" in style &&
                    readStill(shorthandKey) !== undefined &&
                    readStill(shorthandKey) !== shorthandTarget;
                // Once a removed corner has finished returning to its fallback value (and any
                // concurrent or incoming `borderRadius` shorthand track has also settled), release
                // it so a stale synthetic corner does not linger and mask future `borderRadius` animations.
                if (
                    readTrack(cornerKey) === undefined &&
                    readTrack(shorthandKey) === undefined &&
                    !shorthandWillAnimate &&
                    readStill(cornerKey) === fallbackTarget
                ) {
                    renderStill.set(cornerKey, undefined);
                    continue;
                }
                // Removed corner override animates back to its logical/physical counterpart or
                // borderRadius shorthand (or 0), preserving explicit or counterpart transition timing.
                const fallbackTransition = mateTransition ?? radiusTransition;
                if (!hasExplicit && fallbackTransition) {
                    active.push({ ...fallbackTransition, property: corner });
                    activeProps.add(corner);
                }
                cornerTargets.set(corner, fallbackTarget);
            }
        }
        // A property out from under its transition (a slider's handle while it's dragged)
        // forgets where it was, so when the transition returns it starts from where it is.
        const moving = new Set(active.map((t) => `${slot}.${t.property}`));
        const gone = (key: string) =>
            key.startsWith(`${slot}.`) &&
            !moving.has(`${slot}.${key.slice(slot.length + 1).split(".")[0]!}`);
        for (const key of still.current.keys()) {
            if (gone(key)) renderStill.set(key, undefined);
        }
        for (const key of renderStill.keys()) {
            if (gone(key)) renderStill.set(key, undefined);
        }
        for (const [key, track] of tracks.current) {
            if (!gone(key)) continue;
            renderStale.push(track);
            renderTrackDeletes.add(key);
            renderTracks.delete(key);
        }
        for (const transition of active) {
            const target =
                style[transition.property] ??
                cornerTargets.get(transition.property);
            const key = `${slot}.${transition.property}`;
            if (typeof target === "number" || typeof target === "string") {
                animated[transition.property] = drive(
                    key,
                    target,
                    transition,
                    parent,
                );
            } else if (
                transition.property === "transform" &&
                Array.isArray(target)
            ) {
                // Each step moves on its own, as CSS interpolates transforms of one shape.
                animated.transform = (target as Record<string, Concrete>[]).map(
                    (step, index) =>
                        Object.fromEntries(
                            Object.entries(step).map(([name, value]) => [
                                name,
                                drive(
                                    `${key}.${index}.${name}`,
                                    value,
                                    transition,
                                    parent,
                                ),
                            ]),
                        ),
                );
            }
        }
    };
};
