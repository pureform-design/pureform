import { createService } from "@pureform/fsm-core";
import { describe, expect, it, vi } from "vitest";

import * as stepper from ".";

describe("stepper machine", () => {
    it("tracks current, completed, and incomplete states and completion callbacks", () => {
        const onStepChange = vi.fn();
        const onStepComplete = vi.fn();
        const service = createService(stepper.machine, {
            props: {
                id: "s",
                count: 3,
                defaultStep: 1,
                onStepChange,
                onStepComplete,
            },
        });
        service.start();

        const api = stepper.createApi(service);
        expect(api.value).toBe(1);
        expect(api.getItemState({ index: 0 }).completed).toBe(true);
        expect(api.getItemState({ index: 1 }).current).toBe(true);
        expect(api.getItemState({ index: 2 }).incomplete).toBe(true);

        api.goToNextStep();
        api.goToNextStep();
        expect(stepper.createApi(service).isCompleted).toBe(true);
        expect(onStepComplete).toHaveBeenCalledTimes(1);
        expect(onStepChange).toHaveBeenLastCalledWith({ step: 3 });

        stepper.createApi(service).resetStep();
        expect(stepper.createApi(service).value).toBe(0);
        service.stop();
    });

    it("enforces linear mode and step validation", () => {
        const onStepInvalid = vi.fn();
        const service = createService(stepper.machine, {
            props: {
                id: "s-linear",
                count: 4,
                linear: true,
                isStepValid: (step) => step !== 1,
                onStepInvalid,
            },
        });
        service.start();

        stepper.createApi(service).setStep(2);
        expect(stepper.createApi(service).value).toBe(0);
        expect(onStepInvalid).toHaveBeenCalledWith({
            step: 1,
            action: "set",
            targetStep: 2,
        });

        stepper.createApi(service).goToNextStep();
        expect(stepper.createApi(service).value).toBe(1);

        stepper.createApi(service).goToNextStep();
        expect(stepper.createApi(service).value).toBe(1);
        expect(onStepInvalid).toHaveBeenCalledWith({ step: 1, action: "next" });

        stepper.createApi(service).goToPrevStep();
        expect(stepper.createApi(service).value).toBe(0);
        service.stop();
    });

    it("allows skipping invalid steps when isStepSkippable returns true", () => {
        const onStepInvalid = vi.fn();
        const service = createService(stepper.machine, {
            props: {
                id: "s-skip",
                count: 4,
                linear: true,
                isStepValid: (step) => step !== 1,
                isStepSkippable: (step) => step === 1,
                onStepInvalid,
            },
        });
        service.start();

        stepper.createApi(service).setStep(2);
        expect(stepper.createApi(service).value).toBe(2);
        expect(onStepInvalid).not.toHaveBeenCalled();
        service.stop();
    });

    it("skips skippable steps in goToNextStep and goToPrevStep and exposes item state helpers", () => {
        const service = createService(stepper.machine, {
            props: {
                id: "s-skip-nav",
                count: 4,
                linear: true,
                isStepValid: (step) => step !== 2,
                isStepSkippable: (step) => step === 1,
            },
        });
        service.start();

        const api0 = stepper.createApi(service);
        expect(api0.isStepSkippable(1)).toBe(true);
        expect(api0.isStepSkippable(0)).toBe(false);
        expect(api0.isStepValid(2)).toBe(false);
        expect(api0.isStepValid(0)).toBe(true);

        const item1 = api0.getItemState({ index: 1 });
        expect(item1.skippable).toBe(true);
        expect(item1.isValid).toBe(true);
        expect(item1.triggerId).toBe("steps:s-skip-nav:trigger:1");
        expect(item1.contentId).toBe("steps:s-skip-nav:content:1");

        // From step 0, goToNextStep skips skippable step 1 and lands on 2
        api0.goToNextStep();
        expect(stepper.createApi(service).value).toBe(2);

        // From step 2, goToPrevStep skips skippable step 1 and lands back on 0
        stepper.createApi(service).goToPrevStep();
        expect(stepper.createApi(service).value).toBe(0);
        service.stop();
    });

    it("gives the label and caption their parts", () => {
        expect(stepper.anatomy.keys()).toEqual(
            expect.arrayContaining([
                "label",
                "caption",
                "trigger",
                "separator",
            ]),
        );
    });
});
