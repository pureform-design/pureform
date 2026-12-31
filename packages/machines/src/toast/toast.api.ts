import type {
    ToastGroupApi,
    ToastGroupService,
    ToastItemApi,
    ToastItemService,
} from "./toast.types";

export function createToastGroupApi<T = unknown>(
    service: ToastGroupService<T>,
): ToastGroupApi<T> {
    const store = service.prop("store");
    return {
        count: service.computed("count"),
        dir: service.prop("dir"),
        placement: service.computed("placement"),
        overlap: service.computed("overlap"),
        expanded: service.context.get("expanded"),
        gap: service.computed("gap"),
        store,
        getToasts() {
            return service.context.get("toasts");
        },
        dismiss(id?: string) {
            if (id !== undefined) {
                service.send({ type: "DISMISS", id });
            } else {
                service.send({ type: "DISMISS_ALL" });
            }
        },
        pause(id?: string) {
            store.pause(id);
        },
        resume(id?: string) {
            store.resume(id);
        },
        expand() {
            service.send({ type: "EXPAND" });
        },
        collapse() {
            service.send({ type: "COLLAPSE" });
        },
    };
}

export function createToastApi<T = unknown>(
    service: ToastItemService<T>,
): ToastItemApi<T> {
    const id = service.prop("id");
    const state = service.state.get();
    const open = state !== "dismissing" && state !== "unmounted";

    return {
        id,
        type: service.prop("type"),
        title: service.prop("title"),
        description: service.prop("description"),
        action: service.prop("action"),
        closable: service.prop("closable"),
        open,
        visible: open,
        paused: state === "visible:paused",
        mounted: service.context.get("mounted"),
        frontmost: service.computed("frontmost"),
        stacked: service.computed("stacked"),
        index: service.prop("index"),
        offset: service.computed("offset"),
        height: service.computed("height"),
        zIndex: service.computed("zIndex"),
        placement: service.computed("placement"),
        dir: service.prop("dir"),
        ids: {
            root: `toast:${id}`,
            title: `toast:${id}:title`,
            description: `toast:${id}:description`,
            closeTrigger: `toast:${id}:close-trigger`,
            actionTrigger: `toast:${id}:action-trigger`,
        },
        dismiss() {
            service.send({ type: "DISMISS" });
        },
        pause() {
            service.send({ type: "PAUSE" });
        },
        resume() {
            service.send({ type: "RESUME" });
        },
        setHeight(height: number) {
            service.prop("parent").prop("store").setHeight(id, height);
        },
    };
}
