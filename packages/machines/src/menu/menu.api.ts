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
    const triggerValue = service.context.get("triggerValue");
    const currentPlacement = service.context.get("currentPlacement");
    const itemId = (value: string) =>
        ids?.item?.(value) ?? `menu:${id}:${value}`;

    const triggerId =
        typeof ids?.trigger === "function"
            ? ids.trigger(triggerValue ?? "")
            : (ids?.trigger ?? `menu:${id}:trigger`);
    const contextTriggerId =
        typeof ids?.contextTrigger === "function"
            ? ids.contextTrigger(triggerValue ?? "")
            : (ids?.contextTrigger ?? `menu:${id}:ctx-trigger`);

    return {
        open,
        isSubmenu: service.context.get("isSubmenu"),
        hasChildren: service.context.get("hasChildren"),
        highlightedValue,
        anchorPoint,
        triggerValue,
        currentPlacement,
        dir: service.prop("dir"),
        triggerId,
        contextTriggerId,
        positionerId: ids?.positioner ?? `menu:${id}:popper`,
        contentId: ids?.content ?? `menu:${id}:content`,
        arrowId: ids?.arrow ?? `menu:${id}:arrow`,
        itemId,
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

        setTriggerValue(value) {
            service.send({ type: "TRIGGER_VALUE.SET", value });
        },

        reposition(options) {
            if (options?.placement) {
                service.send({
                    type: "POSITIONING.SET",
                    placement: options.placement,
                });
            }
        },

        addItemListener(props) {
            const { id: targetId, onSelect } = props;
            if (!onSelect) return () => {};
            const map = service.refs.get("itemListeners");
            let set = map.get(targetId);
            if (!set) {
                set = new Set();
                map.set(targetId, set);
            }
            set.add(onSelect);
            return () => {
                const current = map.get(targetId);
                if (!current) return;
                current.delete(onSelect);
                if (current.size === 0) {
                    map.delete(targetId);
                }
            };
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
                id: itemId(props.value),
                highlighted: highlightedValue === props.value,
                disabled: Boolean(props.disabled),
            };
        },

        getOptionItemState(props: MenuOptionItemProps) {
            return {
                id: itemId(props.value),
                highlighted: highlightedValue === props.value,
                disabled: Boolean(props.disabled),
                checked: Boolean(props.checked),
            };
        },
    };
}
