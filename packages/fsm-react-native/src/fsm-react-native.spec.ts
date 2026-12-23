import { createPartRegistry } from "@pureform/fsm-core";
import { describe, expect, it, vi } from "vitest";

import {
    createNativeDismissLayerPort,
    createNativeFocusPort,
    createNativeLiveAnnouncePort,
    dismissTopNativeLayer,
    hardwareKeyFromNativeEvent,
    measureNativeView,
    mergeNativeProps,
} from "./index";

describe("@pureform/fsm-react-native", () => {
    it("dismisses native layers in LIFO order", () => {
        const port = createNativeDismissLayerPort();
        const first = vi.fn();
        const second = vi.fn();

        const unsub1 = port.register({ onDismiss: first });
        const unsub2 = port.register({ onDismiss: second });

        expect(dismissTopNativeLayer()).toBe(true);
        expect(second).toHaveBeenCalledTimes(1);
        expect(first).not.toHaveBeenCalled();

        unsub2();
        expect(dismissTopNativeLayer()).toBe(true);
        expect(first).toHaveBeenCalledTimes(1);

        unsub1();
        expect(dismissTopNativeLayer()).toBe(false);
    });

    it("focuses native view handles, measures via measureInWindow, and announces", async () => {
        const parts = createPartRegistry();
        const focusSpy = vi.fn();
        const blurSpy = vi.fn();
        parts.bind("input", {
            focus: focusSpy,
            blur: blurSpy,
            isFocused: () => true,
        });

        const focusPort = createNativeFocusPort(parts);
        focusPort.focus("input");
        expect(focusSpy).toHaveBeenCalledTimes(1);
        expect(focusPort.isFocusWithin("input")).toBe(true);
        focusPort.blur("input");
        expect(blurSpy).toHaveBeenCalledTimes(1);

        const rect = await measureNativeView({
            measureInWindow(cb) {
                cb(10, 20, 120, 44);
            },
        });
        expect(rect).toEqual({ x: 10, y: 20, width: 120, height: 44 });

        const announceSpy = vi.fn();
        const live = createNativeLiveAnnouncePort({
            announceForAccessibility: announceSpy,
        });
        live.announce("Selected Apple");
        expect(announceSpy).toHaveBeenCalledWith("Selected Apple");
    });

    it("extracts hardware keys and merges RN props consumer-first", () => {
        expect(
            hardwareKeyFromNativeEvent({ nativeEvent: { key: "ArrowDown" } }),
        ).toBe("ArrowDown");

        const builtinPress = vi.fn();
        const consumerPress = vi.fn((e: { defaultPrevented: boolean }) => {
            e.defaultPrevented = true;
        });

        const merged = mergeNativeProps(
            { style: { flex: 1 }, onPress: builtinPress },
            { style: { opacity: 0.5 }, onPress: consumerPress },
        );

        expect(merged.style).toEqual([{ flex: 1 }, { opacity: 0.5 }]);
        (merged.onPress as (e: { defaultPrevented: boolean }) => void)({
            defaultPrevented: false,
        });
        expect(consumerPress).toHaveBeenCalledTimes(1);
        expect(builtinPress).not.toHaveBeenCalled();
    });
});
