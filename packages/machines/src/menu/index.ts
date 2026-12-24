export { createApi, createApi as connect } from "./menu.api";
export { machine } from "./menu.machine";
export type {
    MenuApi as Api,
    MenuContext,
    MenuContextTriggerProps as ContextTriggerProps,
    MenuElementIds as ElementIds,
    MenuEvent,
    MenuHighlightChangeDetails as HighlightChangeDetails,
    MenuItemGroupLabelProps as ItemGroupLabelProps,
    MenuItemGroupProps as ItemGroupProps,
    MenuItemProps as ItemProps,
    MenuItemState as ItemState,
    MenuMachine as Machine,
    MenuOpenChangeDetails as OpenChangeDetails,
    MenuOptionItemProps as OptionItemProps,
    MenuOptionItemState as OptionItemState,
    MenuPoint as Point,
    MenuPositioningOptions as PositioningOptions,
    MenuProps as Props,
    MenuSchema as Schema,
    MenuSelectDetails as SelectDetails,
    MenuService as Service,
} from "./menu.types";

/** Whether a key press asks for the context menu: the context menu key, or Shift+F10. */
export const isContextMenuKey = (event: {
    readonly key: string;
    readonly shiftKey?: boolean | undefined;
    readonly ctrlKey?: boolean | undefined;
    readonly altKey?: boolean | undefined;
    readonly metaKey?: boolean | undefined;
}): boolean =>
    event.key === "ContextMenu" ||
    (event.key === "F10" &&
        !!event.shiftKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.metaKey);
