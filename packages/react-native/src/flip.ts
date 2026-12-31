// React Native FLIP & container-transform hooks built on `@pureform/animate-react-native`.
// Mirrors the web binding's flip helpers so container morphs use the same theme spring roles,
// inversion math, counter-scale, and reduced-motion degradation on the native driver thread.

import { flipDriverConfig, measureRect } from "@pureform/animate-react-native";
import type {
    FlipAnchor,
    MeasurableNode,
    Rect,
} from "@pureform/animate-react-native";
import type { SpringNode } from "@pureform/core/ast";
import type { ThemeValues } from "@pureform/rn-adapter/factory";
import { useReducedMotion, useTokens } from "@pureform/rn-adapter/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Animated } from "react-native";

const FALLBACK_SPRINGS: Record<string, SpringNode> = {
    spatialFast: { type: "spring", stiffness: 1400, damping: 0.9, mass: 1 },
    spatialDefault: { type: "spring", stiffness: 700, damping: 0.9, mass: 1 },
    spatialSlow: { type: "spring", stiffness: 300, damping: 0.9, mass: 1 },
    effectsFast: { type: "spring", stiffness: 3800, damping: 1, mass: 1 },
    effectsDefault: { type: "spring", stiffness: 1600, damping: 1, mass: 1 },
    effectsSlow: { type: "spring", stiffness: 800, damping: 1, mass: 1 },
};

export type NativeSpringRole =
    | "spatialFast"
    | "spatialDefault"
    | "spatialSlow"
    | "effectsFast"
    | "effectsDefault"
    | "effectsSlow";

/** Resolve a spring role from `useTokens()`, falling back to M3 Expressive defaults. */
export const resolveNativeSpring = (
    tokens: ThemeValues,
    role: NativeSpringRole = "spatialDefault",
): SpringNode => {
    const fallback = FALLBACK_SPRINGS[role] ?? FALLBACK_SPRINGS.spatialDefault!;
    const stiffness = Number(tokens[`springs.${role}.stiffness`]);
    const damping = Number(tokens[`springs.${role}.damping`]);
    const mass = Number(tokens[`springs.${role}.mass`]);
    if (
        Number.isFinite(stiffness) &&
        stiffness > 0 &&
        Number.isFinite(damping) &&
        damping >= 0 &&
        Number.isFinite(mass) &&
        mass > 0
    ) {
        return { type: "spring", stiffness, damping, mass };
    }
    return fallback;
};

export interface UseFlipOptions {
    readonly role?: NativeSpringRole;
    readonly anchor?: FlipAnchor;
}

type LocalMeasurable = MeasurableNode & {
    measure?(
        callback: (
            x: number,
            y: number,
            width: number,
            height: number,
            pageX: number,
            pageY: number,
        ) => void,
    ): void;
};

const measureLocalRect = (
    node: LocalMeasurable | null | undefined,
): Promise<Rect | null> =>
    new Promise((resolve) => {
        if (!node || typeof node.measure !== "function") {
            resolve(null);
            return;
        }
        node.measure((x, y, width, height) => {
            resolve(width > 0 && height > 0 ? { x, y, width, height } : null);
        });
    });

/** GPU-composited (`useNativeDriver: true`) FLIP hook for React Native containers whose bounds
 *  change when `key` changes (e.g. `NavigationRail`, `ButtonGroup`, extended `Fab`). */
