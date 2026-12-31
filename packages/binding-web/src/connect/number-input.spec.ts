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
});
