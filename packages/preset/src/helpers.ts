// Contextual component-authoring helpers bound to a resolved theme's vocabulary.
//
// `pureform({ components: ({ theme, defaults, helpers }) => ... })` supplies one pre-bound to
// the theme's color groups (`G`), font roles (`TFont`), text styles (`TStyle`), and densities,
// so token references, `colorTokenVariants()`, `densityTokenVariant()`, and `component` /
// `slotComponent` autocomplete and reject typos against that exact theme.

import { typed } from "@pureform/core";
import type {
    AliasNode,
    ColorValue,
    NumericValue,
    StyleMap,
} from "@pureform/core/ast";
import {
    colorRole as rawColorRole,
    duration as rawDuration,
    easing as rawEasing,
    elevationTint as rawElevationTint,
    focusIndicator as rawFocusIndicator,
    fontRole as rawFontRole,
    opacity as rawOpacity,
    radius as rawRadius,
    size as rawSize,
    spacing as rawSpacing,
    spring as rawSpring,
    textStyle as rawTextStyle,
    zIndex as rawZIndex,
} from "@pureform/theme";
import type {
    BaseColorGroup,
    BaseFontRole,
    BaseTextStyle,
    ColorRole,
    DurationRole,
    EasingRole,
    ElevationLevel,
    FocusIndicatorRole,
    MaterialDensity,
    ShapeRole,
    SizeRole,
    SpacingStep,
    SpringRole,
    StackingRole,
    StateRole,
    Theme,
} from "@pureform/theme";

import {
    colorTokenVariants as rawColorTokenVariants,
    colorVariant as rawColorVariant,
    disabledColor,
    disabledColors,
    fillElevation,
    fillTokenColors,
    fillVariant,
    groupRoles as rawGroupRoles,
    groupTokens as rawGroupTokens,
    on as rawOn,
    sys as rawSys,
    tokenFillColors,
} from "./colors";
import {
    componentTokens,
    mergeSlotStyles,
    mergeSlots,
    sizeTokenName,
    sizeTokens,
    variantsOf,
} from "./component-tokens";
import { PLAIN_BOX_TOKENS, plainBoxStyle } from "./components/plain-box";
import {
    PILL_RADIUS_TOKEN,
    blend,
    circle,
    cornerMorphTokens,
    cornerMorphVariants,
    cornerRadius,
    pillRadius,
    roundRadiusTokens,
} from "./corners";
import {
    DENSITY_TOKEN,
    THEME_DENSITY,
    dense,
    densityOffset,
    densitySteps as rawDensitySteps,
    densityTokenVariant as rawDensityTokenVariant,
    densityVariant as rawDensityVariant,
} from "./density";
import type { Densities } from "./density";
import {
    STATE_TWEENS,
    chevronTransition,
    collapseTransition,
    cornerTransition,
    motionTransition,
    shapeTransition,
    spatialCornerTransition,
    springTweens,
    stateTransition,
    turnedOver,
    tweens,
} from "./motion";
import {
    INDICATION_TOKENS,
    focusRing,
    indicationRoot,
    interactiveColors,
    slotStateLayer,
    stateLayer,
} from "./state-layer";
import {
    OWN_SIZE,
    bareRoundButton,
    iconBox,
    iconFill,
    inputText,
    isolated,
    notificationAction,
    pressableRoot,
    roundIconButton,
    stackAbove,
    surface as rawSurface,
    touchTargetStyle,
} from "./styles";

type DensityStep = MaterialDensity | (string & {});

type ThemeTypedHelpers<
    G extends string,
    TFont extends string,
    TStyle extends string,
> = Omit<
    ReturnType<typeof typed<Theme<G, TFont, TStyle>["config"]>>,
    "textStyle"
>;

const buildPresetHelpers = <
    G extends string,
    TFont extends string,
    TStyle extends string,