export function useFlip<T extends MeasurableNode = MeasurableNode>(
    key: unknown,
    options: UseFlipOptions = {},
) {
    const tokens = useTokens();
    const reducedMotion = useReducedMotion();
    const ref = useRef<T | null>(null);
    const lastRect = useRef<Rect | null>(null);
    const lastLocalRect = useRef<Rect | null>(null);
    const explicitlyCaptured = useRef(false);

    const [values] = useState(() => ({
        tx: new Animated.Value(0),
        ty: new Animated.Value(0),
        sx: new Animated.Value(1),
        sy: new Animated.Value(1),
    }));
    const { tx, ty, sx, sy } = values;

    const capture = useCallback(async () => {
        const [rect, local] = await Promise.all([
            measureRect(ref.current),
            measureLocalRect(ref.current as LocalMeasurable | null),
        ]);
        if (rect) {
            lastRect.current = rect;
            explicitlyCaptured.current = true;
        }
        if (local) lastLocalRect.current = local;
        return rect;
    }, []);

    const activeAnim = useRef<Animated.CompositeAnimation | null>(null);

    useEffect(() => {
        let cancelled = false;
        activeAnim.current?.stop();
        activeAnim.current = null;
        tx.setValue(0);
        ty.setValue(0);
        sx.setValue(1);
        sy.setValue(1);

        const prevWindow = lastRect.current;
        const prevLocal = lastLocalRect.current;
        const hadCapture = explicitlyCaptured.current;
        explicitlyCaptured.current = false;
        void Promise.all([
            measureRect(ref.current),
            measureLocalRect(ref.current as LocalMeasurable | null),
        ]).then(([windowTo, localTo]) => {
            if (cancelled) return;
            if (windowTo) lastRect.current = windowTo;
            if (localTo) lastLocalRect.current = localTo;

            // With an explicit pre-change `capture()`, use window coordinates. Otherwise prefer
            // parent-relative `measure()` coordinates so fixed-edge expansions keep their prior
            // edge while remaining immune to ancestor ScrollView scrolling.
            let from: Rect | null = null;
            let to: Rect | null = null;
            if (hadCapture && prevWindow && windowTo) {
                from = prevWindow;
                to = windowTo;
            } else if (prevLocal && localTo) {
                from = prevLocal;
                to = localTo;
            } else if (prevWindow && windowTo) {
                const anchor = options.anchor ?? "center";
                from =
                    anchor === "top-left"
                        ? {
                              x: windowTo.x,
                              y: windowTo.y,
                              width: prevWindow.width,
                              height: prevWindow.height,
                          }
                        : {
                              x:
                                  windowTo.x +
                                  (windowTo.width - prevWindow.width) / 2,
                              y:
                                  windowTo.y +
                                  (windowTo.height - prevWindow.height) / 2,
                              width: prevWindow.width,
                              height: prevWindow.height,
                          };
                to = windowTo;
            }
            if (!from || !to) return;

            const spring = resolveNativeSpring(
                tokens,
                options.role ?? "spatialDefault",
            );
            const plan = flipDriverConfig(from, to, {
                spring,
                ...(options.anchor === undefined
                    ? {}
                    : { anchor: options.anchor }),
                reducedMotion,
            });
            if (plan.delta.isIdentity) return;

            tx.setValue(plan.delta.dx);
            ty.setValue(plan.delta.dy);
            sx.setValue(plan.delta.sx);
            sy.setValue(plan.delta.sy);

            const anim = Animated.parallel([
                Animated.spring(tx, { toValue: 0, ...plan.spring }),
                Animated.spring(ty, { toValue: 0, ...plan.spring }),
                Animated.spring(sx, { toValue: 1, ...plan.spring }),
                Animated.spring(sy, { toValue: 1, ...plan.spring }),
            ]);
            activeAnim.current = anim;
            anim.start(() => {
                if (activeAnim.current === anim) activeAnim.current = null;
            });
        });
        return () => {
            cancelled = true;
            activeAnim.current?.stop();
            activeAnim.current = null;
        };
    }, [
        key,
        options.anchor,
        options.role,
        reducedMotion,
        sx,
        sy,
        tokens,
        tx,
        ty,
    ]);

    return {
        ref,
        capture,
        animatedStyle: {
            transformOrigin:
                options.anchor === "top-left" ? "0% 0%" : "50% 50%",
            transform: [
                { translateX: tx },
                { translateY: ty },
                { scaleX: sx },
                { scaleY: sy },
            ],
        },
    };
}

export interface UseContainerTransformOptions {
    readonly role?: NativeSpringRole;
    readonly anchor?: FlipAnchor;
}

/** GPU-composited (`useNativeDriver: true`) container transform hook for React Native overlays
 *  opening from a measured source `fromRect` (e.g. `SearchBar` -> `SearchView`). */
