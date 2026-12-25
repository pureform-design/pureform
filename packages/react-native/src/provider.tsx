// `PureformProvider`: the registry, scheme, theme, overrides, direction, motion, defaults, slot props, and motion
// engine for everything under it, over the nearest provider's. It renders no view of its own: it
// gives `@pureform/rn-adapter`'s hooks their factories (the registry's entries) and environment, so
// every component selects through the generated `StyleFactory`s.

import {
    mergeProviderIcons,
    requireRegistry,
    resolveProvider,
    resolveReducedMotion,
    ROOT_PROVIDER,
    trainVersionMismatch,
    warnOnce,
} from "@pureform/binding-core";
import type {
    AnyRegistry,
    ComponentDefaults,
    Direction,
    MotionSetting,
} from "@pureform/binding-core";
import type { Indication } from "@pureform/binding-core/indication";
import { isEasing, overridesFor } from "@pureform/rn-adapter/factory";
import type {
    NativeFactory,
    Overrides,
    Scheme,
    Styles,
    ThemeValue,
    ThemeValues,
} from "@pureform/rn-adapter/factory";
import { StylesProvider } from "@pureform/rn-adapter/react";
import type { StyleSource } from "@pureform/rn-adapter/react";
import type { TokenValue } from "@pureform/styling";
import {
    createContext,
    use,
    useContext,
    useEffect,
    useMemo,
    useState,
} from "react";
import type { ReactNode } from "react";
import {
    AccessibilityInfo,
    I18nManager,
    useColorScheme,
    useWindowDimensions,
} from "react-native";

import { animated } from "./engine";
import type { MotionEngine } from "./engine";
import { isDev } from "./env";
import { IconContext, type NativeProviderIcons } from "./icons";
import { providerIndicationValues } from "./indication-tokens";
import { PortalHost, useHasPortalHost } from "./portal-host";
import type { NativeProviderSlotProps } from "./provider-slots";
import { mergeNativePartProps } from "./slot-props";

/** Overrides resolved for each scheme. */
export interface SchemeOverrides {
    readonly light: ThemeValues;
    readonly dark: ThemeValues;
}

/** What components read from the nearest provider. */
export interface PureformState {
    readonly registry: AnyRegistry | undefined;
    readonly scheme: Scheme;
    readonly theme: string | undefined;
    readonly overrides: SchemeOverrides;
    readonly dir: Direction;
    readonly motion: MotionSetting;
    readonly defaults: ComponentDefaults;
    readonly slotProps: NativeProviderSlotProps;
    readonly engine: MotionEngine;
    readonly width: number | undefined;
    readonly timeScale: number;
    /** The nearest provider's `indication`; `undefined` for Material's, the default. */
    readonly indication: Indication | undefined;
    /** The focus indicator's color the nearest indication that sets one chooses. */
    readonly focusIndicatorColor: TokenValue | undefined;
}

const NO_OVERRIDES: SchemeOverrides = Object.freeze({
    light: Object.freeze({}),
    dark: Object.freeze({}),
});

const PureformContext = createContext<PureformState | undefined>(undefined);

// Whether the nearest provider reduces motion, as it gave its styles.
const ReducedMotionContext = createContext(false);

export interface PureformProviderProps {
    /** The generated registry (`.pureform`'s `registry`), whose entries are each component's
     *  `StyleFactory`. Inherited. */
    readonly registry?: AnyRegistry | undefined;
    /** The color scheme. Inherited; the system's (`useColorScheme`) at the root, else light. */
    readonly scheme?: Scheme | undefined;
    /** A named theme from the config. Inherited; the base theme at the root. Nested, it combines
     *  with the outer providers' themes, as on the web: it sets what it changes from the base
     *  theme, over what they and their overrides change. Runtime themes are web only. */
    readonly theme?: string | undefined;
    /** Token or component token values by key (`colors.primary`,
     *  `components.button.container`), for both schemes or as `{ light, dark }`, over the outer
     *  provider's. */
    readonly overrides?: Overrides | undefined;
    /** Text direction: styles under `rtl` apply when it's `"rtl"`. Inherited;
     *  `I18nManager.isRTL` at the root. React Native lays out the whole app in one direction, so
     *  a nested provider changes what the styles read, not the layout. */
    readonly dir?: Direction | undefined;
    /** How much motion to allow. `"system"` follows the system's reduce motion setting
     *  (`AccessibilityInfo`), even inside an override. Omission inherits. */
    readonly motion?: MotionSetting | undefined;
    /** Default variants and tokens per component, over the outer provider's. */
    readonly defaults?: ComponentDefaults | undefined;
    /** Host props per component and anatomy part (the same keys an instance's `style` and
     *  `slotProps` use: an overlay's surface is `content`, its backdrop `backdrop`), merged over
     *  outer providers and under instance customization. Keep the object stable, as with
     *  `defaults`. */
    readonly slotProps?: NativeProviderSlotProps | undefined;
    /** Runtime icon overrides for semantic icon names and component roles under this provider. */
    readonly icons?: NativeProviderIcons | undefined;
    /** What runs transitions and ripples and draws shapes: `animated` (React Native's Animated,
     *  the default), or `animatedSvg`, `reanimated`, or `reanimatedSvg` from this package's
     *  subpaths. Inherited. */
    readonly engine?: MotionEngine | undefined;
    /** The width viewport conditions hold by. Inherited; the window's at the root. */
    readonly width?: number | undefined;
    /** How much longer every transition and animation runs, for watching motion slowly. */
    readonly timeScale?: number | undefined;
    /** How interactive components show hover, focus, and press: `materialIndication()` (the
     *  default), `noIndication`, or the app's own (`defineIndication`). A component's
     *  `indication` prop overrides it. Its theme-level tokens join the overrides, under the
     *  provider's own. Inherited. */
    readonly indication?: Indication | undefined;
    readonly children?: ReactNode;
}

