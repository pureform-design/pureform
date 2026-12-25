// The pureform side sheet: Material's surface of supplementary content anchored to the end (or
// start) edge of the screen. A header (an optional back button, the headline, and a close button)
// over the content, and an optional row of actions under a divider.
//
// Markup: the binding places it against the chosen edge (`side: "end"` by default, or `"start"`).
// A standard sheet sits on the page at the theme's `raised` layer, without elevation, and the page
// stays usable. `coplanar` puts it on the page's plane instead, in the layout next to the content
// it squeezes. `modal` stacks it at the `dialog` layer over a scrim, rounds its inner corners
// (start corners when on the end edge, end corners when on the start edge), lifts it to level 1 on
// the low container, and keeps focus inside. `coplanar` applies to a standard sheet only. It slides
// in from its edge while Zag's `data-state` is `open`. A touch dragging it toward that edge moves
// it, and the binding settles it back or closes it (MDC-Android's draggable `SideSheetBehavior`);
// a coplanar sheet gives its room in the layout up as it moves.
//
//   <div class={root} role="dialog" aria-labelledby="title">
//     <div class={header}>
//       <button class={backButton} aria-label="Back">←</button>
//       <h2 class={headline} id="title">Filters</h2>
//       <button class={closeTrigger} aria-label="Close">×</button>
//     </div>
//     <div class={content}>…</div>
//     <div class={actions}><button>Save</button><button>Cancel</button></div>
//   </div>

import { typed } from "@pureform/core";
import {
    auto,
    center,
    column,
    flex,
    mul,
    pct,
    px,
    row,
    solid,
    iconRef,
    sub,
    unitless,
} from "@pureform/core/ast";
import { radius, spacing, textStyle, zIndex } from "@pureform/theme";

import { overlayMotion } from "./overlay";
import { blend, componentTokens, surface, sys } from "./shared";
import {
    SHEET_SETTLE,
    SIDE_SHEET_MOTION,
    SIDE_SHEET_START_MOTION,
} from "./sheet";
import { runCorners } from "./tiles";

const { tokens, ref } = componentTokens("sideSheet", {
    container: sys("surface"),
    headlineColor: sys("onSurfaceVariant"),
    content: sys("onSurfaceVariant"),
    dividerColor: sys("outlineVariant"),
    radius: radius("large"),
    width: px(360),
    headerHeight: px(72),
    padding: spacing("6"),
    // The close and back buttons' own room: their icons sit 12 from the edge.
    buttonInset: spacing("3"),
    gap: spacing("3"),
    actionsGap: spacing("2"),
    // The layer the sheet stacks at, set by `modal`, and 1 when `coplanar` puts it on the page's
    // plane instead (which wins).
    layer: zIndex("dialog"),
    coplanar: unitless(0),
    // 1 when anchored to the start edge, flipping which corners a modal sheet rounds.
    start: unitless(0),
});

const pf = typed();

export const sideSheet = pf.slotComponent({
    name: "sideSheet",
    $meta: {
        description:
            "Material side sheet at the end or start edge: a header (back button, headline, close button), content, and optional actions. modal stacks it over a scrim; coplanar puts a standard sheet in the page's layout.",
    },
    tokens,
    icons: {
        back: { value: iconRef("back"), mirror: true },
        close: iconRef("close"),
    },
    slots: [
        "root",
        "header",
        "backButton",
        "headline",
        "closeTrigger",
        "content",
        "actions",
    ],
    structure: {
        root: ["header", "content", "actions"],
        header: ["backButton", "headline", "closeTrigger"],
    },
    variants: {
        modal: ["true", "false"],
        coplanar: ["true", "false"],
        side: ["start", "end"],
        scrollable: ["true", "false"],
    },
    recipe: () => ({
        base: {
            root: {
                ...surface(ref("container"), ref("content"), "level0"),
                // Settles back on a spring after a drag the binding lets go of.
                transition: SHEET_SETTLE,
                display: flex,
                flexDirection: column,
                width: ref("width"),
                maxWidth: pct(100),
                height: pct(100),
                minHeight: px(0),
                borderWidth: px(0),
                zIndex: blend(ref("layer"), zIndex("base"), ref("coplanar")),
            },
            header: {
                display: flex,
                flexDirection: row,
                alignItems: center,
                flexShrink: unitless(0),
                gap: ref("gap"),
                minHeight: ref("headerHeight"),
                paddingInlineStart: ref("padding"),
                paddingInlineEnd: ref("buttonInset"),
                paddingBlockStart: spacing("2"),
                paddingBlockEnd: spacing("2"),
            },
            // An icon button, pulled toward the start edge, so it sits `buttonInset` from it as
            // the close button does from the end.
            backButton: {
                flexShrink: unitless(0),
                marginInlineStart: sub(ref("buttonInset"), ref("padding")),
            },
            headline: {
                textStyle: textStyle("titleLarge"),
                color: ref("headlineColor"),
                flexGrow: unitless(1),
                minWidth: px(0),
                marginBlockStart: px(0),
                marginBlockEnd: px(0),
            },
            closeTrigger: { flexShrink: unitless(0), marginInlineStart: auto },
            content: {
                textStyle: textStyle("bodyMedium"),
                color: ref("content"),
                flexGrow: unitless(1),
                minHeight: px(0),
                paddingInlineStart: ref("padding"),
                paddingInlineEnd: ref("padding"),
            },
            actions: {
                display: flex,
                flexDirection: row,
                alignItems: center,
                flexShrink: unitless(0),
                gap: ref("actionsGap"),
                paddingBlockStart: ref("padding"),
                paddingBlockEnd: ref("padding"),
                paddingInlineStart: ref("padding"),
                paddingInlineEnd: ref("padding"),
                borderBlockStartWidth: px(1),
                borderBlockStartStyle: solid,
                borderBlockStartColor: ref("dividerColor"),
            },
        },
        variants: {
            modal: {
                true: {
                    root: {
                        tokens: { container: sys("surfaceContainerLow") },
                        apply: { shadowElevation: "level1" },
                        ...runCorners(
                            blend(ref("radius"), px(0), ref("start")),
                            blend(px(0), ref("radius"), ref("start")),
                            "inline",
                        ),
                    },
                },
                false: { root: { tokens: { layer: zIndex("raised") } } },
            },
            coplanar: {
                true: { root: { tokens: { coplanar: unitless(1) } } },
                false: {},
            },
            side: {
                end: { root: { ...overlayMotion(SIDE_SHEET_MOTION) } },
                start: {
                    root: {
                        tokens: { start: unitless(1) },
                        ...overlayMotion(SIDE_SHEET_START_MOTION),
                    },
                },
            },
            scrollable: {
                true: {
                    content: {
                        overflow: auto,
                        // Give lifted outlined field labels room inside the scroll box without
                        // shifting the sheet's content downward.
                        paddingBlockStart: spacing("2"),
                        marginBlockStart: mul(spacing("2"), unitless(-1)),
                    },
                },
                false: {},
            },
        },
        defaultVariants: {
            modal: "true",
            coplanar: "false",
            side: "end",
            scrollable: "true",
        },
    }),
});
