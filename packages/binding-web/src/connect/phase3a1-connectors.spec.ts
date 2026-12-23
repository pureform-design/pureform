import { createService } from "@pureform/fsm-core";
import * as avatar from "@pureform/machines/avatar";
import * as buttonGroup from "@pureform/machines/button-group";
import * as clipboard from "@pureform/machines/clipboard";
import * as radioGroup from "@pureform/machines/radio-group";
import * as switchControl from "@pureform/machines/switch";
import { afterEach, describe, expect, it, vi } from "vitest";

import { connectAvatarWeb, syncAvatarImageWeb } from "./avatar";
import { connectButtonGroupWeb } from "./button-group";
import { connectClipboardWeb } from "./clipboard";
import { connectRadioGroupWeb } from "./radio-group";
import { connectSwitchWeb } from "./switch";

afterEach(() => {
    document.body.innerHTML = "";
});

describe("Phase 3A-1 web connectors", () => {
    it("connectSwitchWeb renders role='switch' and toggles on change", () => {
        const service = createService(switchControl.machine, {
            props: { id: "wifi", defaultChecked: false },
        });
        service.start();

        const api = connectSwitchWeb(service);
        const inputProps = api.getHiddenInputProps();
        expect(inputProps.role).toBe("switch");
        expect(inputProps.type).toBe("checkbox");
        expect(api.getRootProps()["data-state"]).toBe("unchecked");

        (inputProps.onChange as () => void)();
        expect(connectSwitchWeb(service).checked).toBe(true);
        expect(connectSwitchWeb(service).getThumbProps()["data-state"]).toBe(
            "checked",
        );

        service.stop();
    });

    it("connectRadioGroupWeb renders role='radiogroup', aria-invalid, and deduplicates click+change", () => {
        const onValueChange = vi.fn();
        const service = createService(radioGroup.machine, {
            props: { id: "size", value: "a", invalid: true, onValueChange },
        });
        service.start();

        const api = connectRadioGroupWeb(service);
        expect(api.getRootProps().role).toBe("radiogroup");
        expect(api.getItemHiddenInputProps({ value: "a" }).checked).toBe(true);
        expect(api.getItemHiddenInputProps({ value: "b" }).checked).toBe(false);
        expect(
            api.getItemHiddenInputProps({ value: "a" })["aria-invalid"],
        ).toBe(true);

        const inputB = api.getItemHiddenInputProps({ value: "b" });
        (inputB.onClick as (e: MouseEvent) => void)(new MouseEvent("click"));
        (inputB.onChange as () => void)();
        expect(onValueChange).toHaveBeenCalledTimes(1);
        expect(onValueChange).toHaveBeenCalledWith({ value: "b" });

        service.stop();
    });

    it("connectButtonGroupWeb uses role='group', aria-pressed, and RTL-aware arrow focus", () => {
        for (const [dir, arrow] of [
            ["ltr", "ArrowRight"],
            ["rtl", "ArrowLeft"],
        ] as const) {
            const service = createService(buttonGroup.machine, {
                props: { id: `bg-${dir}`, dir, defaultValue: ["week"] },
            });
            service.start();

            const api = connectButtonGroupWeb(service);
            const root = document.createElement("div");
            const rootProps = api.getRootProps();
            expect(rootProps.role).toBe("group");
            root.id = String(rootProps.id);
            document.body.append(root);

            const buttons = ["day", "week", "month"].map((value) => {
                const btn = document.createElement("button");
                const p = api.getItemProps({ value });
                expect(p.role).toBeUndefined();
                expect(p["aria-checked"]).toBeUndefined();
                expect(p["aria-pressed"]).toBe(value === "week");
                btn.id = String(p.id);
                btn.setAttribute("data-scope", String(p["data-scope"]));
                btn.setAttribute("data-part", String(p["data-part"]));
                btn.addEventListener("keydown", (e) => {
                    (p.onKeyDown as (ev: KeyboardEvent) => void)(e);
                });
                root.append(btn);
                return btn;
            });

            buttons[0]!.focus();
            buttons[0]!.dispatchEvent(
                new KeyboardEvent("keydown", {
                    key: arrow,
                    bubbles: true,
                    cancelable: true,
                }),
            );
            expect(document.activeElement, dir).toBe(buttons[1]);

            service.stop();
            document.body.innerHTML = "";
        }
    });

    it("connectAvatarWeb hides image until loaded and syncAvatarImageWeb handles cached images", () => {
        const service = createService(avatar.machine, {
            props: { id: "av" },
        });
        service.start();

        expect(connectAvatarWeb(service).getImageProps().hidden).toBe(true);
        expect(connectAvatarWeb(service).getFallbackProps().hidden).toBe(false);

        const fakeImg = {
            currentSrc: "https://example.com/a.png",
            complete: true,
            naturalWidth: 64,
            naturalHeight: 64,
            getAttribute: () => "https://example.com/a.png",
        } as unknown as HTMLImageElement;
        syncAvatarImageWeb(fakeImg, service);

        expect(connectAvatarWeb(service).getImageProps().hidden).toBe(false);
        expect(connectAvatarWeb(service).getFallbackProps().hidden).toBe(true);

        const loadingImg = {
            currentSrc: "",
            complete: false,
            naturalWidth: 0,
            naturalHeight: 0,
            getAttribute: () => "https://example.com/b.png",
        } as unknown as HTMLImageElement;
        syncAvatarImageWeb(loadingImg, service);

        expect(connectAvatarWeb(service).getImageProps().hidden).toBe(true);
        expect(connectAvatarWeb(service).getFallbackProps().hidden).toBe(false);

        service.stop();
    });

    it("connectClipboardWeb copies via injected copy writer and updates trigger aria-label", () => {
        const writer = vi.fn();
        const service = createService(clipboard.machine, {
            props: {
                id: "cb",
                value: "hello",
                copy: writer,
                translations: {
                    triggerLabel: (copied) => (copied ? "Copied" : "Copy"),
                },
            },
        });
        service.start();

        const api = connectClipboardWeb(service);
        expect(api.getTriggerProps()["aria-label"]).toBe("Copy");
        api.copy();
        expect(writer).toHaveBeenCalledWith("hello");
        expect(
            connectClipboardWeb(service).getTriggerProps()["aria-label"],
        ).toBe("Copied");

        service.stop();
    });

    it("connectButtonGroupWeb keeps an enabled item tabbable when the selected item is disabled", async () => {
        const service = createService(buttonGroup.machine, {
            props: { id: "bg-disabled-selected", defaultValue: ["a"] },
        });
        service.start();

        const api = connectButtonGroupWeb(service);
        // Render enabled items before the disabled selected item.
        api.getItemProps({ value: "b" });
        api.getItemProps({ value: "c" });
        api.getItemProps({ value: "a", disabled: true });
        await Promise.resolve();

        const nextApi = connectButtonGroupWeb(service);
        expect(nextApi.getItemProps({ value: "b" }).tabIndex).toBe(0);
        expect(nextApi.getItemProps({ value: "c" }).tabIndex).toBe(0);
        expect(
            nextApi.getItemProps({ value: "a", disabled: true }).tabIndex,
        ).toBeUndefined();

        service.updateProps({
            id: "bg-disabled-selected",
            multiple: true,
            value: ["a", "b"],
        });
        const apiWithEnabledSelected = connectButtonGroupWeb(service);
        expect(
            apiWithEnabledSelected.getItemProps({ value: "a", disabled: true })
                .tabIndex,
        ).toBeUndefined();
        expect(
            apiWithEnabledSelected.getItemProps({ value: "b" }).tabIndex,
        ).toBe(0);
        expect(
            apiWithEnabledSelected.getItemProps({ value: "c" }).tabIndex,
        ).toBe(-1);

        service.stop();
    });
});
