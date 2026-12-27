"use client";

// Platform-agnostic React runtime for pureform: controllable state, interaction sources, token
// propagation, part contexts, and icon context. Web-specific bindings live in
// `@pureform/react-web`; React Native bindings live in `@pureform/react-native`.

export { useControllable } from "./controllable";
export type {
    ControllableMachineProps,
    ControllableState,
} from "./controllable";
export { IconContext } from "./icons";
export type { ReactIconOverride, ReactProviderIcons } from "./icons";
export { useInteractionSource, useInteractionState } from "./interaction";
export { createPartContext } from "./part-context";
export type { PartContext } from "./part-context";
export {
    ProvidedTokens,
    ProvidedTokensContext,
    useProvidedTokens,
} from "./provided-tokens";

export { noIndication } from "@pureform/binding-core/indication";
export type {
    IndicationContext,
    IndicationTokens,
    MaterialIndicationOptions,
    MaterialRipple,
} from "@pureform/binding-core/indication";
export type {
    Interaction,
    InteractionKinds,
    InteractionSource,
    InteractionState,
    MutableInteractionSource,
    PointerKind,
} from "@pureform/binding-core/interaction";
export type {
    ChangeDetails,
    ChangeReason,
    Controllable,
    Direction,
    IconRenderProps,
    MotionSetting,
    PartStates,
    PerInstance,
    SlotKeyed,
    Unstyled,
} from "@pureform/binding-core";
