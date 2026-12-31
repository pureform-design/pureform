import type { PopoverApi, PopoverService } from "./popover.types";

export function connect(service: PopoverService): PopoverApi {
    const open = service.state.hasTag("open");

    return {
        open,
        modal: service.prop("modal"),
        portalled: service.prop("portalled"),
        currentPlacement: service.context.get("currentPlacement"),
        triggerValue: service.context.get("triggerValue"),
        setOpen(next: boolean) {
            const isOpen = service.state.hasTag("open");
            if (next === isOpen) return;
            service.send({ type: next ? "OPEN" : "CLOSE" });
        },
        setTriggerValue(value: string | null) {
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
        close(options) {
            if (!service.state.hasTag("open")) return;
            service.send({
                type: "CLOSE",
                restoreFocus: options?.restoreFocus,
            });
        },
    };
}
