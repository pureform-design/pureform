// Pure, platform-agnostic tags-input state machine on @pureform/fsm-core.
// Zero DOM globals, zero Zag imports.

export { anatomy, chipAnatomy } from "./tags-input.anatomy";
export {
    createTagsInputApi,
    createTagsInputApi as createApi,
    createTagsInputApi as connect,
} from "./tags-input.api";
export { machine } from "./tags-input.machine";
export type {
    ResolvedTagsInputProps,
    TagsInputApi,
    TagsInputApi as Api,
    TagsInputBlurBehavior,
    TagsInputComputed,
    TagsInputContext,
    TagsInputDismissEvent,
    TagsInputElementIds,
    TagsInputEvent,
    TagsInputHighlightChangeDetails,
    TagsInputInputValueChangeDetails,
    TagsInputInteractOutsideHandlers,
    TagsInputItemProps,
    TagsInputItemProps as ChipProps,
    TagsInputItemProps as ItemProps,
    TagsInputItemState,
    TagsInputMachine,
    TagsInputMachine as Machine,
    TagsInputProps,
    TagsInputProps as Props,
    TagsInputRefs,
    TagsInputSchema,
    TagsInputSchema as Schema,
    TagsInputService,
    TagsInputService as Service,
    TagsInputState,
    TagsInputTranslations,
    TagsInputValidateArgs,
    TagsInputValidityChangeDetails,
    TagsInputValueChangeDetails,
} from "./tags-input.types";
