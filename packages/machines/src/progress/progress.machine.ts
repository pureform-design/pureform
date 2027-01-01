import { createMachine } from "@pureform/fsm-core";

import type {
    ProgressMachine,
    ProgressSchema,
    ProgressState,
} from "./progress.types";

function clampValue(value: number, min: number, max: number): number {
    if (!Number.isFinite(value)) return min;
    return Math.min(Math.max(value, min), max);
}

function normalizeValue(
    value: number | null | undefined,
    min: number,
    max: number,
): number | null {
    if (value === null || value === undefined) return null;
    return clampValue(value, min, max);
}

export function formatProgressValue(
    value: number | null,
    percent: number | null,
    locale: string,
    formatOptions: Intl.NumberFormatOptions,
): string {
    if (value === null || percent === null) return "";
    const style = formatOptions.style ?? "percent";
    const numeric = style === "percent" ? percent / 100 : value;
    try {
        return new Intl.NumberFormat(locale, {
            ...formatOptions,
            style,
        }).format(numeric);
    } catch {
        return style === "percent" ? `${Math.round(percent)}%` : String(value);
    }
}

export const machine: ProgressMachine = createMachine<ProgressSchema>({
    id: "progress",
    props({ props }) {
        const min = props.min ?? 0;
        const max = props.max ?? 100;
        return {
            id: props.id ?? "progress",
            dir: props.dir ?? "ltr",
            ids: props.ids ?? {},
            value:
                props.value === undefined
                    ? undefined
                    : normalizeValue(props.value, min, max),
            defaultValue:
                props.defaultValue === undefined
                    ? normalizeValue(0, min, max)
                    : normalizeValue(props.defaultValue, min, max),
            min,
            max,
            orientation: props.orientation ?? "horizontal",
            locale: props.locale ?? "en-US",
            formatOptions: props.formatOptions ?? { style: "percent" },
            translations: props.translations,
            onValueChange: props.onValueChange,
        };
    },

    initialState() {
        return "idle";
    },

    context({ bindable, prop }) {
        return {
            value: bindable<number | null>(() => ({
                defaultValue: prop("defaultValue"),
                value: prop("value"),
                onChange(next) {
                    prop("onValueChange")?.({ value: next });
                },
            })),
        };
    },

    watch({ track, context, prop }) {
        track(
            () => [prop("min"), prop("max")],
            () => {
                if (prop("value") !== undefined) return;
                const current = context.get("value");
                if (current === null) return;
                const clamped = clampValue(current, prop("min"), prop("max"));
                if (clamped !== current) {
                    context.set("value", clamped);
                }
            },
        );
    },

    computed: {
        isIndeterminate({ context }) {
            return context.get("value") === null;
        },
        isComplete({ context, prop }) {
            const val = context.get("value");
            return val !== null && val >= prop("max");
        },
        percent({ context, prop }) {
            const val = context.get("value");
            if (val === null) return null;
            const min = prop("min");
            const max = prop("max");
            const span = max - min;
            if (span <= 0) return val >= max ? 100 : 0;
            const ratio = (clampValue(val, min, max) - min) / span;
            return Math.round(ratio * 10000) / 100;
        },
        percentAsString({ context, computed, prop }) {
            return formatProgressValue(
                context.get("value"),
                computed("percent"),
                prop("locale"),
                prop("formatOptions"),
            );
        },
        state({ computed }): ProgressState {
            if (computed("isIndeterminate")) return "indeterminate";
            if (computed("isComplete")) return "complete";
            return "loading";
        },
    },

    states: {
        idle: {
            on: {
                "VALUE.SET": { actions: ["setValue"] },
                "VALUE.SET_MIN": { actions: ["setToMin"] },
                "VALUE.SET_MAX": { actions: ["setToMax"] },
            },
        },
    },

    implementations: {
        actions: {
            setValue({ context, event, prop }) {
                if (event.type !== "VALUE.SET") return;
                const next = normalizeValue(
                    event.value,
                    prop("min"),
                    prop("max"),
                );
                context.set("value", next);
            },
            setToMin({ context, prop }) {
                context.set("value", prop("min"));
            },
            setToMax({ context, prop }) {
                context.set("value", prop("max"));
            },
        },
    },
});
