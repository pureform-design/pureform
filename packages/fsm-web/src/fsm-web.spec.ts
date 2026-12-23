import { createPartRegistry } from "@pureform/fsm-core";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
    claimEvent,
    composeEventHandlers,
    createWebDismissLayerPort,
    createWebFocusPort,
    createWebFormControlPort,
    createWebScrollLockPort,
    isEventClaimed,
    isFieldsetDisabled,
    mergeWebProps,
} from "./index";

afterEach(() => {
    document.body.innerHTML = "";
});

describe("@pureform/fsm-web event & prop composition", () => {
    it("runs consumer handler first and cancels builtin on preventDefault()", () => {
        const order: string[] = [];
        const builtin = vi.fn(() => order.push("builtin"));
        const consumer = vi.fn(
            (e: { defaultPrevented: boolean; preventDefault(): void }) => {
                order.push("consumer");
                e.preventDefault();
            },
        );

        const merged = mergeWebProps(
            { onClick: builtin, className: "base" },
            { onClick: consumer, className: "extra" },
        );

        let prevented = false;
        const fakeEvent = {
            get defaultPrevented() {
                return prevented;
            },
            preventDefault() {
                prevented = true;
            },
        };

        (merged.onClick as (e: typeof fakeEvent) => void)(fakeEvent);
        expect(order).toEqual(["consumer"]);
        expect(builtin).not.toHaveBeenCalled();
        expect(merged.className).toBe("base extra");
    });

    it("runs builtin when consumer does not call preventDefault()", () => {
        const order: string[] = [];
        const composed = composeEventHandlers(
            () => order.push("consumer"),
            () => order.push("builtin"),
        );
        composed!({ defaultPrevented: false });
        expect(order).toEqual(["consumer", "builtin"]);
    });

    it("supports claimEvent / isEventClaimed", () => {
        const evt = {};
        expect(isEventClaimed(evt)).toBe(false);
        claimEvent(evt);
        expect(isEventClaimed(evt)).toBe(true);
    });
});

describe("Shadow DOM & duplicate-ID ref binding", () => {
    it("isolates two widgets with identical DOM IDs and Shadow DOM nodes via PartRegistry", () => {
        const host = document.createElement("div");
        const shadow = host.attachShadow({ mode: "open" });
        document.body.appendChild(host);

        const lightBtn = document.createElement("button");
        lightBtn.id = "dup-trigger";
        document.body.appendChild(lightBtn);

        const shadowBtn = document.createElement("button");
        shadowBtn.id = "dup-trigger";
        shadow.appendChild(shadowBtn);

        const partsA = createPartRegistry();
        const partsB = createPartRegistry();
        partsA.bind("trigger", lightBtn);
        partsB.bind("trigger", shadowBtn);

        const focusA = createWebFocusPort(partsA);
        const focusB = createWebFocusPort(partsB);

        focusB.focus("trigger");
        expect(shadow.activeElement).toBe(shadowBtn);
        expect(focusB.isFocusWithin("trigger")).toBe(true);
        expect(focusA.isFocusWithin("trigger")).toBe(false);

        focusA.focus("trigger");
        expect(document.activeElement).toBe(lightBtn);
        expect(focusA.isFocusWithin("trigger")).toBe(true);
    });
});

describe("Web formControl port", () => {
    it("respects <fieldset disabled> while exempting first <legend>", () => {
        const fieldset = document.createElement("fieldset");
        fieldset.disabled = true;

        const legend = document.createElement("legend");
        const legendInput = document.createElement("input");
        legend.appendChild(legendInput);

        const bodyInput = document.createElement("input");
        fieldset.appendChild(legend);
        fieldset.appendChild(bodyInput);
        document.body.appendChild(fieldset);

        expect(isFieldsetDisabled(legendInput)).toBe(false);
        expect(isFieldsetDisabled(bodyInput)).toBe(true);

        const parts = createPartRegistry();
        parts.bind("input", bodyInput);
        const port = createWebFormControlPort(parts);
        expect(port.isFieldsetDisabled?.("input")).toBe(true);
    });
});

describe("Web dismissLayer port", () => {
    it("dismisses only the top layer on Escape without mutating body.style.pointerEvents", () => {
        const parts1 = createPartRegistry();
        const parts2 = createPartRegistry();
        const port1 = createWebDismissLayerPort(parts1);
        const port2 = createWebDismissLayerPort(parts2);

        const onDismiss1 = vi.fn();
        const onDismiss2 = vi.fn();

        const unsub1 = port1.register({ onDismiss: onDismiss1 });
        const unsub2 = port2.register({ onDismiss: onDismiss2 });

        expect(document.body.style.pointerEvents).toBe("");

        document.dispatchEvent(
            new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
        );
        expect(onDismiss2).toHaveBeenCalledTimes(1);
        expect(onDismiss1).not.toHaveBeenCalled();

        unsub2();
        document.dispatchEvent(
            new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
        );
        expect(onDismiss1).toHaveBeenCalledTimes(1);
        unsub1();
    });
});

describe("Web scrollLock port", () => {
    it("reference-counts nested scroll locks", () => {
        const port = createWebScrollLockPort();
        const unlock1 = port.lock();
        const unlock2 = port.lock();
        expect(document.documentElement.style.overflow).toBe("hidden");
        unlock1();
        expect(document.documentElement.style.overflow).toBe("hidden");
        unlock2();
        expect(document.documentElement.style.overflow).toBe("");
    });
});
