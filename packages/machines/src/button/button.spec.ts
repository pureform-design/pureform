// Pure headless unit tests for the button state machine (zero DOM, zero Zag).

import { createInteractionSource } from "@pureform/binding-core/interaction";
import { createService } from "@pureform/fsm-core";
import { createTestMachine, type FakeHost } from "@pureform/fsm-host/testing";
import { describe, expect, it, vi } from "vitest";

import * as button from ".";

function setup(
    initialProps: Partial<button.Props> = {},
    customHost?: Partial<FakeHost>,
) {
    let currentProps = { ...initialProps };
    const { service, host, parts } = createTestMachine(
        button.machine,
        currentProps,
        customHost,
    );
    return {
        service,
        host,
        parts,
        get state() {
            return service.state.get();
        },
        send: service.send,
        setProps(next: Partial<button.Props>) {
            currentProps = { ...currentProps, ...next };
            service.updateProps(currentProps);
        },
        stop: () => service.stop(),
    };
}

describe("button machine (headless)", () => {
    it("initializes with defaults and reports non-toggle state", () => {
        const harness = setup({ id: "save" });
        const api = button.createApi(harness.service);
        expect(harness.state).toBe("idle");
        expect(api.pressed).toBe(false);
        expect(api.focused).toBe(false);
        expect(api.focusVisible).toBe(false);
        expect(api.hovered).toBe(false);
        expect(api.disabled).toBe(false);
        expect(api.toggle).toBe(false);
        expect(api.selected).toBe(false);
        harness.stop();
    });

    describe("pressing", () => {
        it("transitions idle -> pressed -> idle on pointer press and global release", () => {
            let globalRelease: (() => void) | undefined;
            const harness = setup(
                { id: "save" },
                {
                    pointerCapture: {
                        captured: [],
                        capture: () => () => {},
                        trackGlobalRelease(onRelease: () => void) {
                            globalRelease = onRelease;
                            return () => {
                                globalRelease = undefined;
                            };
                        },
                    },
                },
            );

            harness.send({
                type: "PRESS.START",
                source: "pointer",
                origin: { x: 10, y: 20 },
                pointer: "mouse",
            });
            expect(harness.state).toBe("pressed");
            expect(button.createApi(harness.service).pressed).toBe(true);
            expect(globalRelease).toBeTypeOf("function");

            globalRelease?.();
            expect(harness.state).toBe("idle");
            expect(button.createApi(harness.service).pressed).toBe(false);
            harness.stop();
        });

        it("cancels a pointer press on global pointercancel", () => {
            let globalCancel: (() => void) | undefined;
            const harness = setup(
                { id: "save" },
                {
                    pointerCapture: {
                        captured: [],
                        capture: () => () => {},
                        trackGlobalRelease(
                            _onRelease: () => void,
                            onCancel: () => void,
                        ) {
                            globalCancel = onCancel;
                            return () => {
                                globalCancel = undefined;
                            };
                        },
                    },
                },
            );

            harness.send({
                type: "PRESS.START",
                source: "pointer",
                origin: { x: 0, y: 0 },
                pointer: "touch",
            });
            expect(button.createApi(harness.service).pressed).toBe(true);

            globalCancel?.();
            expect(harness.state).toBe("idle");
            expect(button.createApi(harness.service).pressed).toBe(false);
            harness.stop();
        });

        it("cancels a keyboard press on blur, but keeps a pointer press on blur", () => {
            const harness = setup({ id: "save" });

            // Keyboard press + blur -> cancels
            harness.send({
                type: "PRESS.START",
                source: "keyboard",
                origin: "center",
                pointer: "keyboard",
            });
            expect(button.createApi(harness.service).pressed).toBe(true);
            harness.send({ type: "BLUR" });
            expect(harness.state).toBe("idle");
            expect(button.createApi(harness.service).pressed).toBe(false);

            // Pointer press + blur -> stays pressed
            harness.send({
                type: "PRESS.START",
                source: "pointer",
                origin: { x: 5, y: 5 },
                pointer: "mouse",
            });
            harness.send({ type: "BLUR" });
            expect(harness.state).toBe("pressed");
            expect(button.createApi(harness.service).pressed).toBe(true);

            harness.send({ type: "PRESS.END" });
            expect(harness.state).toBe("idle");
            harness.stop();
        });
    });

    describe("focus, hover, and shared InteractionSource", () => {
        it("tracks focus, focusVisible, and hover through the interaction source", () => {
            const source = createInteractionSource();
            const harness = setup({
                id: "save",
                interactionSource: source,
            });

            harness.send({ type: "FOCUS", visible: true });
            expect(button.createApi(harness.service).focused).toBe(true);
            expect(button.createApi(harness.service).focusVisible).toBe(true);
            expect(source.state.focusVisible).toBe(true);

            harness.send({ type: "BLUR" });
            expect(button.createApi(harness.service).focused).toBe(false);
            expect(button.createApi(harness.service).focusVisible).toBe(false);

            harness.send({ type: "HOVER.ENTER" });
            expect(button.createApi(harness.service).hovered).toBe(true);
            expect(source.state.hovered).toBe(true);

            harness.send({ type: "HOVER.EXIT" });
            expect(button.createApi(harness.service).hovered).toBe(false);
            expect(source.state.hovered).toBe(false);
            harness.stop();
        });

        it("ends active interactions on stop so a shared source does not stay pressed", () => {
            const source = createInteractionSource();
            const harness = setup({
                id: "save",
                interactionSource: source,
            });
            harness.send({
                type: "PRESS.START",
                source: "pointer",
                origin: "center",
                pointer: "mouse",
            });
            expect(source.state.pressed).toBe(true);
            harness.stop();
            expect(source.state.pressed).toBe(false);
        });

        it("clears clickPending on cancel and expires it on timerless hosts after release without click", async () => {
            const source = createInteractionSource();
            const service = createService(button.machine, {
                props: { id: "timerless", interactionSource: source },
                host: {},
            });
            service.start();

            const events: string[] = [];
            source.subscribe((e) => events.push(e.type));

            // Cancel clears clickPending synchronously so an immediate virtual CLICK emits.
            service.send({
                type: "PRESS.START",
                source: "pointer",
                origin: "center",
                pointer: "mouse",
            });
            service.send({ type: "PRESS.CANCEL" });
            events.length = 0;
            service.send({ type: "CLICK", detail: 0 });
            expect(events).toEqual(["press", "release"]);

            // Release without a following click expires clickPending after a macrotask turn.
            events.length = 0;
            service.send({
                type: "PRESS.START",
                source: "pointer",
                origin: "center",
                pointer: "mouse",
            });
            service.send({ type: "PRESS.END" });
            await new Promise((resolve) => setTimeout(resolve, 10));
            events.length = 0;
            service.send({ type: "CLICK", detail: 0 });
            expect(events).toEqual(["press", "release"]);

            service.stop();
        });
    });

    describe("disabled and fieldsetDisabled", () => {
        it("ignores presses and toggles when disabled", () => {
            const onSelectedChange = vi.fn();
            const harness = setup({
                id: "save",
                disabled: true,
                defaultSelected: false,
                onSelectedChange,
            });

            harness.send({
                type: "PRESS.START",
                source: "pointer",
                origin: "center",
                pointer: "mouse",
            });
            harness.send({ type: "CLICK", detail: 0 });
            button.createApi(harness.service).toggleSelected();

            const api = button.createApi(harness.service);
            expect(api.disabled).toBe(true);
            expect(api.pressed).toBe(false);
            expect(api.selected).toBe(false);
            expect(onSelectedChange).not.toHaveBeenCalled();
            harness.stop();
        });

        it("cancels press and clears focus when disabled becomes true", () => {
            const source = createInteractionSource();
            const harness = setup({
                id: "save",
                interactionSource: source,
            });
            harness.send({ type: "FOCUS", visible: true });
            harness.send({
                type: "PRESS.START",
                source: "pointer",
                origin: "center",
                pointer: "mouse",
            });
            expect(button.createApi(harness.service).pressed).toBe(true);

            harness.setProps({ disabled: true });
            const api = button.createApi(harness.service);
            expect(api.disabled).toBe(true);
            expect(api.pressed).toBe(false);
            expect(api.focused).toBe(false);
            expect(source.state.pressed).toBe(false);
            harness.stop();
        });

        it("tracks fieldsetDisabled through the formControl host", () => {
            const harness = setup({ id: "save" });

            harness.host.formControl.setFieldsetDisabled(true);
            expect(button.createApi(harness.service).disabled).toBe(true);
            harness.send({
                type: "PRESS.START",
                source: "pointer",
                origin: "center",
                pointer: "mouse",
            });
            expect(button.createApi(harness.service).pressed).toBe(false);

            harness.host.formControl.setFieldsetDisabled(false);
            expect(button.createApi(harness.service).disabled).toBe(false);
            harness.stop();
        });
    });

    describe("toggle", () => {
        it("detects toggle mode from props", () => {
            const h1 = setup({
                defaultSelected: false,
            });
            expect(button.createApi(h1.service).toggle).toBe(true);
            h1.stop();

            const h2 = setup({ selected: true });
            expect(button.createApi(h2.service).toggle).toBe(true);
            h2.stop();

            const h3 = setup({
                toggle: false,
                defaultSelected: true,
            });
            expect(button.createApi(h3.service).toggle).toBe(false);
            h3.stop();
        });

        it("toggles uncontrolled selected state on click and notifies onSelectedChange", () => {
            const onSelectedChange = vi.fn();
            const harness = setup({
                defaultSelected: false,
                onSelectedChange,
            });

            harness.send({ type: "CLICK", detail: 1 });
            expect(button.createApi(harness.service).selected).toBe(true);
            expect(onSelectedChange).toHaveBeenCalledExactlyOnceWith({
                selected: true,
            });

            harness.send({ type: "CLICK", detail: 1 });
            expect(button.createApi(harness.service).selected).toBe(false);
            expect(onSelectedChange).toHaveBeenLastCalledWith({
                selected: false,
            });
            harness.stop();
        });

        it("requests changes without mutating when controlled", () => {
            const onSelectedChange = vi.fn();
            const harness = setup({
                selected: false,
                onSelectedChange,
            });

            harness.send({ type: "CLICK", detail: 1 });
            expect(onSelectedChange).toHaveBeenCalledExactlyOnceWith({
                selected: true,
            });
            expect(button.createApi(harness.service).selected).toBe(false);

            harness.setProps({ selected: true });
            expect(button.createApi(harness.service).selected).toBe(true);
            expect(onSelectedChange).toHaveBeenCalledTimes(1);
            harness.stop();
        });

        it("never selects a plain non-toggle button", () => {
            const onSelectedChange = vi.fn();
            const harness = setup({
                onSelectedChange,
            });
            const api = button.createApi(harness.service);
            api.click(1);
            api.setSelected(true);
            api.toggleSelected();
            expect(button.createApi(harness.service).selected).toBe(false);
            expect(onSelectedChange).not.toHaveBeenCalled();
            harness.stop();
        });
    });
});
