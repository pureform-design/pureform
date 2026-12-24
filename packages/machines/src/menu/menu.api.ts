import type {
    MenuApi,
    MenuItemProps,
    MenuOptionItemProps,
    MenuService,
} from "./menu.types";

/** Creates the platform-agnostic menu semantic API from a running menu service. */
export function createApi(service: MenuService): MenuApi {
    const id = service.prop("id");
    const ids = service.prop("ids");
    const open = service.state.hasTag("open");
    const highlightedValue = service.context.get("highlightedValue");
    const anchorPoint = service.context.get("anchorPoint");
    const currentPlacement = service.context.get("currentPlacement");

    return {
        open,
        isSubmenu: service.context.get("isSubmenu"),
        hasChildren: service.context.get("hasChildren"),
        highlightedValue,
        anchorPoint,
        currentPlacement,
        dir: service.prop("dir"),
        triggerId: ids?.trigger ?? `menu:${id}:trigger`,
        contextTriggerId: ids?.contextTrigger ?? `menu:${id}:ctx-trigger`,
        positionerId: ids?.positioner ?? `menu:${id}:popper`,
        contentId: ids?.content ?? `menu:${id}:content`,
        itemId: (value: string) => ids?.item?.(value) ?? `menu:${id}:${value}`,
        itemGroupId: (groupId: string) =>
            ids?.group?.(groupId) ?? `menu:${id}:group:${groupId}`,
        itemGroupLabelId: (groupId: string) =>
            ids?.groupLabel?.(groupId) ?? `menu:${id}:group-label:${groupId}`,

        setOpen(nextOpen, options) {
            if (nextOpen) {
                service.send({ type: "OPEN" });
            } else {
                service.send({
                    type: "CLOSE",
                    restoreFocus: options?.restoreFocus,
                });
            }
        },

        close(options) {
            service.send({
                type: "CLOSE",
                restoreFocus: options?.restoreFocus,
            });
        },

        setHighlightedValue(value) {
            service.send({ type: "HIGHLIGHTED_VALUE.SET", value });
        },

        setParent(parent) {
            service.send({ type: "PARENT.SET", parent });
        },

        setChild(child) {
            service.send({ type: "CHILD.ADD", child });
        },

        removeChild(child) {
            service.send({ type: "CHILD.REMOVE", child });
        },

        getItemState(props: MenuItemProps) {
            return {
                highlighted: highlightedValue === props.value,
                disabled: Boolean(props.disabled),
            };
        },

        getOptionItemState(props: MenuOptionItemProps) {
            return {
                highlighted: highlightedValue === props.value,
                disabled: Boolean(props.disabled),
                checked: Boolean(props.checked),
            };
        },
    };
}
