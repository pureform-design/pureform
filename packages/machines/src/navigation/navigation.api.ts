import type {
    ItemProps,
    ItemState,
    NavigationApi,
    NavigationService,
} from "./navigation.types";

export function createApi(service: NavigationService): NavigationApi {
    const value = service.context.get("value");
    const disabled = Boolean(service.prop("disabled"));

    const getItemState = (item: ItemProps): ItemState => ({
        current: value === item.value,
        disabled: disabled || Boolean(item.disabled),
    });

    return {
        value,
        disabled,
        setValue(next) {
            service.send({ type: "VALUE.SET", value: next });
        },
        clickItem(itemValue) {
            service.send({ type: "ITEM.CLICK", value: itemValue });
        },
        getItemState,
    };
}
