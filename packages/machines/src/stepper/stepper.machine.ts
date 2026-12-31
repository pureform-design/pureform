import { createMachine } from "@pureform/fsm-core";

import type { StepperMachine, StepperSchema } from "./stepper.types";

const clampStep = (step: number, count: number): number =>
    Math.min(Math.max(0, Math.floor(step)), Math.max(0, count));

export const machine: StepperMachine = createMachine<StepperSchema>({
    id: "stepper",
    props({ props }) {
        const count = Math.max(0, Math.floor(props.count ?? 1));
        return {
            id: props.id ?? "stepper",
            dir: props.dir ?? "ltr",
            ids: props.ids ?? {},
            count,
            step: props.step,
            defaultStep: clampStep(props.defaultStep ?? 0, count),
            linear: props.linear ?? false,
            orientation: props.orientation ?? "horizontal",
            isStepValid: props.isStepValid,
            isStepSkippable: props.isStepSkippable,
            onStepChange: props.onStepChange,
            onStepComplete: props.onStepComplete,
            onStepInvalid: props.onStepInvalid,
            itemInteractionSource: props.itemInteractionSource,
        };
    },

    initialState() {
        return "idle";
    },

    context({ bindable, prop }) {
        return {
            step: bindable<number>(() => ({
                defaultValue: prop("defaultStep"),
                value: prop("step"),
                onChange(step) {
                    prop("onStepChange")?.({ step });
                    if (step === prop("count")) {
                        prop("onStepComplete")?.();
                    }
                },
            })),
        };
    },

    computed: {
        percent({ context, prop }) {
            const count = prop("count");
            if (count <= 0) return 0;
            return Math.min(
                100,
                Math.round((context.get("step") / count) * 100),
            );
        },
        hasNextStep({ context, prop }) {
            return context.get("step") < prop("count");
        },
        hasPrevStep({ context }) {
            return context.get("step") > 0;
        },
        isCompleted({ context, prop }) {
            return context.get("step") >= prop("count");
        },
    },

    states: {
        idle: {
            on: {
                "STEP.SET": { actions: ["setStep"] },
                "STEP.NEXT": { actions: ["goToNextStep"] },
                "STEP.PREV": { actions: ["goToPrevStep"] },
                "STEP.RESET": { actions: ["resetStep"] },
            },
        },
    },

    implementations: {
        actions: {
            setStep({ context, event, prop }) {
                if (event.type !== "STEP.SET") return;
                const count = prop("count");
                const current = context.get("step");
                const target = clampStep(event.value, count);
                if (target === current) return;

                if (target > current) {
                    const isStepValid = prop("isStepValid");
                    const isStepSkippable = prop("isStepSkippable");
                    const linear = prop("linear");
                    for (let i = current; i < target; i++) {
                        const skippable = isStepSkippable?.(i) ?? false;
                        if (skippable) continue;
                        if (linear && i > current) {
                            prop("onStepInvalid")?.({
                                step: i,
                                action: "set",
                                targetStep: target,
                            });
                            return;
                        }
                        if (isStepValid && !isStepValid(i)) {
                            prop("onStepInvalid")?.({
                                step: i,
                                action: "set",
                                targetStep: target,
                            });
                            return;
                        }
                    }
                }

                context.set("step", target);
            },
            goToNextStep({ context, prop }) {
                const count = prop("count");
                const current = context.get("step");
                if (current >= count) return;
                const isStepSkippable = prop("isStepSkippable");
                const isStepValid = prop("isStepValid");
                if (
                    !(isStepSkippable?.(current) ?? false) &&
                    isStepValid &&
                    !isStepValid(current)
                ) {
                    prop("onStepInvalid")?.({
                        step: current,
                        action: "next",
                    });
                    return;
                }
                let next = current + 1;
                while (next < count && (isStepSkippable?.(next) ?? false)) {
                    next += 1;
                }
                context.set("step", Math.min(next, count));
            },
            goToPrevStep({ context, prop }) {
                const current = context.get("step");
                if (current <= 0) return;
                const isStepSkippable = prop("isStepSkippable");
                let prev = current - 1;
                while (prev > 0 && (isStepSkippable?.(prev) ?? false)) {
                    prev -= 1;
                }
                context.set("step", Math.max(0, prev));
            },
            resetStep({ context }) {
                context.set("step", 0);
            },
        },
    },
});
