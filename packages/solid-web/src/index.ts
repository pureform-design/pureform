// pureform's Solid 2 Web bindings: re-exports the platform-agnostic `@pureform/solid` runtime
// (overriding wrapped items with their web versions), plus the web provider, style registry hooks,
// and DOM part primitives.

export {
    createInteractionSource,
    IconContext,
    noIndication,
    ProvidedTokens,
    ProvidedTokensContext,
    useControllable,
    useInteractionState,
    useProvidedTokens,
} from "@pureform/solid";
export type {
    ChangeDetails,
    ChangeReason,
    Controllable,
    ControllableMachineProps,
    ControllableState,
    Direction,
    IconRenderProps,
    IndicationContext,
    IndicationTokens,
    Interaction,
    InteractionKinds,
    InteractionSource,
    InteractionState,
    MaterialIndicationOptions,
    MaterialRipple,
    MotionSetting,
    MutableInteractionSource,
    PartContext,
    PartStates,
    PerInstance,
    PointerKind,
    SlotKeyed,
    SolidIconOverride,
    SolidProviderIcons,
    Unstyled,
} from "@pureform/solid";

export { useClasses, useClassFactory, useLazyClassFactory } from "./classes";
export { useFieldsetDisabled, useFormReset } from "./form";
export type { FormResetOptions } from "./form";
export { IconPartContext, useIconStyle } from "./icon-style";
export { useIcon } from "./icons";
export type { UseIconOptions } from "./icons";
export { useIndication } from "./indication";
export type {
    SurfaceIndication,
    SurfaceProps,
    UseIndicationOptions,
} from "./indication";
export {
    defineIndication,
    materialIndication,
} from "@pureform/binding-web/indication";
export type {
    Indication,
    IndicationTarget,
} from "@pureform/binding-web/indication";
export { useReducedMotion } from "./motion";
export { createPartContext } from "./part-context";
export { Portal } from "./portal";
export type { PortalProps } from "./portal";
export { usePresence } from "./presence";
export type { Presence } from "./presence";
export {
    createSlotProps,
    slotPartProps,
    useComponent,
    useUnstyledComponent,
} from "./parts";
export type {
    ComponentOf,
    ComponentOptions,
    ComponentScope,
    PartOptions,
    PartScope,
    RenderOptions,
    CustomizeProps,
    InnerPropsOf,
    SlotKeyedProps,
    UnstyledComponentOptions,
} from "./parts";
export { combinePartProps, mergePartProps, mergeStyles } from "./props";
export type { PartProps } from "./props";
export {
    PureformProvider,
    useDirection,
    useMotion,
    usePureform,
    useRegistry,
    useThemeVars,
} from "./provider";
export type { PureformProviderProps, PureformState } from "./provider";
export { preloadTheme } from "@pureform/styling-web";
export type { RuntimeTheme, ThemeSchemeVars } from "@pureform/styling-web";

export type {
    IconStyle,
    ProviderTheme,
    ThemeHydration,
    ThemeOverrides,
} from "@pureform/binding-web";
