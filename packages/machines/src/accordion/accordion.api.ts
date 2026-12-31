import type {
    AccordionApi,
    AccordionService,
    ItemProps,
    ItemState,
} from "./accordion.types";

export function createAccordionApi(service: AccordionService): AccordionApi {
    const { context, prop, send } = service;
    const id = prop("id");
    const customIds = prop("ids");
    const value = context.get("value");
    const focusedValue = context.get("focusedValue");
    const groupDisabled = prop("disabled");

    const getItemState = (props: ItemProps): ItemState => ({
        expanded: value.includes(props.value),
        focused: focusedValue === props.value,
        disabled: Boolean(props.disabled || groupDisabled),
    });

    return {
        value,
        focusedValue,
        focused: service.state.matches("focused"),
        multiple: prop("multiple"),
        collapsible: prop("collapsible"),
        disabled: groupDisabled,
        orientation: prop("orientation"),
        dir: prop("dir"),
        ids: {
            root: customIds.root ?? `accordion:${id}`,
            item: (val: string) =>
                customIds.item?.(val) ?? `accordion:${id}:item:${val}`,
            itemTrigger: (val: string) =>
                customIds.itemTrigger?.(val) ??
                `accordion:${id}:trigger:${val}`,
            itemContent: (val: string) =>
                customIds.itemContent?.(val) ??
                `accordion:${id}:content:${val}`,
        },
        setValue(nextValue) {
            send({ type: "VALUE.SET", value: nextValue });
        },
        getItemState,
    };
}
