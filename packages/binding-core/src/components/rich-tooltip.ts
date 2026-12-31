// The rich tooltip's contract, shared by every binding: as the tooltip's, with a subhead and
// actions, and interactive by default. It runs on the `hover-card` machine so its interactive
// actions have proper focus/blur and dismissable-layer semantics without illegal `role="tooltip"`
// or `aria-describedby` bindings.

import type {
    PartName,
    richTooltipOverlayAnatomy,
    TestIdOverride,
} from "@pureform/anatomy";
import type { InstanceTokens, Selection } from "@pureform/styling";

import type { Unstyled } from "../parts";
import type { ReadyMadeActions, ReadyMadeTrigger } from "../trigger";
import type { TooltipBehaviorProps } from "./tooltip";
import { isInteractiveTooltip } from "./tooltip";

/** The rich tooltip's parts: the tooltip's, and `"subhead" | "actions"`. */
export type RichTooltipPart = PartName<typeof richTooltipOverlayAnatomy>;

/** The rich tooltip's instance tokens. */
export interface RichTooltipVariantProps {
    readonly tokens?: InstanceTokens<"richTooltip"> | undefined;
}

/** Everything Root takes for itself, besides the element's own props and `as`. */
export interface RichTooltipRootOwnProps
    extends RichTooltipVariantProps, TooltipBehaviorProps {
    /** A prefix for every part's test id, or ids by part. */
    readonly testId?: TestIdOverride<RichTooltipPart> | undefined;
    /** Every part, or some, without the registry's styles. */
    readonly unstyled?: Unstyled<RichTooltipPart> | undefined;
}

/** The keys of `RichTooltipRootOwnProps`, which Root keeps off its element. */
export const RICH_TOOLTIP_ROOT_PROPS = [
    "tokens",
    "openDelay",
    "closeDelay",
    "disabled",
    "interactive",
    "closeOnEscape",
    "closeOnClick",
    "positioning",
    "ids",
    "open",
    "defaultOpen",
    "onOpenChange",
    "testId",
    "unstyled",
] as const satisfies readonly (keyof RichTooltipRootOwnProps)[];

/** What the ready-made rich tooltip renders inside Root, in the framework's node type. */
export interface RichTooltipContentProps<Node> {
    /** What opens the tooltip: a label/node rendered inside a default `Button`, or a render
     *  function `(props) => Node`. `slotProps.trigger.as` also works even when `trigger` is
     *  omitted. */
    readonly trigger?: ReadyMadeTrigger<Node> | undefined;
    readonly subhead?: Node;
    readonly supportingText?: Node;
    /** Text buttons, or a render function `({ close }) => Node`. */
    readonly actions?: ReadyMadeActions<Node> | undefined;
    /** Whether to draw a caret pointing at the trigger. @control */
    readonly caret?: boolean | undefined;
}

/** The keys of `RichTooltipContentProps`. */
export const RICH_TOOLTIP_CONTENT_PROPS = [
    "trigger",
    "subhead",
    "supportingText",
    "actions",
    "caret",
] as const satisfies readonly (keyof RichTooltipContentProps<unknown>)[];

/** The rich tooltip's registry selection from Root's props. */
export const richTooltipSelection = (
    props: RichTooltipVariantProps,
): Selection<"richTooltip"> => ({ tokens: props.tokens });

/** Whether the pointer can move onto it: `interactive` when given, else true. */
export const isInteractiveRichTooltip = (
    props: Pick<TooltipBehaviorProps, "interactive">,
): boolean => isInteractiveTooltip(props, true);
