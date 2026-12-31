import type { TooltipApi, TooltipService } from "./tooltip.types";

export function connect(service: TooltipService): TooltipApi {
    const open = service.state.hasTag("open");

    return {
        open,
        currentPlacement: service.context.get("currentPlacement"),
        triggerValue: service.context.get("triggerValue"),
        setOpen(next: boolean) {
            if (next) {
                if (service.state.hasTag("open")) return;
                service.send({ type: "OPEN" });
            } else {
                if (service.state.get() === "closed") return;
                service.send({ type: "CLOSE" });
            }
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
        openTooltip() {
            if (service.state.hasTag("open")) return;
            service.send({ type: "OPEN" });
        },
        closeTooltip() {
            if (service.state.get() === "closed") return;
            service.send({ type: "CLOSE" });
        },
    };
}
