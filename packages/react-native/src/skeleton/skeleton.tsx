// The skeleton: a loading placeholder view with pulse, shimmer, or static animation and
// rectangle, text, or circle shapes, revealing its children once `loading` becomes false.

import { skeletonAnatomy } from "@pureform/anatomy";
import type { TestIdOverride } from "@pureform/anatomy";
import { skeletonSelection } from "@pureform/binding-core";
import type {
    SkeletonBehaviorProps,
    SkeletonPart,
    SkeletonVariantProps,
} from "@pureform/binding-core";
import { useMachine } from "@pureform/fsm-react-native";
import * as skeleton from "@pureform/machines/skeleton";
import { useTokens } from "@pureform/rn-adapter/react";
import { type ReactNode, useId } from "react";

import { testIdOf, withEngine } from "../parts";
import { useEngine } from "../provider";
import { useNativeSlotReader } from "../slot-props";
import type { NativeSlotProps } from "../slot-props";
import { useComponentSlots } from "../styles";

/** What each part renders as, for its keyed `style` and `slotProps`. */
export interface SkeletonHosts {
    readonly root: "View";
    readonly placeholder: "View";
    readonly shimmer: "View";
    readonly content: "View";
}

export interface SkeletonProps
    extends
        SkeletonVariantProps,
        Omit<SkeletonBehaviorProps, "ids">,
        NativeSlotProps<SkeletonHosts> {
    readonly children?: ReactNode;
    readonly testId?: TestIdOverride<SkeletonPart> | undefined;
}

function SkeletonImpl(props: SkeletonProps): ReactNode {
    const machineId = useId();
    const nativeSlots = useNativeSlotReader("skeleton");
    const engine = useEngine();
    const service = useMachine(skeleton.machine, {
        id: machineId,
        loading: props.loading,
        defaultLoading: props.defaultLoading,
        onLoadingChange: props.onLoadingChange,
        label: props.label,
    });
    const loading = skeleton.createApi(service).loading;
    const {
        selected,
        styles: s,
        views: v,
    } = useComponentSlots<SkeletonPart>(
        "skeleton",
        skeletonSelection(props, loading) as Record<string, unknown>,
        undefined,
        undefined,
        { keyframes: loading },
    );
    const tokens = useTokens();
    const Drawing = engine.Drawing;
    const hasDrawing = Boolean(Drawing && selected.drawings.shimmer);
    const shimmerFallback = !hasDrawing
        ? (props.tokens?.shimmerColor ??
          tokens["skeleton.shimmerColor"] ??
          tokens["colors.surfaceContainerLow"])
        : undefined;
    const id = (part: SkeletonPart) =>
        testIdOf(skeletonAnatomy, part, props.testId);
    const slot = nativeSlots(props);
    return (
        <v.root.View
            {...slot.props("root")}
            accessibilityState={{ busy: loading }}
            {...(loading && props.label
                ? { role: "status" as const, "aria-label": props.label }
                : {})}
            style={slot.style("root", s.root)}
            testID={id("root")}
        >
            <v.placeholder.View
                {...slot.props("placeholder")}
                aria-hidden
                importantForAccessibility="no-hide-descendants"
                style={slot.style("placeholder", s.placeholder)}
                testID={id("placeholder")}
            >
                <v.shimmer.View
                    {...slot.props("shimmer")}
                    aria-hidden
                    importantForAccessibility="no-hide-descendants"
                    style={slot.style(
                        "shimmer",
                        typeof shimmerFallback === "string"
                            ? [s.shimmer, { backgroundColor: shimmerFallback }]
                            : s.shimmer,
                    )}
                    testID={id("shimmer")}
                >
                    {Drawing && selected.drawings.shimmer ? (
                        <Drawing drawing={selected.drawings.shimmer} />
                    ) : null}
                </v.shimmer.View>
            </v.placeholder.View>
            <v.content.View
                {...slot.props("content")}
                aria-hidden={loading || undefined}
                importantForAccessibility={
                    loading ? "no-hide-descendants" : "auto"
                }
                style={slot.style("content", s.content)}
                testID={id("content")}
            >
                {props.children}
            </v.content.View>
        </v.root.View>
    );
}

/** Loading placeholder: `<Skeleton shape="text" />` or `<Skeleton loading={busy}>...</Skeleton>`. */
export const Skeleton = withEngine(SkeletonImpl, "Skeleton");