export function useContainerTransform<
    T extends MeasurableNode = MeasurableNode,
>(
    fromRect: Rect | null | undefined,
    open: boolean,
    options: UseContainerTransformOptions = {},
) {
    const tokens = useTokens();
    const reducedMotion = useReducedMotion();
    const ref = useRef<T | null>(null);

    const [values] = useState(() => ({
        tx: new Animated.Value(0),
        ty: new Animated.Value(0),
        sx: new Animated.Value(1),
        sy: new Animated.Value(1),
        invSx: new Animated.Value(1),
        invSy: new Animated.Value(1),
        opacity: new Animated.Value(1),
    }));
    const { tx, ty, sx, sy, invSx, invSy, opacity } = values;

    const activeAnim = useRef<Animated.CompositeAnimation | null>(null);

    useEffect(() => {
        const resetTransforms = () => {
            tx.setValue(0);
            ty.setValue(0);
            sx.setValue(1);
            sy.setValue(1);
            invSx.setValue(1);
            invSy.setValue(1);
        };

        activeAnim.current?.stop();
        activeAnim.current = null;
        resetTransforms();
        opacity.setValue(1);

        if (!open || !fromRect) return;
        let cancelled = false;
        void measureRect(ref.current).then((to) => {
            if (cancelled || !to) return;
            const spring = resolveNativeSpring(
                tokens,
                options.role ?? "spatialDefault",
            );
            const plan = flipDriverConfig(fromRect, to, {
                spring,
                ...(options.anchor === undefined
                    ? {}
                    : { anchor: options.anchor }),
                reducedMotion,
            });
            if (plan.reducedMotion) {
                resetTransforms();
                opacity.setValue(0);
                const fadeAnim = Animated.timing(opacity, {
                    toValue: 1,
                    duration: 150,
                    useNativeDriver: true,
                });
                activeAnim.current = fadeAnim;
                fadeAnim.start(() => {
                    if (activeAnim.current === fadeAnim)
                        activeAnim.current = null;
                });
                return;
            }
            if (plan.delta.isIdentity) return;

            tx.setValue(plan.delta.dx);
            ty.setValue(plan.delta.dy);
            sx.setValue(plan.delta.sx);
            sy.setValue(plan.delta.sy);
            invSx.setValue(plan.counter.sx);
            invSy.setValue(plan.counter.sy);
            opacity.setValue(0);

            const anim = Animated.parallel([
                Animated.spring(tx, { toValue: 0, ...plan.spring }),
                Animated.spring(ty, { toValue: 0, ...plan.spring }),
                Animated.spring(sx, { toValue: 1, ...plan.spring }),
                Animated.spring(sy, { toValue: 1, ...plan.spring }),
                Animated.spring(invSx, { toValue: 1, ...plan.spring }),
                Animated.spring(invSy, { toValue: 1, ...plan.spring }),
                Animated.timing(opacity, {
                    toValue: 1,
                    duration: Math.min(180, plan.duration),
                    useNativeDriver: true,
                }),
            ]);
            activeAnim.current = anim;
            anim.start(() => {
                if (activeAnim.current === anim) activeAnim.current = null;
            });
        });
        return () => {
            cancelled = true;
            activeAnim.current?.stop();
            activeAnim.current = null;
        };
    }, [
        fromRect,
        invSx,
        invSy,
        open,
        opacity,
        options.anchor,
        options.role,
        reducedMotion,
        sx,
        sy,
        tokens,
        tx,
        ty,
    ]);

    return {
        ref,
        animatedStyle: {
            opacity,
            transformOrigin:
                options.anchor === "top-left" ? "0% 0%" : "50% 50%",
            transform: [
                { translateX: tx },
                { translateY: ty },
                { scaleX: sx },
                { scaleY: sy },
            ],
        },
        contentStyle: {
            transformOrigin:
                options.anchor === "top-left" ? "0% 0%" : "50% 50%",
            transform: [{ scaleX: invSx }, { scaleY: invSy }],
        },
    };
}
