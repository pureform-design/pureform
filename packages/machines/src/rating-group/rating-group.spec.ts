import { createService } from "@pureform/fsm-core";
import { createFakeHost } from "@pureform/fsm-host/testing";
import { describe, expect, it, vi } from "vitest";

import * as ratingGroup from ".";

function start(props: Partial<ratingGroup.Props> = {}) {
    const host = createFakeHost();
    const service = createService(ratingGroup.machine, {
        props: { id: "rg", ...props },
        host: { formControl: host.formControl },
    });
    service.start();
    const api = () => ratingGroup.createApi(service);
    return {
        service,
        host,
        api,
        stop: () => service.stop(),
    };
}

describe("rating-group machine (headless)", () => {
    it("exposes invalid prop and blocks interaction when disabled or fieldset-disabled", () => {
        const onValueChange = vi.fn();
        const { service, host, api, stop } = start({
            invalid: true,
            onValueChange,
        });

        expect(api().invalid).toBe(true);
        expect(api().disabled).toBe(false);

        host.formControl.setFieldsetDisabled(true, "hiddenInput");
        expect(api().disabled).toBe(true);
        expect(api().interactive).toBe(false);

        service.send({ type: "ITEM.CLICK", index: 3 });
        expect(api().value).toBe(0);
        expect(onValueChange).not.toHaveBeenCalled();

        host.formControl.setFieldsetDisabled(false, "hiddenInput");
        service.send({ type: "ITEM.CLICK", index: 3 });
        expect(api().value).toBe(3);
        expect(onValueChange).toHaveBeenCalledExactlyOnceWith({ value: 3 });
        stop();
    });

    it("restores defaultValue on form reset", () => {
        const { service, host, api, stop } = start({
            defaultValue: 2,
            count: 5,
        });

        expect(api().value).toBe(2);
        service.send({ type: "ITEM.CLICK", index: 5 });
        expect(api().value).toBe(5);

        host.formControl.triggerReset("hiddenInput");
        expect(api().value).toBe(2);
        stop();
    });
});
