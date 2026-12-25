// Portable anatomy identities, part nesting, styling slots, and test ids.

/** One part of a component: an element a binding renders. */
export interface PartAnatomy<P extends string = string> {
    /** The part's name: its AST slot's name, or an extra part's (`hiddenSelect`). */
    readonly name: P;
    /** The stable serialized part identity (`touch-target`), shared by test ids and bindings.
     *  This is an identity value, not an HTML attribute name. Composites can remap it. */
    readonly attribute: string;
    /** The default test id: `pf-<component>-<part>`, in kebab case. */
    readonly testId: string;
    /** The part directly around it in the AST's `structure`, or `null` for the outermost. */
    readonly parent: P | null;
    /** The parts directly inside it, in the order `structure` lists them. */
    readonly children: readonly P[];
    /** Whether the registry styles it: `true` for an AST slot, `false` for an extra part. */
    readonly styled: boolean;
    /** Whether it's an icon that flips under `rtl` when marked with the `mirrored` state. */
    readonly mirror: boolean;
    /** The registry slot that draws it (its classes and tokens), when that isn't its name, or
     *  `null` for none: a menu's surface is its `content` part, drawn by the menu's `root` slot,
     *  while its unstyled `root` wraps the trigger and the surface. Every part, with or without a
     *  slot, is addressed by its name: in a provider's `slotProps` as in an instance's props. */
    readonly slot?: string | null;
}

/** Where a component shows indication (the state layer, the ripple, and the focus indicator),
 *  from the preset's declaration beside its state layer. A component has one per interactive
 *  surface. */
export interface IndicationAnatomy<P extends string = string> {
    /** The part whose interactions feed the component's interaction source. */
    readonly trigger: P;
    /** The part the state layer tints and the ripple fills; it clips the ripple. */
    readonly surface: P;
    /** Whether the ripple starts at the surface's center rather than where it was pressed. */
    readonly centered: boolean;
    /** The part that draws the focus indicator. */
    readonly focus: P;
    /** The part that holds the ripple's layer element, when it isn't the surface: an
     *  unpositioned trigger inside the surface, so the layer spans the surface from there. Left
     *  out when the surface holds it. */
    readonly layer?: P;
}

/** An icon role declared on a component's spec. */
export interface IconAnatomy<P extends string = string> {
    /** The role name (e.g. `close`, `prev`, `success`). */
    readonly name: string;
    /** The semantic icon key in `CoreConfig.icons`, when the role references one via `iconRef`. */
    readonly semantic?: string;
    /** The part this icon renders inside, when declared on the spec. */
    readonly slot?: P;
    /** Whether this icon mirrors in RTL. Defaults to `parts[slot].mirror` when `slot` is set,
     *  else `false`. */
    readonly mirror: boolean;
}

/** A component's anatomy: its parts, by name, and where they sit. */
export interface ComponentAnatomy<
    N extends string = string,
    P extends string = string,
> {
    /** The component's name in the config (`iconButton`). */
    readonly name: N;
    /** The component identity scope in kebab case (`icon-button`). */
    readonly scope: string;
    /** The outermost part. */
    readonly root: P;
    /** For an anatomy another component's entry draws (an overlay's backdrop is the scrim's): the
     *  component whose provider and instance props reach it, by the part named here, so a provider
     *  writes `dialog.backdrop` as an instance writes `backdrop`. */
    readonly owner?: {
        readonly component: string;
        readonly part: string;
    };
    /** Every part's name: the AST's slots in order, then the extra parts. */
    readonly partNames: readonly P[];
    /** Every part, by name. */
    readonly parts: { readonly [K in P]: PartAnatomy<P> };
    /** Where it shows indication, one entry per interactive surface; left out when it isn't
     *  interactive. */
    readonly indication?: readonly IndicationAnatomy<P>[];
    /** Icon roles declared on this component, keyed by role name; left out when it declares none. */
    readonly icons?: { readonly [role: string]: IconAnatomy<P> };
    /** Its variants and their values, in the recipe's order (`variant: ["filled", …]`; a boolean
     *  one is `["true", "false"]` as the recipe keys it): what a story's controls offer. Every
     *  generated anatomy has it (`{}` for none); a composite's, written by hand, leaves it out. */
    readonly variants?: { readonly [variant: string]: readonly string[] };
}

/** A component anatomy's part names. */
export type PartName<A extends ComponentAnatomy> = A["partNames"][number];

/** A part that isn't an AST slot, so the registry doesn't style it, such as the select's
 *  hidden native `<select>`. */
export interface ExtraPart {
    readonly name: string;
    /** The part it renders inside. */
    readonly parent: string;
}