>(
    theme: Theme<G, TFont, TStyle>,
) => {
    const groups = theme.color.groups;
    const densities = theme.layout.densities as Densities<DensityStep>;

    return {
        // Theme-bound token references (strict contract unions + theme's G / TFont / TStyle).
        sys: (role: ColorRole<G>): AliasNode => rawSys<G>(role),
        colorRole: (role: ColorRole<G>): AliasNode => rawColorRole(role),
        on: (name: G | `${G}Container`): AliasNode => rawOn<G>(name),
        fontRole: (role: BaseFontRole | TFont): AliasNode => rawFontRole(role),
        textStyle: (style: BaseTextStyle | TStyle): AliasNode =>
            rawTextStyle(style),
        radius: (role: ShapeRole): AliasNode => rawRadius(role),
        spacing: (step: SpacingStep): AliasNode => rawSpacing(step),
        size: (role: SizeRole): AliasNode => rawSize(role),
        opacity: (role: StateRole): AliasNode => rawOpacity(role),
        focusIndicator: (role: FocusIndicatorRole): AliasNode =>
            rawFocusIndicator(role),
        duration: (role: DurationRole): AliasNode => rawDuration(role),
        easing: (role: EasingRole): AliasNode => rawEasing(role),
        spring: (role: SpringRole): AliasNode => rawSpring(role),
        zIndex: (role: StackingRole): AliasNode => rawZIndex(role),
        elevationTint: (level: ElevationLevel): AliasNode =>
            rawElevationTint(level),

        // Theme-bound color, density, and surface builders.
        groupRoles: (group: G) => rawGroupRoles<G>(group),
        groupTokens: (group: G) => rawGroupTokens<G>(group),
        colorVariant: <T>(
            build: (roles: ReturnType<typeof rawGroupRoles<G>>) => T,
        ) => rawColorVariant<T, G>(groups, build),
        colorTokenVariants: (
            tokens?: (group: G) => NonNullable<StyleMap["tokens"]>,
        ) => rawColorTokenVariants<G>(groups, tokens),
        densitySteps: () => rawDensitySteps<DensityStep>(densities),
        densityTokenVariant: () =>
            rawDensityTokenVariant<DensityStep>(densities),
        densityVariant: (
            sized: (offset: NumericValue) => Record<string, StyleMap>,
        ) => rawDensityVariant<DensityStep>(densities, sized),
        surface: (
            container: ColorValue,
            content: ColorValue,
            level: ElevationLevel,
        ): StyleMap => rawSurface(container, content, level),

        // Component token & recipe helpers.
        componentTokens,
        variantsOf,
        mergeSlotStyles,
        mergeSlots,
        sizeTokens,
        sizeTokenName,

        // Indication & state-layer helpers.
        INDICATION_TOKENS,
        indicationRoot,
        interactiveColors,
        focusRing,
        stateLayer,
        slotStateLayer,

        // Fill & disabled helpers.
        tokenFillColors,
        fillTokenColors,
        disabledColor,
        disabledColors,
        fillElevation,
        fillVariant,

        // Density primitives.
        THEME_DENSITY,
        DENSITY_TOKEN,
        densityOffset,
        dense,

        // Motion helpers.
        STATE_TWEENS,
        stateTransition,
        motionTransition,
        tweens,
        springTweens,
        shapeTransition,
        cornerTransition,
        spatialCornerTransition,
        chevronTransition,
        collapseTransition,
        turnedOver,

        // Corner & shape-morphing helpers.
        circle,
        blend,
        cornerRadius,
        pillRadius,
        PILL_RADIUS_TOKEN,
        roundRadiusTokens,
        cornerMorphTokens,
        cornerMorphVariants,

        // Reusable style primitives.
        touchTargetStyle,
        isolated,
        stackAbove,
        iconFill,
        iconBox,
        bareRoundButton,
        roundIconButton,
        OWN_SIZE,
        pressableRoot,
        notificationAction,
        inputText,
        PLAIN_BOX_TOKENS,
        plainBoxStyle,
    };
};

/** Contextual component-authoring helpers bound to a theme's vocabulary. */
export type ComponentHelpers<
    G extends string = BaseColorGroup,
    TFont extends string = never,
    TStyle extends string = never,
> = ThemeTypedHelpers<G, TFont, TStyle> &
    ReturnType<typeof buildPresetHelpers<G, TFont, TStyle>>;

/** Build contextual component-authoring helpers bound to a resolved theme's color groups,
 *  font roles, text styles, and density steps. */
export const createComponentHelpers = <
    G extends string = BaseColorGroup,
    TFont extends string = never,
    TStyle extends string = never,
>(
    theme: Theme<G, TFont, TStyle>,
): ComponentHelpers<G, TFont, TStyle> => ({
    ...typed(theme.config),
    ...buildPresetHelpers(theme),
});