// One source per registry: each entry's factory, a lazy one through `use()`, and the theme values
// every factory carries.
const sources = new WeakMap<AnyRegistry, StyleSource>();

const NO_REGISTRY: StyleSource = {
    factory: () => requireRegistry({ registry: undefined }) as never,
    themeValues: () => ({ themes: {} }),
};

const factoryOf = (registry: AnyRegistry, name: string): NativeFactory => {
    const entry = registry.entry(name);
    return (
        entry.kind === "static" ? entry.factory : use(entry.load())
    ) as NativeFactory;
};

const registrySource = (registry: AnyRegistry | undefined): StyleSource => {
    if (!registry) return NO_REGISTRY;
    let source = sources.get(registry);
    if (source) return source;
    let values: Pick<Styles, "themes" | "formulas"> | undefined;
    source = {
        factory: (name) => factoryOf(registry, name),
        themeValues: () => {
            if (values) return values;
            const first =
                registry.names.find(
                    (name) => registry.entry(name).kind === "static",
                ) ?? registry.names[0];
            if (first === undefined) return { themes: {} };
            values = factoryOf(registry, first).styles;
            return values;
        },
    };
    sources.set(registry, source);
    return source;
};

// What a named theme changes from the base theme in a scheme: each token whose value differs, as
// the web writes a theme's block. Kept per registry's theme values.
const changes = new WeakMap<object, Map<string, ThemeValues>>();

const NO_VALUES: ThemeValues = Object.freeze({});

// Generated JSON gives equal curves distinct objects in each theme. Only an actual value
// change should mask an outer provider's override; object identity and key order aren't changes.
const sameThemeValue = (a: ThemeValue | undefined, b: ThemeValue): boolean => {
    if (a === b) return true;
    if (!isEasing(a) || !isEasing(b)) return false;
    switch (a.kind) {
        case "keyword":
            return b.kind === "keyword" && a.name === b.name;
        case "cubicBezier":
            return (
                b.kind === "cubicBezier" &&
                a.points.every((point, i) => point === b.points[i])
            );
        case "linear":
            return (
                b.kind === "linear" &&
                a.points.length === b.points.length &&
                a.points.every(
                    ([output, input], i) =>
                        output === b.points[i]![0] && input === b.points[i]![1],
                )
            );
        case "steps":
            return (
                b.kind === "steps" &&
                a.steps.count === b.steps.count &&
                (a.steps.jump ?? "end") === (b.steps.jump ?? "end")
            );
    }
};

const themeChanges = (
    themes: Readonly<Record<string, ThemeValues>>,
    theme: string | undefined,
    scheme: Scheme,
): ThemeValues => {
    if (theme === undefined) return NO_VALUES;
    let byKey = changes.get(themes);
    if (!byKey) changes.set(themes, (byKey = new Map()));
    // Theme keys as rn-adapter names them: the theme and the scheme.
    const key = `${theme}:${scheme}`;
    let changed = byKey.get(key);
    if (changed) return changed;
    const own = themes[key];
    const base = themes[`base:${scheme}`];
    changed = {};
    if (own && base) {
        for (const [token, value] of Object.entries(own)) {
            if (!sameThemeValue(base[token], value)) changed[token] = value;
        }
    }
    byKey.set(key, changed);
    return changed;
};

