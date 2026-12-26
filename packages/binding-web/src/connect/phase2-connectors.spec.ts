import { createInteractionSources } from "@pureform/binding-core/interaction";
import { createService } from "@pureform/fsm-core";
import * as navigation from "@pureform/machines/navigation";
import * as ripple from "@pureform/machines/ripple";
import * as textField from "@pureform/machines/text-field";
import * as timePicker from "@pureform/machines/time-picker";
import { describe, expect, it, vi } from "vitest";

import { attachNavigationWeb, connectNavigationWeb } from "./navigation";
import { attachRippleWeb, syncRippleWeb } from "./ripple";
import { attachTextFieldWeb } from "./text-field";
import { attachTimePickerWeb, connectTimePickerWeb } from "./time-picker";

describe("connectNavigationWeb", () => {
    it("emits item interactions via itemInteractionSource and cleans up on detach", () => {
        const itemInteractionSource = createInteractionSources();

        const service = createService(navigation.machine, {
            props: { id: "nav-test", itemInteractionSource },
        });
        service.start();
        const detach = attachNavigationWeb(service);
        const api = connectNavigationWeb(service);

        const itemProps = api.getItemProps({ value: "home" }) as {
            onPointerMove?: (event: unknown) => void;
            onPointerDown?: (event: unknown) => void;
        };

        const homeSource = itemInteractionSource("home");
        itemProps.onPointerMove?.({ pointerType: "mouse" });
        expect(homeSource.state.hovered).toBe(true);

        const button = document.createElement("button");
        document.body.append(button);
        try {
            itemProps.onPointerDown?.({
                pointerType: "mouse",
                button: 0,
                currentTarget: button,
                clientX: 50,
                clientY: 20,
            });
            expect(homeSource.state.pressed).toBe(true);

            detach();
            expect(homeSource.state.hovered).toBe(false);
            expect(homeSource.state.pressed).toBe(false);

            // Remount without re-rendering (React StrictMode) still cleans up on real unmount.
            const detachAgain = attachNavigationWeb(service);
            itemProps.onPointerMove?.({ pointerType: "mouse" });
            expect(homeSource.state.hovered).toBe(true);
            detachAgain();
            expect(homeSource.state.hovered).toBe(false);
        } finally {
            button.remove();
            service.stop();
        }
    });
});

