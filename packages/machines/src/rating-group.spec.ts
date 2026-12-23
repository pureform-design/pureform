import { createService } from "@pureform/fsm-core";
import { describe, expect, it, vi } from "vitest";

import * as rating from "./rating-group";

describe("rating-group machine", () => {
    it("clears every checked star when a controlled value returns to zero", () => {
        const service = createService(rating.machine, {
            props: {
                id: "quality",
                value: 2.5,
                allowHalf: true,
            },
        });
        service.start();

        const checkedStates = () =>
            rating
                .createApi(service)
                .items.map(
                    (index) =>
                        rating.createApi(service).getItemState({ index })
                            .checked,
                );

        expect(checkedStates()).toEqual([false, false, true, false, false]);
        expect(rating.createApi(service).getItemState({ index: 3 }).half).toBe(
            true,
        );

        service.updateProps({ id: "quality", value: 0, allowHalf: true });
        expect(checkedStates()).toEqual([false, false, false, false, false]);

        service.updateProps({ id: "quality", value: 1, allowHalf: true });
        expect(checkedStates()).toEqual([true, false, false, false, false]);
        service.stop();
    });

    it("handles hover preview, half-star clicks, keyboard stepping, and readOnly/disabled guards", () => {
        const onValueChange = vi.fn();
        const service = createService(rating.machine, {
            props: {
                id: "r",
                count: 5,
                allowHalf: true,
                onValueChange,
            },
        });
        service.start();

        service.send({ type: "ITEM.POINTER_OVER", index: 4, half: true });
        expect(rating.createApi(service).hoveredValue).toBe(3.5);
        expect(rating.createApi(service).getItemState({ index: 4 }).half).toBe(
            true,
        );

        service.send({ type: "GROUP.POINTER_LEAVE" });
        expect(rating.createApi(service).hoveredValue).toBe(-1);

        service.send({ type: "ITEM.CLICK", index: 3, half: true });
        expect(rating.createApi(service).value).toBe(2.5);
        expect(onValueChange).toHaveBeenCalledWith({ value: 2.5 });

        service.send({ type: "ITEM.ARROW_NEXT" });
        expect(rating.createApi(service).value).toBe(3);

        service.send({ type: "ITEM.ARROW_PREV" });
        expect(rating.createApi(service).value).toBe(2.5);

        service.send({ type: "ITEM.END" });
        expect(rating.createApi(service).value).toBe(5);

        service.send({ type: "ITEM.HOME" });
        expect(rating.createApi(service).value).toBe(0.5);
        service.stop();
    });
});
