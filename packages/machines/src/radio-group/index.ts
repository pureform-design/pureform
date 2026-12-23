export {
    createRadioGroupApi,
    createRadioGroupApi as createApi,
    createRadioGroupApi as connect,
} from "./radio-group.api";
export { machine } from "./radio-group.machine";
export type {
    ElementIds,
    ItemProps,
    ItemState,
    PressSource,
    RadioGroupAction,
    RadioGroupApi,
    RadioGroupApi as Api,
    RadioGroupComputed,
    RadioGroupContext,
    RadioGroupEffect,
    RadioGroupEvent,
    RadioGroupHost,
    RadioGroupMachine,
    RadioGroupPart,
    RadioGroupProps,
    RadioGroupProps as Props,
    RadioGroupRefs,
    RadioGroupSchema,
    RadioGroupService,
    RadioGroupService as Service,
    ResolvedRadioGroupProps,
    ValueChangeDetails,
} from "./radio-group.types";

export const anatomy = {
    keys: (): string[] => [
        "root",
        "label",
        "item",
        "itemText",
        "itemControl",
        "indicator",
    ],
};
