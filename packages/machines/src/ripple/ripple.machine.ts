import { createMachine } from "@pureform/fsm-core";

import type { RippleSchema } from "./ripple.types";

/** Pure headless ripple state machine; platform bindings attach the visual ink driver. */
export const machine = createMachine<RippleSchema>({
    id: "ripple",

    props({ props }) {
        return {
            id: props.id ?? "ripple",
            variant: "ink-well",
            ...props,
        };
    },

    initialState() {
        return "ready";
    },

    computed: {
        active({ prop }) {
            return !prop("disabled") && prop("reducedMotion") !== true;
        },
    },

    states: {
        ready: {},
    },
});
