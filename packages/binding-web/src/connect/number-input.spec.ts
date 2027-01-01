import { createService } from "@pureform/fsm-core";
import * as numberInput from "@pureform/machines/number-input";
import { describe, expect, it, vi } from "vitest";

import { connectNumberInputWeb } from "./number-input";

describe("connectNumberInputWeb scrubber", () => {
    it("scrubs value on pointer drag with clientX fallback when pointer lock is unavailable", () => {
        const svc = createService(numberInput.machine, {
            props: { id: "ni-web-scrub", defaultValue: "10", step: 1 },
        });
        svc.start();

        const api = connectNumberInputWeb(svc, (p) => p);
        const scrubberProps = api.getScrubberProps();
        expect(scrubberProps["data-part"]).toBe("scrubber");
        expect(scrubberProps.id).toBe("number-input:ni-web-scrub:scrubber");

        const el = document.createElement("div");
        document.body.appendChild(el);

        (scrubberProps.onPointerDown as (e: PointerEvent) => void)({
            button: 0,
            clientX: 100,
            currentTarget: el,
            preventDefault: vi.fn(),
        } as unknown as PointerEvent);

        expect(connectNumberInputWeb(svc, (p) => p).scrubbing).toBe(true);

        document.dispatchEvent(
            new MouseEvent("pointermove", { clientX: 105 }) as PointerEvent,
        );
        expect(connectNumberInputWeb(svc, (p) => p).value).toBe("15");

        document.dispatchEvent(new MouseEvent("pointerup") as PointerEvent);
        expect(connectNumberInputWeb(svc, (p) => p).scrubbing).toBe(false);

        el.remove();
        svc.stop();
    });

    it("restricts scrub events to initiating pointerId, ends on detach and window blur, and exits late pointer lock", () => {
        const svc = createService(numberInput.machine, {
            props: { id: "ni-web-scrub-guards", defaultValue: "10", step: 1 },
        });
        svc.start();

        const api = connectNumberInputWeb(svc, (p) => p);
        const inputEl = document.createElement("input");
        const scrubberEl = document.createElement("div");
        const requestPointerLock = vi.fn();
        scrubberEl.requestPointerLock = requestPointerLock;
        document.body.appendChild(inputEl);
        document.body.appendChild(scrubberEl);

        const inputRef = api.getInputProps().ref as (
            el: HTMLInputElement | null,
        ) => void;
        inputRef(inputEl);

        const onPointerDown = api.getScrubberProps().onPointerDown as (
            e: PointerEvent,
        ) => void;

        onPointerDown({
            button: 0,
            pointerId: 1,
            clientX: 100,
            currentTarget: scrubberEl,
            preventDefault: vi.fn(),
        } as unknown as PointerEvent);
        expect(connectNumberInputWeb(svc, (p) => p).scrubbing).toBe(true);

        // Events from a different pointerId are ignored
        const foreignMove = new MouseEvent("pointermove", { clientX: 120 });
        Object.defineProperty(foreignMove, "pointerId", { value: 2 });
        document.dispatchEvent(foreignMove);
        expect(connectNumberInputWeb(svc, (p) => p).value).toBe("10");

        const foreignUp = new MouseEvent("pointerup");
        Object.defineProperty(foreignUp, "pointerId", { value: 2 });
        document.dispatchEvent(foreignUp);
        expect(connectNumberInputWeb(svc, (p) => p).scrubbing).toBe(true);

        // Detaching input ref ends the machine scrub
        inputRef(null);
        expect(connectNumberInputWeb(svc, (p) => p).scrubbing).toBe(false);

        // Late pointerlockchange after scrub ended calls exitPointerLock
        const exitPointerLock = vi.fn();
        const origExit = document.exitPointerLock;
        const origLockDesc = Object.getOwnPropertyDescriptor(
            document,
            "pointerLockElement",
        );
        document.exitPointerLock = exitPointerLock;
        Object.defineProperty(document, "pointerLockElement", {
            value: scrubberEl,
            configurable: true,
        });
        document.dispatchEvent(new Event("pointerlockchange"));
        expect(exitPointerLock).toHaveBeenCalledTimes(1);

        // Restore pointerLockElement and test window blur ending scrub
        if (origLockDesc) {
            Object.defineProperty(document, "pointerLockElement", origLockDesc);
        } else {
            delete (document as { pointerLockElement?: unknown })
                .pointerLockElement;
        }
        document.exitPointerLock = origExit;

        inputRef(inputEl);
        onPointerDown({
            button: 0,
            pointerId: 3,
            clientX: 100,
            currentTarget: scrubberEl,
            preventDefault: vi.fn(),
        } as unknown as PointerEvent);
        expect(connectNumberInputWeb(svc, (p) => p).scrubbing).toBe(true);
        window.dispatchEvent(new Event("blur"));
        expect(connectNumberInputWeb(svc, (p) => p).scrubbing).toBe(false);

        inputEl.remove();
        scrubberEl.remove();
        svc.stop();
    });
});
