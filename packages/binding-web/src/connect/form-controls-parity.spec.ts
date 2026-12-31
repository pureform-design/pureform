import { createService } from "@pureform/fsm-core";
import * as checkbox from "@pureform/machines/checkbox";
import * as pinInput from "@pureform/machines/pin-input";
import * as ratingGroup from "@pureform/machines/rating-group";
import * as switchControl from "@pureform/machines/switch";
import * as textField from "@pureform/machines/text-field";
import { describe, expect, it, vi } from "vitest";

import { connectCheckboxWeb } from "./checkbox";
import { connectPinInputWeb } from "./pin-input";
import { connectRatingGroupWeb } from "./rating-group";
import { connectSwitchWeb } from "./switch";
import { connectTextFieldWeb } from "./text-field";

describe("Slice 3 form-control web connectors", () => {
    it("checkbox exposes getLabelProps with matching id and data attributes", () => {
        const service = createService(checkbox.machine, {
            props: {
                id: "terms",
                defaultChecked: true,
                invalid: true,
                readOnly: true,
            },
        });
        service.start();
        const api = connectCheckboxWeb(service);
        const label = api.getLabelProps();
        expect(label.id).toBe("checkbox:terms:label");
        expect(label["data-scope"]).toBe("checkbox");
        expect(label["data-part"]).toBe("label");
        expect(label["data-state"]).toBe("checked");
        expect(label["data-invalid"]).toBe("");
        expect(label["data-readonly"]).toBe("");
        service.stop();
    });

    it("switch reflects label on aria-label and stringifies numeric value", () => {
        const service = createService(switchControl.machine, {
            props: {
                id: "notify",
                label: "Notifications",
                value: 42,
            },
        });
        service.start();
        const api = connectSwitchWeb(service);
        const input = api.getHiddenInputProps();
        expect(input["aria-label"]).toBe("Notifications");
        expect(input.value).toBe("42");
        service.stop();
    });

    it("rating-group exposes invalid, autoFocus, and form-reset / fieldset tracking", async () => {
        const service = createService(ratingGroup.machine, {
            props: {
                id: "rate",
                defaultValue: 2,
                invalid: true,
                autoFocus: true,
            },
        });
        service.start();

        const form = document.createElement("form");
        const fieldset = document.createElement("fieldset");
        const hiddenInput = document.createElement("input");
        const star2 = document.createElement("span");
        star2.tabIndex = 0;
        fieldset.append(hiddenInput, star2);
        form.append(fieldset);
        document.body.append(form);

        try {
            const api = connectRatingGroupWeb(service);
            expect(api.getRootProps()["data-invalid"]).toBe("");
            expect(api.getControlProps()["aria-invalid"]).toBe(true);
            expect(api.getHiddenInputProps()["aria-invalid"]).toBe(true);

            const hiddenProps = api.getHiddenInputProps() as {
                ref?: (el: HTMLInputElement | null) => void;
            };
            hiddenProps.ref?.(hiddenInput);

            const item2Props = api.getItemProps({ index: 2 }) as {
                ref?: (el: HTMLElement | null) => void;
            };
            item2Props.ref?.(star2);
            expect(document.activeElement).toBe(star2);

            service.send({ type: "ITEM.CLICK", index: 5 });
            expect(connectRatingGroupWeb(service).value).toBe(5);

            form.reset();
            await new Promise((r) => setTimeout(r, 10));
            expect(connectRatingGroupWeb(service).value).toBe(2);

            fieldset.disabled = true;
            await new Promise((r) => setTimeout(r, 10));
            expect(connectRatingGroupWeb(service).disabled).toBe(true);

            hiddenProps.ref?.(null);
        } finally {
            form.remove();
            service.stop();
        }
    });

    it("pin-input supports autoFocus, autoSubmit, pattern, fieldset disabled, and form reset", async () => {
        const service = createService(pinInput.machine, {
            props: {
                id: "otp",
                name: "pin",
                count: 2,
                defaultValue: ["1", ""],
                pattern: "^[0-9]$",
                autoFocus: true,
                autoSubmit: true,
            },
        });
        service.start();

        const form = document.createElement("form");
        const submittedPins: (FormDataEntryValue | null)[] = [];
        const onSubmit = vi.fn((e: Event) => {
            e.preventDefault();
            submittedPins.push(new FormData(form).get("pin"));
        });
        form.addEventListener("submit", onSubmit);
        const fieldset = document.createElement("fieldset");
        const hiddenInput = document.createElement("input");
        const input0 = document.createElement("input");
        const input1 = document.createElement("input");
        fieldset.append(hiddenInput, input0, input1);
        form.append(fieldset);
        document.body.append(form);

        try {
            const api = connectPinInputWeb(service);
            expect(api.getInputProps({ index: 0 }).pattern).toBe("^[0-9]$");

            const hiddenProps = api.getHiddenInputProps() as {
                ref?: (el: HTMLInputElement | null) => void;
                name?: string;
                value?: string;
                pattern?: string;
                minLength?: number;
                maxLength?: number;
            };
            hiddenInput.name = hiddenProps.name ?? "";
            hiddenInput.value = hiddenProps.value ?? "";
            if (hiddenProps.pattern) hiddenInput.pattern = hiddenProps.pattern;
            if (hiddenProps.minLength !== undefined) {
                hiddenInput.minLength = hiddenProps.minLength;
            }
            if (hiddenProps.maxLength !== undefined) {
                hiddenInput.maxLength = hiddenProps.maxLength;
            }
            hiddenProps.ref?.(hiddenInput);

            const p0 = api.getInputProps({ index: 0 }) as {
                ref?: (el: HTMLInputElement | null) => void;
            };
            const p1 = api.getInputProps({ index: 1 }) as {
                ref?: (el: HTMLInputElement | null) => void;
                onFocus?: (e: FocusEvent) => void;
                onChange?: (e: { currentTarget: HTMLInputElement }) => void;
            };
            p0.ref?.(input0);
            p1.ref?.(input1);
            expect(document.activeElement).toBe(input0);

            p1.onFocus?.({ currentTarget: input1 } as unknown as FocusEvent);
            input1.value = "2";
            p1.onChange?.({ currentTarget: input1 });
            expect(connectPinInputWeb(service).valueAsString).toBe("12");
            expect(onSubmit).toHaveBeenCalledTimes(1);
            expect(submittedPins).toEqual(["12"]);

            form.reset();
            await new Promise((r) => setTimeout(r, 10));
            expect(connectPinInputWeb(service).value).toEqual(["1", ""]);

            fieldset.disabled = true;
            await new Promise((r) => setTimeout(r, 10));
            expect(connectPinInputWeb(service).disabled).toBe(true);

            hiddenProps.ref?.(null);
        } finally {
            form.remove();
            service.stop();
        }
    });

    it("pin-input does not autoSubmit on form reset to a complete defaultValue, including controlled resets", async () => {
        // Uncontrolled: complete defaultValue, clear cell, reset -> no submit; user re-entry -> submits once.
        const onSubmit = vi.fn((e: Event) => e.preventDefault());
        const form = document.createElement("form");
        form.addEventListener("submit", onSubmit);
        const hiddenInput = document.createElement("input");
        const input0 = document.createElement("input");
        const input1 = document.createElement("input");
        form.append(hiddenInput, input0, input1);
        document.body.append(form);

        const service = createService(pinInput.machine, {
            props: {
                id: "pin-reset-complete",
                count: 2,
                defaultValue: ["1", "2"],
                autoSubmit: true,
            },
        });
        service.start();

        try {
            const api = connectPinInputWeb(service);
            (
                api.getHiddenInputProps() as {
                    ref?: (el: HTMLInputElement | null) => void;
                }
            ).ref?.(hiddenInput);
            (
                api.getInputProps({ index: 0 }) as {
                    ref?: (el: HTMLInputElement | null) => void;
                }
            ).ref?.(input0);
            const p1 = api.getInputProps({ index: 1 }) as {
                ref?: (el: HTMLInputElement | null) => void;
                onFocus?: (e: FocusEvent) => void;
                onChange?: (e: { currentTarget: HTMLInputElement }) => void;
            };
            p1.ref?.(input1);

            // Clear cell 1 -> incomplete
            p1.onFocus?.({ currentTarget: input1 } as unknown as FocusEvent);
            input1.value = "";
            p1.onChange?.({ currentTarget: input1 });
            expect(connectPinInputWeb(service).complete).toBe(false);
            expect(onSubmit).toHaveBeenCalledTimes(0);

            // Reset restores ["1", "2"] -> must NOT auto-submit
            form.reset();
            await new Promise((r) => setTimeout(r, 10));
            expect(connectPinInputWeb(service).value).toEqual(["1", "2"]);
            expect(onSubmit).toHaveBeenCalledTimes(0);

            // Subsequent user edit still auto-submits once
            p1.onFocus?.({ currentTarget: input1 } as unknown as FocusEvent);
            input1.value = "";
            p1.onChange?.({ currentTarget: input1 });
            input1.value = "9";
            p1.onChange?.({ currentTarget: input1 });
            expect(connectPinInputWeb(service).valueAsString).toBe("19");
            expect(onSubmit).toHaveBeenCalledTimes(1);

            (
                api.getHiddenInputProps() as {
                    ref?: (el: HTMLInputElement | null) => void;
                }
            ).ref?.(null);
        } finally {
            form.remove();
            service.stop();
        }

        // Controlled: reset value arrives on a later render -> must NOT auto-submit.
        const onControlledSubmit = vi.fn((e: Event) => e.preventDefault());
        const controlledForm = document.createElement("form");
        controlledForm.addEventListener("submit", onControlledSubmit);
        const cHidden = document.createElement("input");
        const cInput0 = document.createElement("input");
        const cInput1 = document.createElement("input");
        controlledForm.append(cHidden, cInput0, cInput1);
        document.body.append(controlledForm);

        const cService = createService(pinInput.machine, {
            props: {
                id: "pin-reset-controlled",
                count: 2,
                defaultValue: ["1", "2"],
                value: ["1", ""],
                autoSubmit: true,
            },
        });
        cService.start();

        try {
            const cApi = connectPinInputWeb(cService);
            (
                cApi.getHiddenInputProps() as {
                    ref?: (el: HTMLInputElement | null) => void;
                }
            ).ref?.(cHidden);
            (
                cApi.getInputProps({ index: 0 }) as {
                    ref?: (el: HTMLInputElement | null) => void;
                }
            ).ref?.(cInput0);
            (
                cApi.getInputProps({ index: 1 }) as {
                    ref?: (el: HTMLInputElement | null) => void;
                }
            ).ref?.(cInput1);

            controlledForm.reset();
            await new Promise((r) => setTimeout(r, 10));
            // Owner applies reset state on a later render
            cService.updateProps({
                id: "pin-reset-controlled",
                count: 2,
                defaultValue: ["1", "2"],
                value: ["1", "2"],
                autoSubmit: true,
            });
            expect(connectPinInputWeb(cService).complete).toBe(true);
            expect(onControlledSubmit).toHaveBeenCalledTimes(0);

            (
                cApi.getHiddenInputProps() as {
                    ref?: (el: HTMLInputElement | null) => void;
                }
            ).ref?.(null);
        } finally {
            controlledForm.remove();
            cService.stop();
        }
    });

    it("text-field supports ignorePasswordManagers, autoComplete default, ids.visibilityTrigger, and dynamic translations", () => {
        const service = createService(textField.machine, {
            props: {
                id: "pw",
                secure: true,
                ignorePasswordManagers: true,
                ids: { visibilityTrigger: "custom-toggle" },
                translations: {
                    visibilityTrigger: (visible) =>
                        visible ? "Hide secret" : "Show secret",
                },
            },
        });
        service.start();

        const api = connectTextFieldWeb(service);
        const input = api.getInputProps();
        expect(input.type).toBe("password");
        expect(input.autoComplete).toBe("current-password");
        expect(input["data-1p-ignore"]).toBe("");
        expect(input["data-lpignore"]).toBe("true");
        expect(input["data-bwignore"]).toBe("");
        expect(input["data-form-type"]).toBe("other");

        const trigger = api.getVisibilityTriggerProps() as {
            id?: string;
            "aria-label"?: string;
            "aria-pressed"?: boolean;
            onClick?: () => void;
        };
        expect(trigger.id).toBe("custom-toggle");
        expect(trigger["aria-label"]).toBe("Show secret");
        expect(trigger["aria-pressed"]).toBe(false);

        trigger.onClick?.();
        const apiAfter = connectTextFieldWeb(service);
        expect(apiAfter.getInputProps().type).toBe("text");
        expect(apiAfter.getVisibilityTriggerProps()["aria-label"]).toBe(
            "Hide secret",
        );
        expect(apiAfter.getVisibilityTriggerProps()["aria-pressed"]).toBe(true);
        service.stop();
    });
});
