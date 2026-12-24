import { createTestMachine } from "@pureform/fsm-core/testing";
import { describe, expect, it, vi } from "vitest";

import { connect, machine, parse } from ".";

describe("color-picker machine", () => {
    it("parses and formats hex, rgba, hsla, and hsba colors", () => {
        const purple = parse("#6750a4");
        expect(purple.toString("hex")).toBe("#6750a4");
        expect(purple.getChannelValue("alpha")).toBe(1);

        const semi = parse("#6750a480");
        expect(semi.getChannelValue("alpha")).toBeCloseTo(0.5, 2);
        expect(semi.toString("hexa")).toBe("#6750a480");

        const rgb = parse("rgb(255, 0, 0)");
        expect(rgb.toString("hex")).toBe("#ff0000");
        expect(rgb.getChannelValue("hue")).toBe(0);
        expect(rgb.getChannelValue("saturation")).toBe(100);
        expect(rgb.getChannelValue("brightness")).toBe(100);
    });

    it("updates channels, drags area, and fires onValueChangeEnd on settle", () => {
        const onValueChange = vi.fn();
        const onValueChangeEnd = vi.fn();
        const t = createTestMachine(machine, {
            id: "cp",
            defaultValue: parse("#ff0000"),
            onValueChange,
            onValueChangeEnd,
        });

        t.service.send({
            type: "AREA.SET",
            xChannel: "saturation",
            yChannel: "brightness",
            x: 0.5,
            y: 0.5,
            dragging: true,
        });
        expect(connect(t.service).dragging).toBe(true);
        expect(onValueChange).toHaveBeenCalledTimes(1);
        expect(onValueChangeEnd).not.toHaveBeenCalled();

        t.service.send({ type: "AREA.DRAG_END" });
        expect(connect(t.service).dragging).toBe(false);
        expect(onValueChangeEnd).toHaveBeenCalledTimes(1);

        connect(t.service).setChannelValue("hue", 120);
        expect(connect(t.service).getChannelValue("hue")).toBe(120);
        expect(onValueChangeEnd).toHaveBeenCalledTimes(2);

        t.service.stop();
    });

    it("parses CSS named colors and transparent case-insensitively", () => {
        expect(parse("red").toString("hex")).toBe("#ff0000");
        expect(parse("REBECCAPURPLE").toString("hex")).toBe("#663399");
        expect(parse("slategray").toString("hex")).toBe("#708090");
        expect(parse("slategrey").toString("hex")).toBe("#708090");
        expect(parse("transparent").toString("hexa")).toBe("#00000000");
        expect(parse("transparent").getChannelValue("alpha")).toBe(0);
        expect(() => parse("notacolor")).toThrow();
        expect(() => parse("constructor")).toThrow();
    });

    it("preserves alpha precision for 8-bit hex colors", () => {
        const faint = parse("#00000001");
        expect(faint.toString("hexa")).toBe("#00000001");
        expect(parse(faint.toString("css")).toString("hexa")).toBe("#00000001");

        const nearOpaque = parse("#000000fe");
        expect(nearOpaque.toString("hexa")).toBe("#000000fe");
    });

    it("converts stored hsla color to hsba before applying HSB channel edits", () => {
        const t = createTestMachine(machine, {
            id: "cp-hsla",
            defaultValue: parse("hsl(0, 100%, 50%)"),
        });

        connect(t.service).setChannelValue("saturation", 50);
        expect(connect(t.service).value.format).toBe("hsba");
        expect(connect(t.service).getChannelValue("saturation")).toBe(50);
        expect(connect(t.service).getChannelValue("brightness")).toBe(100);
        expect(connect(t.service).value.toString("hex")).toBe("#ff8080");

        t.service.stop();
    });

    it("preserves channel changes when rendered hex matches while keeping swatch matching", () => {
        const t = createTestMachine(machine, {
            id: "cp-black-hue",
            defaultValue: parse("hsb(0, 100%, 0%)"),
        });

        connect(t.service).setValue(parse("hsb(120, 100%, 0%)"));
        expect(connect(t.service).getChannelValue("hue")).toBe(120);
        expect(
            connect(t.service).getSwatchTriggerState({ value: "#000000" })
                .checked,
        ).toBe(true);

        connect(t.service).setChannelValue("brightness", 100);
        expect(connect(t.service).value.toString("hex")).toBe("#00ff00");

        t.service.stop();
    });

    it("reports calculated interaction result in onValueChangeEnd when controlled", () => {
        const onValueChange = vi.fn();
        const onValueChangeEnd = vi.fn();
        const controlled = parse("#ff0000");
        const t = createTestMachine(machine, {
            id: "cp-controlled",
            value: controlled,
            onValueChange,
            onValueChangeEnd,
        });

        connect(t.service).setChannelValue("hue", 120);
        expect(onValueChangeEnd).toHaveBeenLastCalledWith(
            expect.objectContaining({
                valueAsString: "rgb(0, 255, 0)",
            }),
        );
        expect(connect(t.service).value.toString("hex")).toBe("#ff0000");

        t.service.send({
            type: "AREA.SET",
            xChannel: "saturation",
            yChannel: "brightness",
            x: 0,
            y: 1,
        });
        expect(onValueChangeEnd).toHaveBeenLastCalledWith(
            expect.objectContaining({
                valueAsString: "rgb(255, 255, 255)",
            }),
        );

        t.service.send({
            type: "AREA.SET",
            xChannel: "saturation",
            yChannel: "brightness",
            x: 1,
            y: 0,
            dragging: true,
        });
        t.service.send({ type: "AREA.DRAG_END" });
        expect(onValueChangeEnd).toHaveBeenLastCalledWith(
            expect.objectContaining({
                valueAsString: "rgb(0, 0, 0)",
            }),
        );
        expect(connect(t.service).value.toString("hex")).toBe("#ff0000");

        t.service.stop();
    });

    it("invokes registered onDispose callback when service stops", () => {
        const onDispose = vi.fn();
        const t = createTestMachine(machine, { id: "cp-dispose" });
        t.service.refs.set("onDispose", onDispose);
        t.service.stop();
        expect(onDispose).toHaveBeenCalledTimes(1);
    });
});
