// Props as binding-core declares them, for `prop-controls.spec.ts`.

/** The registry, as the generated declarations write it: the config's order. */
export interface ComponentRegistry {
    fixture: {
        variants: {
            density:
                | "inherit"
                | "comfortable"
                | "default"
                | "compact"
                | "dense";
        };
    };
}

/** Takes the registry's values, and `undefined` for a group it doesn't declare. */
export type VariantProp<
    C extends string,
    G extends string,
> = C extends keyof ComponentRegistry
    ? G extends keyof ComponentRegistry[C]["variants"]
        ? ComponentRegistry[C]["variants"][G] | undefined
        : undefined
    : undefined;

type Computed = Extract<"c" | "a" | "b", string>;

export interface FixtureVariantProps {
    /** @control */
    readonly textStyle?: VariantProp<"text", "style">;
    /** @control */
    readonly tone?: VariantProp<"text", "tone">;
    /** @control */
    readonly density?: VariantProp<"fixture", "density">;
    readonly untaggedVariant?: VariantProp<"text", "tone">;
}

export type Controllable<N extends string> = {
    /** @control */
    readonly [K in N]?: boolean | undefined;
} & {
    readonly [K in `default${Capitalize<N>}`]?: boolean | undefined;
};

export interface FixtureProps
    extends FixtureVariantProps, Controllable<"selected"> {
    /** @control */
    readonly size?: "small" | "large" | undefined;
    /** @control */
    readonly disabled?: boolean | undefined;
    /** @control */
    readonly placeholder?: string | undefined;
    /** @control */
    readonly max?: number | undefined;
    readonly untaggedBool?: boolean | undefined;
    readonly onChange?: ((value: string) => void) | undefined;
    readonly label?: string | number | { readonly type: string } | undefined;
    readonly ids?: { readonly root?: string } | undefined;
    readonly items?: readonly string[] | undefined;
    /** @control */
    readonly mixed?: boolean | "indeterminate" | undefined;
    /** @control */
    readonly count?: 1 | 2 | "auto" | undefined;
    /** @control */
    readonly scale?: "xs" | "s" | "m" | "l" | undefined;
    /** @control radio */
    readonly wide?: "a" | "b" | "c" | "d" | undefined;
    /** @control select */
    readonly pair?: "left" | "right" | undefined;
    /** @control */
    readonly computed?: Computed | undefined;
    /** @control */
    readonly flag?: true | false | undefined;
    readonly loose?: boolean | string | undefined;
    readonly tricky?: boolean | { readonly a: string } | undefined;
    /** Through an indexed access to a variant prop.
     *  @control */
    readonly color?: FixtureVariantProps["tone"];
    /** The root's id. */
    readonly id?: string | undefined;
    /** @control text */
    readonly locale?: "en" | "fr" | undefined;
}

export interface RejectedTagProps {
    /** @control none */
    readonly id?: string | undefined;
}

export interface InvalidKindProps {
    /** @control slider */
    readonly count?: number | undefined;
}

export interface NonEditableBareProps {
    /** @control */
    readonly onChange?: ((value: string) => void) | undefined;
}
