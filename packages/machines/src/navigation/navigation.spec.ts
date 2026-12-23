import { createService } from "@pureform/fsm-core";
import { describe, expect, it, vi } from "vitest";

import * as navigation from ".";

function start(props: navigation.Props = {}) {
    const service = createService(navigation.machine, {
        props: { id: "nav", ...props },
        host: {},
    });
    service.start();
    const api = () => navigation.createApi(service);
    return {
        service,
        api,
        update(next: navigation.Props) {
            service.updateProps({ id: "nav", ...next });
        },
        stop() {
            service.stop();
        },
    };
}

describe("navigation machine (platform-agnostic FSM)", () => {
    it("starts with defaultValue or null", () => {
        const a = start();
        expect(a.api().value).toBeNull();
        a.stop();

        const b = start({ defaultValue: "search" });
        expect(b.api().value).toBe("search");
        expect(b.api().getItemState({ value: "search" })).toEqual({
            current: true,
            disabled: false,
        });
        expect(b.api().getItemState({ value: "home" })).toEqual({
            current: false,
            disabled: false,
        });
        b.stop();
    });

    it("moves to the clicked destination and reports it once", () => {
        const onValueChange = vi.fn();
        const { api, stop } = start({ defaultValue: "home", onValueChange });
        api().clickItem("settings");
        expect(api().value).toBe("settings");
        expect(onValueChange).toHaveBeenCalledExactlyOnceWith({
            value: "settings",
        });
        stop();
    });

    it("asks when controlled, and moves only with the prop", () => {
        const onValueChange = vi.fn();
        const { api, update, stop } = start({ value: "home", onValueChange });
        api().clickItem("search");
        expect(onValueChange).toHaveBeenCalledExactlyOnceWith({
            value: "search",
        });
        expect(api().value).toBe("home");
        update({ value: "search", onValueChange });
        expect(api().value).toBe("search");
        expect(onValueChange).toHaveBeenCalledTimes(1);
        stop();
    });

    it("ignores clicks when disabled", () => {
        const onValueChange = vi.fn();
        const { api, stop } = start({
            defaultValue: "home",
            disabled: true,
            onValueChange,
        });
        expect(api().disabled).toBe(true);
        expect(api().getItemState({ value: "settings" }).disabled).toBe(true);
        api().clickItem("settings");
        expect(api().value).toBe("home");
        expect(onValueChange).not.toHaveBeenCalled();
        stop();
    });

    it("supports per-item disabled state and programmatic setValue", () => {
        const { api, stop } = start({ defaultValue: "home" });
        expect(api().getItemState({ value: "search", disabled: true })).toEqual(
            {
                current: false,
                disabled: true,
            },
        );
        api().setValue("settings");
        expect(api().value).toBe("settings");
        api().setValue(null);
        expect(api().value).toBeNull();
        stop();
    });
});