describe("connectTimePickerWeb", () => {
    it("removes document pointer drag listeners when detached mid-drag", () => {
        const service = createService(timePicker.machine, {
            props: { id: "tp-test", defaultValue: "10:00" },
        });
        service.start();
        const detach = attachTimePickerWeb(service);
        const api = connectTimePickerWeb(service);

        const listeners = new Map<string, Set<EventListener>>();
        const fakeDoc = {
            addEventListener: vi.fn<(type: string, fn: EventListener) => void>(
                (type, fn) => {
                    let set = listeners.get(type);
                    if (!set) {
                        set = new Set();
                        listeners.set(type, set);
                    }
                    set.add(fn);
                },
            ),
            removeEventListener: vi.fn<
                (type: string, fn: EventListener) => void
            >((type, fn) => {
                listeners.get(type)?.delete(fn);
            }),
        };

        const dialProps = api.getDialProps() as {
            onPointerDown?: (event: unknown) => void;
        };

        dialProps.onPointerDown?.({
            button: 0,
            clientX: 100,
            clientY: 50,
            preventDefault: vi.fn<() => void>(),
            currentTarget: {
                ownerDocument: fakeDoc,
                focus: vi.fn<() => void>(),
                getBoundingClientRect: () => ({
                    left: 0,
                    top: 0,
                    width: 200,
                    height: 200,
                }),
            },
        });

        expect(listeners.get("pointermove")?.size).toBe(1);
        expect(listeners.get("pointerup")?.size).toBe(1);
        expect(listeners.get("pointercancel")?.size).toBe(1);

        detach();

        expect(listeners.get("pointermove")?.size).toBe(0);
        expect(listeners.get("pointerup")?.size).toBe(0);
        expect(listeners.get("pointercancel")?.size).toBe(0);
        service.stop();
    });

    it("ignores a second pointerdown while a dial drag is already active", () => {
        const service = createService(timePicker.machine, {
            props: {
                id: "tp-second-pointer",
                defaultValue: "09:30",
            },
        });
        service.start();
        const detach = attachTimePickerWeb(service);
        const api = connectTimePickerWeb(service);

        const listeners = new Map<string, Set<EventListener>>();
        const fakeDoc = {
            addEventListener: vi.fn<(type: string, fn: EventListener) => void>(
                (type, fn) => {
                    let set = listeners.get(type);
                    if (!set) {
                        set = new Set();
                        listeners.set(type, set);
                    }
                    set.add(fn);
                },
            ),
            removeEventListener: vi.fn<
                (type: string, fn: EventListener) => void
            >((type, fn) => {
                listeners.get(type)?.delete(fn);
            }),
        };

        const target = {
            ownerDocument: fakeDoc,
            focus: vi.fn<() => void>(),
            getBoundingClientRect: () => ({
                left: 0,
                top: 0,
                width: 200,
                height: 200,
            }),
        };
        const dialProps = api.getDialProps() as {
            onPointerDown?: (event: unknown) => void;
        };

        dialProps.onPointerDown?.({
            button: 0,
            pointerId: 1,
            clientX: 100,
            clientY: 50,
            preventDefault: vi.fn<() => void>(),
            currentTarget: target,
        });
        expect(fakeDoc.addEventListener).toHaveBeenCalledTimes(3);

        // Second pointer landing mid-drag must not replace pointer 1's listeners.
        dialProps.onPointerDown?.({
            button: 0,
            pointerId: 2,
            clientX: 150,
            clientY: 100,
            preventDefault: vi.fn<() => void>(),
            currentTarget: target,
        });
        expect(fakeDoc.addEventListener).toHaveBeenCalledTimes(3);
        expect(fakeDoc.removeEventListener).not.toHaveBeenCalled();

        detach();
        service.stop();
    });

    it.each(["disabled", "readOnly"] as const)(
        "removes document drag listeners immediately when %s becomes true mid-drag without reconnecting",
        (prop) => {
            const service = createService(timePicker.machine, {
                props: { id: `tp-${prop}-mid-drag`, defaultValue: "10:00" },
            });
            service.start();
            const detach = attachTimePickerWeb(service);
            const api = connectTimePickerWeb(service);

            const listeners = new Map<string, Set<EventListener>>();
            const fakeDoc = {
                addEventListener: vi.fn<
                    (type: string, fn: EventListener) => void
                >((type, fn) => {
                    let set = listeners.get(type);
                    if (!set) {
                        set = new Set();
                        listeners.set(type, set);
                    }
                    set.add(fn);
                }),
                removeEventListener: vi.fn<
                    (type: string, fn: EventListener) => void
                >((type, fn) => {
                    listeners.get(type)?.delete(fn);
                }),
            };

            const dialProps = api.getDialProps() as {
                onPointerDown?: (event: unknown) => void;
            };

            dialProps.onPointerDown?.({
                button: 0,
                pointerId: 1,
                clientX: 100,
                clientY: 50,
                preventDefault: vi.fn<() => void>(),
                currentTarget: {
                    ownerDocument: fakeDoc,
                    focus: vi.fn<() => void>(),
                    getBoundingClientRect: () => ({
                        left: 0,
                        top: 0,
                        width: 200,
                        height: 200,
                    }),
                },
            });
            expect(listeners.get("pointermove")?.size).toBe(1);
            expect(service.state.matches("dragging")).toBe(true);

            service.updateProps({
                id: `tp-${prop}-mid-drag`,
                defaultValue: "10:00",
                [prop]: true,
            });
            expect(service.state.matches("idle")).toBe(true);

            // Listeners must already be removed before any reconnect or pointer event.
            expect(listeners.get("pointermove")?.size).toBe(0);
            expect(listeners.get("pointerup")?.size).toBe(0);
            expect(listeners.get("pointercancel")?.size).toBe(0);

            detach();
            service.stop();
        },
    );

    it("does not install drag listeners if onValueChange disposes the picker on pointerdown", () => {
        let detach: (() => void) | undefined;
        const service = createService(timePicker.machine, {
            props: {
                id: "tp-dispose-on-change",
                defaultValue: "10:00",
                onValueChange() {
                    detach?.();
                    service.stop();
                },
            },
        });
        service.start();
        detach = attachTimePickerWeb(service);
        const api = connectTimePickerWeb(service);

        const fakeDoc = {
            addEventListener:
                vi.fn<(type: string, fn: EventListener) => void>(),
            removeEventListener:
                vi.fn<(type: string, fn: EventListener) => void>(),
        };
        const dialProps = api.getDialProps() as {
            onPointerDown?: (event: unknown) => void;
        };

        dialProps.onPointerDown?.({
            button: 0,
            pointerId: 1,
            clientX: 100,
            clientY: 50,
            preventDefault: vi.fn<() => void>(),
            currentTarget: {
                ownerDocument: fakeDoc,
                focus: vi.fn<() => void>(),
                getBoundingClientRect: () => ({
                    left: 0,
                    top: 0,
                    width: 200,
                    height: 200,
                }),
            },
        });

        expect(fakeDoc.addEventListener).not.toHaveBeenCalled();
    });

    it("removes document drag listeners when service.stop() is called mid-drag without detach", () => {
        const service = createService(timePicker.machine, {
            props: { id: "tp-stop-mid-drag", defaultValue: "10:00" },
        });
        service.start();
        const api = connectTimePickerWeb(service);

        const listeners = new Map<string, Set<EventListener>>();
        const fakeDoc = {
            addEventListener: vi.fn<(type: string, fn: EventListener) => void>(
                (type, fn) => {
                    let set = listeners.get(type);
                    if (!set) {
                        set = new Set();
                        listeners.set(type, set);
                    }
                    set.add(fn);
                },
            ),
            removeEventListener: vi.fn<
                (type: string, fn: EventListener) => void
            >((type, fn) => {
                listeners.get(type)?.delete(fn);
            }),
        };

        const dialProps = api.getDialProps() as {
            onPointerDown?: (event: unknown) => void;
        };
        dialProps.onPointerDown?.({
            button: 0,
            pointerId: 1,
            clientX: 100,
            clientY: 50,
            preventDefault: vi.fn<() => void>(),
            currentTarget: {
                ownerDocument: fakeDoc,
                focus: vi.fn<() => void>(),
                getBoundingClientRect: () => ({
                    left: 0,
                    top: 0,
                    width: 200,
                    height: 200,
                }),
            },
        });
        expect(listeners.get("pointermove")?.size).toBe(1);

        service.stop();

        expect(listeners.get("pointermove")?.size).toBe(0);
        expect(listeners.get("pointerup")?.size).toBe(0);
        expect(listeners.get("pointercancel")?.size).toBe(0);

        // Restarting after a mid-drag stop resets to idle and accepts a new drag.
        service.start();
        expect(service.state.matches("idle")).toBe(true);

        dialProps.onPointerDown?.({
            button: 0,
            pointerId: 2,
            clientX: 120,
            clientY: 60,
            preventDefault: vi.fn<() => void>(),
            currentTarget: {
                ownerDocument: fakeDoc,
                focus: vi.fn<() => void>(),
                getBoundingClientRect: () => ({
                    left: 0,
                    top: 0,
                    width: 200,
                    height: 200,
                }),
            },
        });
        expect(service.state.matches("dragging")).toBe(true);
        expect(listeners.get("pointermove")?.size).toBe(1);
        service.stop();
        expect(listeners.get("pointermove")?.size).toBe(0);
    });
});