// What a provider with its own theme inherits as overrides, over that theme: everything the outer
// themes and overrides changed from the base theme, except what its theme sets, which wins, as a
// nested theme's block does on the web. So nested themes for shape, density, and color combine.
const underTheme = (
    themes: Readonly<Record<string, ThemeValues>>,
    outer: Pick<PureformState, "theme" | "overrides">,
    theme: string,
): SchemeOverrides => {
    const scheme = (name: Scheme): ThemeValues => {
        const own = themeChanges(themes, theme, name);
        const inherited: ThemeValues = {};
        for (const [token, value] of Object.entries({
            ...themeChanges(themes, outer.theme, name),
            ...outer.overrides[name],
        })) {
            if (!(token in own)) inherited[token] = value;
        }
        return inherited;
    };
    const light = scheme("light");
    const dark = scheme("dark");
    return Object.keys(light).length === 0 && Object.keys(dark).length === 0
        ? NO_OVERRIDES
        : { light, dark };
};

// The system's reduce motion setting, read only while a provider follows it.
const useSystemReducedMotion = (follow: boolean): boolean => {
    const [reduced, setReduced] = useState(false);
    useEffect(() => {
        if (!follow) return undefined;
        let active = true;
        AccessibilityInfo.isReduceMotionEnabled().then(
            (value) => active && setReduced(value),
            () => {},
        );
        const subscription = AccessibilityInfo.addEventListener(
            "reduceMotionChanged",
            (value: boolean) => setReduced(value),
        );
        return () => {
            active = false;
            subscription?.remove();
        };
    }, [follow]);
    return follow && reduced;
};

const mergeOverrides = (
    outer: SchemeOverrides,
    own: Overrides | undefined,
): SchemeOverrides =>
    own
        ? {
              light: { ...outer.light, ...overridesFor(own, "light") },
              dark: { ...outer.dark, ...overridesFor(own, "dark") },
          }
        : outer;

/** Provides the registry and the settings components read, over the nearest provider's.
 *  `registry`, `defaults`, `slotProps`, and `engine` are compared by identity (keep them stable), `overrides`
 *  by value. */
export function PureformProvider(props: PureformProviderProps): ReactNode {
    const parent = useContext(PureformContext);
    const parentIcons = useContext(IconContext);
    const resolvedIcons = useMemo(
        () => mergeProviderIcons(parentIcons, props.icons),
        [parentIcons, props.icons],
    );
    const systemScheme = useColorScheme();
    const window = useWindowDimensions();
    if (props.theme !== undefined && typeof props.theme !== "string") {
        throw new Error(
            "pureform: runtime themes are web only; React Native takes a named theme from the config, or overrides.",
        );
    }
    const overrideKey = JSON.stringify(props.overrides ?? null);
    // Each theme's values, to combine a theme of its own with the outer provider's.
    const themes =
        props.theme === undefined
            ? undefined
            : registrySource(props.registry ?? parent?.registry).themeValues()
                  .themes;
    // The root's own defaults, which only a provider without a parent reads.
    const rootScheme: Scheme | null = parent
        ? null
        : systemScheme === "dark"
          ? "dark"
          : "light";
    const rootWidth = parent ? null : window.width;
    const state = useMemo<PureformState>(() => {
        const base: PureformState = parent ?? {
            ...ROOT_PROVIDER,
            dir: I18nManager.isRTL ? "rtl" : "ltr",
            scheme: rootScheme ?? "light",
            theme: undefined,
            overrides: NO_OVERRIDES,
            engine: animated,
            width: rootWidth ?? undefined,
            timeScale: 1,
        };
        const resolved = resolveProvider<object>(
            {
                ...ROOT_PROVIDER,
                registry: base.registry,
                dir: base.dir,
                motion: base.motion,
                defaults: base.defaults,
                slotProps: base.slotProps,
                indication: base.indication,
                focusIndicatorColor: base.focusIndicatorColor,
            },
            {
                registry: props.registry,
                dir: props.dir,
                motion: props.motion,
                defaults: props.defaults,
                slotProps: props.slotProps,
                indication: props.indication,
            },
            mergeNativePartProps,
        );
        return {
            registry: resolved.registry,
            dir: resolved.dir,
            motion: resolved.motion,
            defaults: resolved.defaults,
            slotProps: resolved.slotProps as NativeProviderSlotProps,
            indication: resolved.indication,
            focusIndicatorColor: resolved.focusIndicatorColor,
            scheme: props.scheme ?? base.scheme,
            theme: props.theme ?? base.theme,
            // The indication's theme-level tokens, under the provider's own overrides.
            overrides: mergeOverrides(
                mergeOverrides(
                    themes && props.theme !== undefined
                        ? underTheme(themes, base, props.theme)
                        : base.overrides,
                    providerIndicationValues(props.indication),
                ),
                props.overrides,
            ),
            engine: props.engine ?? base.engine,
            width: props.width ?? base.width,
            timeScale: props.timeScale ?? base.timeScale,
        };
        // oxlint-disable-next-line react-hooks/exhaustive-deps -- keyed by the overrides' contents, not the object's identity
    }, [
        parent,
        rootScheme,
        rootWidth,
        props.registry,
        props.dir,
        props.motion,
        props.defaults,
        props.slotProps,
        props.scheme,
        props.theme,
        overrideKey,
        themes,
        props.engine,
        props.width,
        props.timeScale,
        props.indication,
    ]);
    useEffect(() => {
        if (!isDev || !state.registry) return;
        const message = trainVersionMismatch(state.registry);
        if (message) warnOnce(message);
    }, [state.registry]);
    const reducedMotion = resolveReducedMotion(
        state.motion,
        useSystemReducedMotion(state.motion === "system"),
    );
    // The root provider holds the overlays' host, unless the app placed one around it.
    const hosted = useHasPortalHost();
    return (
        <Provide
            state={state}
            icons={resolvedIcons}
            reducedMotion={reducedMotion}
        >
            {parent || hosted ? (
                props.children
            ) : (
                <PortalHost>{props.children}</PortalHost>
            )}
        </Provide>
    );
}

