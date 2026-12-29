// The badge's contract, shared by every binding: the props Root takes for itself, how they map
// onto the selection, and Root's element props. A badge is a dot (`small`) or a short label or
// count (`large`, its children), named by `label`.

import type { badgeAnatomy, PartName, TestIdOverride } from "@pureform/anatomy";
import type { InstanceTokens, Selection } from "@pureform/styling";

import type { Unstyled } from "../parts";
import { isPresent } from "./content";
import type { VariantProp } from "./variants";

/** The badge's parts: `"root"`. */
export type BadgePart = PartName<typeof badgeAnatomy>;

/** The badge's variant groups and instance tokens. */
export interface BadgeVariantProps {
    /** @control */
    readonly size?: VariantProp<"badge", "size">;
    /** @control */
    readonly placement?: VariantProp<"badge", "placement">;
    readonly tokens?: InstanceTokens<"badge"> | undefined;
}

/** Everything Root takes for itself, besides the element's own props and `as`. */
export interface BadgeRootOwnProps extends BadgeVariantProps {
    /** What the badge says for assistive technology ("3 unread"). Left out, the badge is
     *  announced as its children, and a dot without a label is hidden.
     *  @control */
    readonly label?: string | undefined;
    /** A test id for Root, or ids by part. */
    readonly testId?: TestIdOverride<BadgePart> | undefined;
    /** Without the registry's styles. */
    readonly unstyled?: Unstyled<BadgePart> | undefined;
}

/** The keys of `BadgeRootOwnProps`, which Root keeps off its element. */
export const BADGE_ROOT_PROPS = [
    "size",
    "placement",
    "tokens",
    "label",
    "testId",
    "unstyled",
] as const satisfies readonly (keyof BadgeRootOwnProps)[];

/** The registry selection from Root's props. */
export const badgeSelection = (
    props: BadgeVariantProps,
): Selection<"badge"> => ({
    size: props.size,
    placement: props.placement,
    tokens: props.tokens,
});

/** Root's element props: a label names it (`role="img"`); a dot without one is hidden from
 *  assistive technology. A large badge without a label is its children's text. */
export const badgeRootProps = (
    props: Pick<BadgeRootOwnProps, "size" | "label">,
) =>
    props.label !== undefined
        ? { role: "img" as const, "aria-label": props.label }
        : props.size === "small"
          ? { "aria-hidden": "true" as const }
          : {};

/** A badge on a navigation or tab item: `true` for a dot, text or a number for a large badge,
 *  or an object to set `label`, `size`, or `placement` explicitly. */
export type ItemBadge<Node = unknown> =
    | boolean
    | number
    | string
    | {
          readonly content?: Node;
          readonly label?: string | undefined;
          readonly size?: "small" | "large" | undefined;
          readonly placement?: "anchored" | "flow" | undefined;
      };

/** Resolved badge props for rendering `<Badge>` on an item. */
export interface ResolvedItemBadge<Node = unknown> {
    readonly size: "small" | "large";
    readonly placement: "anchored" | "flow";
    readonly label?: string | undefined;
    readonly content?: Node;
}

/** Normalizes an item's `badge` shorthand into `<Badge>` props, or `undefined` when absent/false. */
export const resolveItemBadge = <Node = unknown>(
    badge: ItemBadge<Node> | undefined,
    defaultPlacement: "anchored" | "flow",
): ResolvedItemBadge<Node> | undefined => {
    if (badge === undefined || badge === false) return undefined;
    if (badge === true) {
        return { size: "small", placement: defaultPlacement };
    }
    if (typeof badge === "number" || typeof badge === "string") {
        return {
            size: "large",
            placement: defaultPlacement,
            content: String(badge) as Node,
        };
    }
    const hasContent = isPresent(badge.content);
    return {
        size: badge.size ?? (hasContent ? "large" : "small"),
        placement: badge.placement ?? defaultPlacement,
        ...(badge.label !== undefined ? { label: badge.label } : {}),
        ...(hasContent ? { content: badge.content } : {}),
    };
};
