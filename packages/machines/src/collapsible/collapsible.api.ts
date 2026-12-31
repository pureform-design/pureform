import type {
    CollapsibleApi,
    CollapsibleService,
    CollapsibleSize,
} from "./collapsible.types";

export function createCollapsibleApi(
    service: CollapsibleService,
): CollapsibleApi {
    const id = service.prop("id");
    const customIds = service.prop("ids");
    const state = service.state.get();
    const open = state === "open";
    const hasCollapsedSize = service.computed("hasCollapsedSize");
    const visible = state === "open" || state === "closing" || hasCollapsedSize;

    return {
        open,
        visible,
        disabled: service.prop("disabled"),
        collapsible: service.prop("collapsible"),
        state,
        size: service.context.get("size"),
        initial: service.context.get("initial"),
        collapsedHeight: service.prop("collapsedHeight"),
        collapsedWidth: service.prop("collapsedWidth"),
        trackTabbableElements: service.prop("trackTabbableElements"),
        dir: service.prop("dir"),
        ids: {
            root: customIds.root ?? `collapsible:${id}`,
            trigger: customIds.trigger ?? `collapsible:${id}:trigger`,
            content: customIds.content ?? `collapsible:${id}:content`,
        },
        setOpen(nextOpen: boolean) {
            service.send({ type: nextOpen ? "OPEN" : "CLOSE" });
        },
        measureSize(size?: CollapsibleSize) {
            if (size) {
                service.send({
                    type: "SIZE.MEASURE",
                    width: size.width,
                    height: size.height,
                });
            } else {
                service.send({ type: "MEASURE" });
            }
        },
    };
}
