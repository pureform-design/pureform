// Web DOM connector for the pure @pureform/machines/progress state machine.

import * as progress from "@pureform/machines/progress";

import type { WebNormalizeProps } from "./button";

const identityNormalize: WebNormalizeProps = (props) => props;

export interface ProgressWebApi extends progress.Api {
    readonly getRootProps: () => Record<string, unknown>;
    readonly getLabelProps: () => Record<string, unknown>;
    readonly getTrackProps: () => Record<string, unknown>;
    readonly getRangeProps: () => Record<string, unknown>;
    readonly getValueTextProps: () => Record<string, unknown>;
    readonly getViewProps: (props: {
        readonly state: progress.ProgressState;
    }) => Record<string, unknown>;
    readonly getCircleProps: () => Record<string, unknown>;
    readonly getCircleTrackProps: () => Record<string, unknown>;
    readonly getCircleRangeProps: () => Record<string, unknown>;
}

/** Connects a running progress FSM service to Web DOM attribute props. */
export function connectProgressWeb(
    service: progress.Service,
    normalize: WebNormalizeProps = identityNormalize,
): ProgressWebApi {
    const api = progress.createApi(service);
    const commonAttrs = {
        dir: api.dir,
        "data-scope": "progress",
        "data-state": api.state,
        "data-orientation": api.orientation,
        "data-value": api.value ?? undefined,
        "data-min": api.min,
        "data-max": api.max,
    };

    return {
        ...api,

        getRootProps() {
            return normalize({
                ...commonAttrs,
                id: api.ids.root,
                role: "progressbar",
                "aria-valuemin": api.min,
                "aria-valuemax": api.max,
                "aria-valuenow": api.isIndeterminate
                    ? undefined
                    : (api.value ?? undefined),
                "aria-valuetext": api.valueText,
                "aria-labelledby": api.ids.label,
                "data-part": "root",
                style: {
                    "--percent": api.percent ?? undefined,
                },
            });
        },

        getLabelProps() {
            return normalize({
                ...commonAttrs,
                id: api.ids.label,
                "data-part": "label",
            });
        },

        getTrackProps() {
            return normalize({
                ...commonAttrs,
                id: api.ids.track,
                "data-part": "track",
            });
        },

        getRangeProps() {
            const size = api.isIndeterminate ? undefined : `${api.percent}%`;
            return normalize({
                ...commonAttrs,
                "data-part": "range",
                style:
                    api.orientation === "vertical"
                        ? { height: size }
                        : { width: size },
            });
        },

        getValueTextProps() {
            return normalize({
                ...commonAttrs,
                id: api.ids.valueText,
                "aria-live": "polite",
                "data-part": "value-text",
            });
        },

        getViewProps({ state }) {
            return normalize({
                ...commonAttrs,
                "data-part": "view",
                hidden: api.state !== state,
            });
        },

        getCircleProps() {
            return normalize({
                ...commonAttrs,
                id: api.ids.circle,
                "data-part": "circle",
                style: {
                    "--size": "48px",
                    "--thickness": "4px",
                    "--percent": api.percent ?? undefined,
                    "--radius": "calc(var(--size) / 2 - var(--thickness) / 2)",
                    "--circumference": "calc(2 * 3.14159 * var(--radius))",
                    "--offset": api.isIndeterminate
                        ? undefined
                        : "calc(var(--circumference) * (100 - var(--percent)) / 100)",
                },
            });
        },

        getCircleTrackProps() {
            return normalize({
                ...commonAttrs,
                "data-part": "circle-track",
                cx: "calc(var(--size) / 2)",
                cy: "calc(var(--size) / 2)",
                r: "var(--radius)",
                fill: "transparent",
                strokeWidth: "var(--thickness)",
            });
        },

        getCircleRangeProps() {
            return normalize({
                ...commonAttrs,
                "data-part": "circle-range",
                cx: "calc(var(--size) / 2)",
                cy: "calc(var(--size) / 2)",
                r: "var(--radius)",
                fill: "transparent",
                strokeWidth: "var(--thickness)",
                strokeDasharray: "var(--circumference)",
                strokeDashoffset: api.isIndeterminate
                    ? undefined
                    : "var(--offset)",
            });
        },
    };
}
