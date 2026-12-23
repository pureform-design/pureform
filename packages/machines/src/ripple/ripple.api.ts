import type { RippleApi, RippleService } from "./ripple.types";

/** Creates the portable, platform-agnostic semantic API for a ripple service. */
export function createRippleApi(service: RippleService): RippleApi {
    const id = service.prop("id") ?? "ripple";
    const ids = service.prop("ids");

    return {
        id,
        layerId: ids?.layer ?? `ripple:${id}:layer`,
        active: service.computed("active"),
        disabled: Boolean(service.prop("disabled")),
        reducedMotion: service.prop("reducedMotion"),
        variant: service.prop("variant"),
        centered: Boolean(service.prop("centered")),
        rippleClass: service.prop("rippleClass") ?? "",
        color: service.prop("color"),
        timing: service.prop("timing"),
        allowPropagation: Boolean(service.prop("allowPropagation")),
        sparkle: service.prop("sparkle"),
    };
}