describe("attachRippleWeb", () => {
    it("bounds deferred surface retry to a single animation frame per bind/sync", () => {
        const queued: FrameRequestCallback[] = [];
        const rafSpy = vi
            .spyOn(globalThis, "requestAnimationFrame")
            .mockImplementation((cb) => {
                queued.push(cb);
                return queued.length;
            });
        const cafSpy = vi
            .spyOn(globalThis, "cancelAnimationFrame")
            .mockImplementation(() => {});

        const service = createService(ripple.machine, {
            props: { id: "ripple-retry-bound" },
        });
        service.start();
        const detach = attachRippleWeb(service);
        const disconnectedLayer = document.createElement("span");

        try {
            service.parts.bind("layer", disconnectedLayer);
            expect(queued).toHaveLength(1);

            // Running the single deferred retry while still disconnected must not reschedule.
            queued.shift()?.(0);
            expect(queued).toHaveLength(0);

            // A subsequent syncRippleWeb() starts a fresh single-retry attempt.
            syncRippleWeb(service);
            expect(queued).toHaveLength(1);
            queued.shift()?.(0);
            expect(queued).toHaveLength(0);
        } finally {
            detach();
            service.stop();
            rafSpy.mockRestore();
            cafSpy.mockRestore();
        }
    });
});

describe("attachTextFieldWeb", () => {
    it("does not overwrite el.value on native change before delegated listeners run", () => {
        const service = createService(textField.machine, {
            props: { id: "tf-change", defaultValue: "", validate: "native" },
        });
        service.start();
        const detach = attachTextFieldWeb(service);

        const host = document.createElement("div");
        const input = document.createElement("input");
        input.required = true;
        host.append(input);
        document.body.append(host);

        let delegatedValue: string | undefined;
        const onDelegatedChange = (event: Event) => {
            delegatedValue = (event.target as HTMLInputElement).value;
        };
        host.addEventListener("change", onDelegatedChange);

        try {
            service.parts.bind("input", input);
            // Simulate React Testing Library's fireEvent.change or browser autofill:
            // el.value changes and native `change` fires without a prior `input` event.
            input.value = "Ada";
            input.dispatchEvent(new Event("change", { bubbles: true }));

            expect(delegatedValue).toBe("Ada");
            expect(input.value).toBe("Ada");
            expect(service.context.get("interacted")).toBe(true);
            expect(service.context.get("validationMessage")).toBe("");
        } finally {
            host.removeEventListener("change", onDelegatedChange);
            host.remove();
            detach();
            service.stop();
        }
    });
});
