// Component token and recipe-building helpers shared by built-in and custom component specs.

import { mergeStyles } from "@pureform/core";
import { alias, dynamic } from "@pureform/core/ast";
import type {
    AliasNode,
    DynamicNode,
    StyleMap,
    ValueNode,
    ValueType,
} from "@pureform/core/ast";

import { INDICATION_TOKENS } from "./state-layer";
import { capitalize, entriesOf } from "./utils";

/** A component's token set. Each entry compiles to an overridable
 *  `--<prefix>-components-<name>-<token>` var that falls back to the given default, so an app
 *  can restyle a component at runtime by setting the var on it or any ancestor. `ref(token)`
 *  is the alias a recipe reads it through. Indication values have a separate instance path,
 *  reset by `indicationRoot`, so inherited overrides survive without leaking instance values. */
export const componentTokens = <K extends string>(
    name: string,
    defaults: Record<K, ValueNode>,
    /** The types of value tokens hold, for those whose changes transition:
     *  `{ value: "number" }`. */
    valueTypes: Partial<Record<K, ValueType>> = {},
) => {
    const tokens = Object.fromEntries(
        Object.entries<ValueNode>(defaults).map(([token, value]) => [
            token,
            Object.hasOwn(INDICATION_TOKENS, token)
                ? dynamic(
                      ["components", name, "indication", token],
                      dynamic(["components", name, token], value),
                      valueTypes[token as K],
                  )
                : dynamic(
                      ["components", name, token],
                      value,
                      valueTypes[token as K],
                  ),
        ]),
    ) as Record<K, DynamicNode>;
    return {
        tokens: tokens as Record<K, ValueNode>,
        ref: (token: K): AliasNode => alias("components", name, token),
        /** A token's own dynamic value, which a transition names to move it. */
        own: (token: K): DynamicNode => tokens[token],
    };
};

/** The tokens every outlined control shares: its stroke width and color. */
export type OutlineTokens = "outlineWidth" | "outlineColor";

/** A spec whose variants' types are replaced by `V`'s, rather than intersected with them,
 *  which would fold a type like `"0" | (string & {})` into `string`. */
type WithVariants<S extends { readonly $variants?: object }, V> = Omit<
    S,
    "$variants"
> & {
    readonly $variants?: Omit<NonNullable<S["$variants"]>, keyof V> & V;
};

/** A factory's component, with its variants typed by what it was built with: the color groups
 *  and density steps it was given. Its recipe is checked against plain strings, since
 *  TypeScript can't relate styles keyed by a generic group to the variant's own keys. */
export const variantsOf =
    <V extends Record<string, string>>() =>
    <S extends { readonly $variants?: object }>(spec: S): WithVariants<S, V> =>
        spec as Omit<S, "$variants"> as WithVariants<S, V>;

/** Merge slot styles, slot by slot, their states too; later maps win per property. */
export const mergeSlotStyles = (
    ...maps: Record<string, StyleMap>[]
): Record<string, StyleMap> => {
    const out: Record<string, StyleMap> = {};
    for (const map of maps) {
        for (const [slot, style] of Object.entries(map)) {
            out[slot] = out[slot] ? mergeStyles(out[slot], style) : style;
        }
    }
    return out;
};

/** Merge slot styles, slot by slot; later maps win per property. */
export const mergeSlots = (
    ...maps: Record<string, StyleMap>[]
): Record<string, StyleMap> => {
    const out: Record<string, StyleMap> = {};
    for (const map of maps) {
        for (const [slot, style] of Object.entries(map)) {
            out[slot] = { ...out[slot], ...style };
        }
    }
    return out;
};

/** The token `sizeTokens` names for a size's measure. */
export const sizeTokenName = <P extends string, S extends string>(
    prefix: P,
    size: S,
) => `${prefix}${capitalize(size)}` as `${P}${Capitalize<S>}`;

/** A component token per size for one of its measures, named `<prefix><Size>`
 *  (`heightSmall`), so a theme can retune each size. */
export const sizeTokens = <
    S extends string,
    M extends string,
    P extends string,
>(
    sizes: Record<S, Record<M, ValueNode>>,
    measure: M,
    prefix: P,
) => {
    const out: Record<string, ValueNode> = {};
    for (const [name, s] of entriesOf(sizes)) {
        const key = sizeTokenName(prefix, name);
        if (key in out) {
            throw new Error(
                `sizeTokens: duplicate token key "${key}" produced by size "${name}"`,
            );
        }
        out[key] = s[measure];
    }
    return out as Record<`${P}${Capitalize<S>}`, ValueNode>;
};
