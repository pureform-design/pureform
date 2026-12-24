import type { TooltipApi, TooltipService } from "./tooltip.types";

export function connect(service: TooltipService): TooltipApi {
    const open = service.state.hasTag("open");

    return {
        open,
        currentPlacement: service.context.get("currentPlacement"),
        setOpen(next: boolean) {
            if (next) {
                if (service.state.hasTag("open")) return;
                service.send({ type: "OPEN" });
            } else {
                if (service.state.get() === "closed") return;
                service.send({ type: "CLOSE" });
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
