// Sound automatic `will-change` inference for keyframe animations.
//
// Only GPU-composited properties (`transform`, `opacity`, `scale`, `translate`, `rotate`) are
// inferred, and only from active `animation` declarations whose referenced `@keyframes` actually
// change those properties across stops. Resting `transition` rules are intentionally excluded to
// avoid permanent GPU layer bloat and unintended stacking contexts / `position: fixed` containing
// blocks. Conditional branches (such as `reducedMotion`) are preserved so `will-change` narrows
// or resets to `auto` when motion is reduced.

import { getByPath, tokenValue } from "@pureform/core";
import type {
    AnimationNode,
    ConditionalNode,
    StyleMap,
    ValueNode,
} from "@pureform/core/ast";

import { compileNodeToCSS } from "./compile-node";
import type { LowerCtx } from "./context";

/** Properties that the browser compositor can animate on the GPU without layout or paint. */
const COMPOSITED_PROPERTIES = [
    "transform",
    "opacity",
    "scale",
    "translate",
    "rotate",
] as const;

const AUTO: ValueNode = { type: "literal", value: "auto" };

const literalNode = (value: string): ValueNode => ({ type: "literal", value });

const keyframeProps = (name: string, ctx: LowerCtx, out: Set<string>): void => {
    const stops = ctx.config.keyframes?.[name];
    if (!stops) return;
    const entries = Object.values(stops);
    if (entries.length < 2) return;

    for (const prop of COMPOSITED_PROPERTIES) {
        let first: string | undefined;
        let present = 0;
        let varies = false;
        for (const stop of entries) {
            const node = (stop as Record<string, ValueNode | undefined>)[prop];
            if (node === undefined) continue;
            present++;
            const css = compileNodeToCSS(node, ctx);
            if (first === undefined) {
                first = css;
            } else if (css !== first) {
                varies = true;
                break;
            }
        }
        // Only hint properties that actually change between stops (skips hold animations like
        // `overlayHold` whose `from` and `to` both set `opacity: 1`).
        if (present > 0 && (varies || present < entries.length)) {
            out.add(prop);
        }
    }
};

const visitAnimation = (
    node: AnimationNode,
    ctx: LowerCtx,
    out: Set<string>,
): void => {
    keyframeProps(node.name, ctx, out);
    for (const run of node.alongside ?? []) {
        visitAnimation(run, ctx, out);
    }
};

const collectAnimation = (
    node: AnimationNode,
    ctx: LowerCtx,
): ValueNode | undefined => {
    const props = new Set<string>();
    visitAnimation(node, ctx, props);
    if (props.size === 0) return undefined;
    const ordered = COMPOSITED_PROPERTIES.filter((p) => props.has(p));
    return literalNode(ordered.join(", "));
};

const literalValue = (node: ValueNode | undefined): string | undefined =>
    node?.type === "literal" ? node.value : undefined;

const inferNode = (node: ValueNode, ctx: LowerCtx): ValueNode | undefined => {
    switch (node.type) {
        case "animation":
            return collectAnimation(node, ctx);
        case "platform":
            return inferNode(node.values[ctx.target] ?? node.default, ctx);
        case "alias": {
            const target = tokenValue(getByPath(ctx.config, node.path));
            return target && typeof target === "object" && "type" in target
                ? inferNode(target as ValueNode, ctx)
                : undefined;
        }
        case "conditional": {
            const base = inferNode(node.base, ctx);
            const mapped = node.cases.map((c) => ({
                on: c.on,
                value: inferNode(c.value, ctx),
            }));
            if (!base && mapped.every((c) => !c.value)) return undefined;

            const resolvedBase = base ?? AUTO;
            const baseLit = literalValue(resolvedBase);
            // Drop only leading cases identical to base; once a case diverges, keep later cases
            // that restore base so CSS cascade order stays sound when conditions overlap.
            const cases: ConditionalNode["cases"] = [];
            let diverged = false;
            for (const c of mapped) {
                const value = c.value ?? AUTO;
                if (
                    !diverged &&
                    baseLit !== undefined &&
                    literalValue(value) === baseLit
                ) {
                    continue;
                }
                diverged = true;
                cases.push({ on: c.on, value });
            }
            if (cases.length === 0) return resolvedBase;
            return {
                type: "conditional",
                base: resolvedBase,
                cases,
            } satisfies ConditionalNode;
        }
        default:
            return undefined;
    }
};

/** Infer a `will-change` value node for a `StyleMap` from its `animation` declaration, or
 *  `undefined` when no composited keyframe property is animated. */
export const inferWillChange = (
    map: StyleMap,
    ctx: LowerCtx,
): ValueNode | undefined => {
    const anim = map.animation as ValueNode | undefined;
    return anim ? inferNode(anim, ctx) : undefined;
};
