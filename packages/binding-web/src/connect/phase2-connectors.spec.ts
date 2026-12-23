import { createInteractionSources } from "@pureform/binding-core/interaction";
import { createService } from "@pureform/fsm-core";
import * as navigation from "@pureform/machines/navigation";
import * as timePicker from "@pureform/machines/time-picker";
import { describe, expect, it, vi } from "vitest";

import { attachNavigationWeb, connectNavigationWeb } from "./navigation";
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
});
