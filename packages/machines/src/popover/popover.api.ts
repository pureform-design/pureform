import type { PopoverApi, PopoverService } from "./popover.types";

export function connect(service: PopoverService): PopoverApi {
    const open = service.state.hasTag("open");

    return {
        open,
        modal: service.prop("modal"),
        portalled: service.prop("portalled"),
        currentPlacement: service.context.get("currentPlacement"),
        setOpen(next: boolean) {
            if (next === open) return;
            service.send({ type: next ? "OPEN" : "CLOSE" });
        },
        close(options) {
            if (!open) return;
            service.send({
                type: "CLOSE",
                restoreFocus: options?.restoreFocus,
            });
        },
    };
}
