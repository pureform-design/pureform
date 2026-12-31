// Pure, platform-agnostic combobox state machine on @pureform/fsm-core.
// Used by Autocomplete and SearchView.

export { createListCollection as collection } from "@pureform/fsm-collections";
export type {
    CollectionOptions,
    ListCollection,
} from "@pureform/fsm-collections";
export { anatomy, parts, searchViewAnatomy } from "./combobox.anatomy";
export { createApi } from "./combobox.api";
export { machine } from "./combobox.machine";
export type {
    ComboboxApi as Api,
    ComboboxApi,
    ComboboxContext,
    ComboboxDismissEvent,
    ComboboxElementIds,
    ComboboxEvent,
    ComboboxHighlightChangeDetails,
    ComboboxInputValueChangeDetails,
    ComboboxInteractOutsideHandlers,
    ComboboxInteractOutsideHandlers as InteractOutsideHandlers,
    ComboboxItemProps,
    ComboboxItemState,
    ComboboxMachine as Machine,
    ComboboxMachine,
    ComboboxNavigateDetails,
    ComboboxOpenChangeDetails,
    ComboboxPositioningOptions,
    ComboboxProps as Props,
    ComboboxProps,
    ComboboxRefs,
    ComboboxSchema as Schema,
    ComboboxSchema,
    ComboboxSelectionDetails,
    ComboboxService as Service,
    ComboboxService,
    ComboboxTranslations,
    ComboboxTranslations as Translations,
    ComboboxTriggerProps,
    ComboboxTriggerProps as TriggerProps,
    ComboboxValueChangeDetails,
    InputBehavior,
    InputValueChangeReason,
    OpenChangeReason,
    ResolvedComboboxProps,
    SelectionBehavior,
} from "./combobox.types";
