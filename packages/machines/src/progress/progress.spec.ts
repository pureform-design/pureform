import { createService } from "@pureform/fsm-core";
import { describe, expect, it, vi } from "vitest";

import * as progress from ".";

describe("progress machine", () => {
    it("exposes anatomy parts and deterministic loading/complete/indeterminate states", () => {
        expect(progress.anatomy.keys()).toEqual(
            expect.arrayContaining([
                "root",
                "label",
                "track",
                "range",
                "valueText",
                "view",
                "circle",
                "circleTrack",
                "circleRange",
            ]),
        );

        const onValueChange = vi.fn();
        const service = createService(progress.machine, {
            props: {
                id: "p1",
                defaultValue: 25,
                min: 0,
                max: 100,
                onValueChange,
            },
        });
        service.start();

        let api = progress.createApi(service);
        expect(api.value).toBe(25);
        expect(api.percent).toBe(25);
        expect(api.percentAsString).toBe("25%");
        expect(api.isIndeterminate).toBe(false);
        expect(api.isComplete).toBe(false);
        expect(api.state).toBe("loading");
        expect(api.ids.label).toBe("progress:p1:label");
        expect(api.ids.valueText).toBe("progress:p1:value-text");

        api.setToMax();
        api = progress.createApi(service);
        expect(api.value).toBe(100);
        expect(api.percent).toBe(100);
        expect(api.isComplete).toBe(true);
        expect(api.state).toBe("complete");
        expect(onValueChange).toHaveBeenCalledWith({ value: 100 });

        api.setValue(null);
        api = progress.createApi(service);
        expect(api.value).toBeNull();
        expect(api.percent).toBeNull();
        expect(api.percentAsString).toBe("");
        expect(api.isIndeterminate).toBe(true);
        expect(api.state).toBe("indeterminate");
        expect(api.valueText).toBe("loading");

        api.setToMin();
        api = progress.createApi(service);
        expect(api.value).toBe(0);
        expect(api.state).toBe("loading");

        service.stop();
    });

    it("supports custom min/max, Intl.NumberFormat options, orientation, and translations.value", () => {
        const service = createService(progress.machine, {
            props: {
                id: "p2",
                defaultValue: 50,
                min: 0,
                max: 200,
                orientation: "vertical",
                locale: "en-US",
                formatOptions: { style: "decimal", maximumFractionDigits: 1 },
                translations: {
                    value: ({ value, max }) =>
                        value === null ? "Waiting" : `${value} of ${max}`,
                },
            },
        });
        service.start();
        const api = progress.createApi(service);
        expect(api.orientation).toBe("vertical");
        expect(api.percent).toBe(25);
        expect(api.percentAsString).toBe("50");
        expect(api.valueText).toBe("50 of 200");

        api.setValue(999);
        expect(progress.createApi(service).value).toBe(200);
        expect(progress.createApi(service).state).toBe("complete");
        service.stop();
    });

    it("applies formatOptions without style as percent, clamps omitted defaultValue, and clamps on min/max updates", () => {
        const props: progress.ProgressProps = {
            id: "p-bounds",
            min: 10,
            max: 50,
            locale: "en-US",
            formatOptions: { minimumFractionDigits: 1 },
        };
        const service = createService(progress.machine, {
            props,
        });
        service.start();

        // Omitted defaultValue starts clamped to [min, max]
        expect(progress.createApi(service).value).toBe(10);
        expect(progress.createApi(service).percent).toBe(0);
        expect(progress.createApi(service).percentAsString).toBe("0.0%");

        // Setting value and shrinking max via updateProps clamps uncontrolled value via watch
        progress.createApi(service).setValue(45);
        expect(progress.createApi(service).value).toBe(45);

        service.updateProps({ ...props, max: 30 });
        expect(progress.createApi(service).value).toBe(30);

        // Tightening min via updateProps also clamps uncontrolled value
        service.updateProps({ ...props, min: 35, max: 60 });
        expect(progress.createApi(service).value).toBe(35);

        service.stop();
    });
});