// What a provider gives what's under it: its state, and the styles' environment from it.
function Provide(props: {
    readonly state: PureformState;
    readonly icons: NativeProviderIcons;
    readonly reducedMotion: boolean;
    readonly children?: ReactNode;
}): ReactNode {
    const { state } = props;
    return (
        <PureformContext value={state}>
            <IconContext value={props.icons}>
                <ReducedMotionContext value={props.reducedMotion}>
                    <StylesProvider
                        source={registrySource(state.registry)}
                        scheme={state.scheme}
                        {...(state.theme === undefined
                            ? {}
                            : { theme: state.theme })}
                        overrides={state.overrides}
                        reducedMotion={props.reducedMotion}
                        rtl={state.dir === "rtl"}
                        {...(state.width === undefined
                            ? {}
                            : { width: state.width })}
                        svg={state.engine.svg}
                        timeScale={state.timeScale}
                    >
                        {props.children}
                    </StylesProvider>
                </ReducedMotionContext>
            </IconContext>
        </PureformContext>
    );
}

/** The nearest provider, as a portal carries it to its host: its state and whether it reduces
 *  motion. */
export interface PureformScope {
    readonly state: PureformState;
    readonly icons: NativeProviderIcons;
    readonly reducedMotion: boolean;
}

/** The nearest provider's scope, `undefined` outside one. */
export function usePureformScope(): PureformScope | undefined {
    const state = useContext(PureformContext);
    const icons = useContext(IconContext);
    const reducedMotion = useContext(ReducedMotionContext);
    return useMemo(
        () => (state ? { state, icons, reducedMotion } : undefined),
        [state, icons, reducedMotion],
    );
}

/** Provides `scope` again, elsewhere: what's under it renders as under the provider it came
 *  from (a container's width aside, which stays where it was measured). */
export function PureformScopeProvider(props: {
    readonly scope: PureformScope | undefined;
    readonly children?: ReactNode;
}): ReactNode {
    if (!props.scope) return props.children;
    return (
        <Provide
            state={props.scope.state}
            icons={props.scope.icons}
            reducedMotion={props.scope.reducedMotion}
        >
            {props.children}
        </Provide>
    );
}

/** The nearest provider's state. Throws outside one. */
export function usePureform(): PureformState {
    const state = useContext(PureformContext);
    if (!state) {
        throw new Error(
            "pureform: no PureformProvider. Wrap the app in <PureformProvider registry={registry}>.",
        );
    }
    return state;
}

/** The registry. Throws when no provider gave one. */
export function useRegistry(): AnyRegistry {
    return requireRegistry(usePureform());
}

/** The text direction in effect. */
export function useDirection(): Direction {
    return usePureform().dir;
}

/** The motion setting in effect: the nearest supplied setting, or `"system"`. */
export function useMotion(): MotionSetting {
    return usePureform().motion;
}

/** The motion engine in effect. */
export function useEngine(): MotionEngine {
    return usePureform().engine;
}
