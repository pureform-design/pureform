import type {
    ItemProps,
    ItemState,
    StepperApi,
    StepperService,
} from "./stepper.types";

export function createStepperApi(service: StepperService): StepperApi {
    const { context, computed, prop, send } = service;
    const id = prop("id");
    const customIds = prop("ids");
    const value = context.get("step");
    const count = prop("count");

    const triggerId = (index: number) =>
        customIds.triggerId?.(index) ?? `steps:${id}:trigger:${index}`;
    const contentId = (index: number) =>
        customIds.contentId?.(index) ?? `steps:${id}:content:${index}`;

    const isStepValid = (index: number): boolean =>
        prop("isStepValid")?.(index) ?? true;
    const isStepSkippable = (index: number): boolean =>
        prop("isStepSkippable")?.(index) ?? false;

    const getItemState = ({ index }: ItemProps): ItemState => ({
        index,
        first: index === 0,
        last: index === count - 1,
        current: index === value,
        completed: index < value,
        incomplete: index > value,
        skippable: isStepSkippable(index),
        isValid: isStepValid(index),
        triggerId: triggerId(index),
        contentId: contentId(index),
    });

    return {
        value,
        count,
        percent: computed("percent"),
        hasNextStep: computed("hasNextStep"),
        hasPrevStep: computed("hasPrevStep"),
        isCompleted: computed("isCompleted"),
        linear: prop("linear"),
        orientation: prop("orientation"),
        dir: prop("dir"),
        ids: {
            root: customIds.root ?? `steps:${id}`,
            list: customIds.list ?? `steps:${id}:list`,
            trigger: triggerId,
            content: contentId,
        },
        setStep(step) {
            send({ type: "STEP.SET", value: step });
        },
        goToNextStep() {
            send({ type: "STEP.NEXT" });
        },
        goToPrevStep() {
            send({ type: "STEP.PREV" });
        },
        resetStep() {
            send({ type: "STEP.RESET" });
        },
        isStepValid,
        isStepSkippable,
        getItemState,
    };
}
