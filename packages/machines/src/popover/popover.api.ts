import type { PopoverApi, PopoverService } from "./popover.types";

export function connect(service: PopoverService): PopoverApi {
    const open = service.state.hasTag("open");

    return {
        open,
        modal: service.prop("modal"),
        portalled: service.prop("portalled"),
        currentPlacement: service.context.get("currentPlacement"),
        setOpen(next: boolean) {
            const isOpen = service.state.hasTag("open");
            if (next === isOpen) return;
            service.send({ type: next ? "OPEN" : "CLOSE" });
        },
        close(options) {
            if (!service.state.hasTag("open")) return;
            service.send({
                type: "CLOSE",
                restoreFocus: options?.restoreFocus,
            });
        },
    };
}
