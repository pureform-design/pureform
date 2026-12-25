import type { MutableInteractionSource } from "@pureform/binding-core/interaction";

export {
    allocatePressId,
    claimEvent,
    InteractionEmitter,
    InteractionEmitters,
    isFocusVisible,
    pointerKind,
} from "./emitter";
export type { InteractionElementLike } from "./emitter";
export { rovingIndex } from "./roving";
export type { RovingOptions } from "./roving";

/** The prop a machine accepts when its own surface emits interactions. */
export interface InteractionProps {
    readonly interactionSource?: MutableInteractionSource | undefined;
}

/** The prop a composite machine accepts when each item is its own surface. */
export interface ItemInteractionProps {
    readonly itemInteractionSource?:
        | ((value: string) => MutableInteractionSource)
        | undefined;
}
