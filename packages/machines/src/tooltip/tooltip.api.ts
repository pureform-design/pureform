import type { TooltipApi, TooltipService } from "./tooltip.types";

export function connect(service: TooltipService): TooltipApi {
    const open = service.state.hasTag("open");

    return {
        open,
        currentPlacement: service.context.get("currentPlacement"),
        setOpen(next: boolean) {
            if (next === open) return;
            service.send({ type: next ? "OPEN" : "CLOSE" });
        },
        openTooltip() {
            if (open) return;
            service.send({ type: "OPEN" });
        },
        closeTooltip() {
            if (!open) return;
            service.send({ type: "CLOSE" });
        },
    };
}
