import type {
    TabsApi,
    TabsService,
    TriggerProps,
    TriggerState,
} from "./tabs.types";

export function createTabsApi(service: TabsService): TabsApi {
    const { context, prop, send } = service;
    const id = prop("id");
    const customIds = prop("ids");
    const value = context.get("value");
    const focusedValue = context.get("focusedValue");

    const getTriggerState = (props: TriggerProps): TriggerState => ({
        selected: value === props.value,
        focused: focusedValue === props.value,
        disabled: Boolean(props.disabled),
    });

    return {
        value,
        focusedValue,
        focused: service.state.matches("focused"),
        orientation: prop("orientation"),
        activationMode: prop("activationMode"),
        loopFocus: prop("loopFocus"),
        deselectable: prop("deselectable"),
        composite: prop("composite"),
        dir: prop("dir"),
        ids: {
            root: customIds.root ?? `tabs:${id}`,
            list: customIds.list ?? `tabs:${id}:list`,
            indicator: customIds.indicator ?? `tabs:${id}:indicator`,
            trigger: (val: string) =>
                customIds.trigger?.(val) ?? `tabs:${id}:trigger:${val}`,
            content: (val: string) =>
                customIds.content?.(val) ?? `tabs:${id}:content:${val}`,
        },
        focus() {
            const target = focusedValue ?? value;
            if (target !== null) {
                send({ type: "TAB.FOCUS", value: target });
            }
        },
        selectNext() {
            // DOM-backed navigation is provided by platform connectors (e.g. connectTabsWeb).
        },
        selectPrev() {
            // DOM-backed navigation is provided by platform connectors (e.g. connectTabsWeb).
        },
        syncTabIndex() {
            // DOM-backed tabindex sync is provided by platform connectors (e.g. connectTabsWeb).
        },
        setValue(nextValue) {
            send({ type: "VALUE.SET", value: nextValue });
        },
        clearValue() {
            send({ type: "VALUE.CLEAR" });
        },
        getTriggerState,
    };
}
