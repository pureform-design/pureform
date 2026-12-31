import { createService } from "@pureform/fsm-core";
import { machine as hoverCardMachine } from "@pureform/machines/hover-card";
import { afterEach, describe, expect, it, vi } from "vitest";

import { connectHoverCardWeb } from "./hover-card";

const cleanups: (() => void)[] = [];

afterEach(() => {
    while (cleanups.length > 0) {
        cleanups.pop()!();
    }
    vi.useRealTimers();
    document.body.innerHTML = "";
});

describe("connectHoverCardWeb", () => {
    it("omits aria-describedby on trigger and role=tooltip on content, sets tabIndex=-1 on content", () => {
        const service = createService(hoverCardMachine, {
            props: { id: "hc-a11y", defaultOpen: true },
        });
        service.start();
        cleanups.push(() => service.stop());

        const api = connectHoverCardWeb(service);
        const triggerProps = api.getTriggerProps();
        const contentProps = api.getContentProps();
        const positionerProps = api.getPositionerProps();
        const arrowProps = api.getArrowProps();
        const arrowTipProps = api.getArrowTipProps();

        expect(triggerProps["aria-describedby"]).toBeUndefined();
        expect(triggerProps["data-scope"]).toBe("hover-card");
        expect(triggerProps["data-part"]).toBe("trigger");

        expect(contentProps.role).toBeUndefined();
        expect(contentProps.tabIndex).toBe(-1);
        expect(contentProps["data-scope"]).toBe("hover-card");
        expect(contentProps["data-part"]).toBe("content");

        expect(positionerProps["data-part"]).toBe("positioner");
        expect(arrowProps["data-part"]).toBe("arrow");
        expect(arrowTipProps["data-part"]).toBe("arrow-tip");
    });

    it("keeps card open when tabbing from trigger into interactive content and closes when blurring outside", () => {
        const service = createService(hoverCardMachine, {
            props: { id: "hc-focus", openDelay: 0, closeDelay: 0 },
        });
        service.start();
        cleanups.push(() => service.stop());

        const trigger = document.createElement("button");
        const content = document.createElement("div");
        const actionBtn = document.createElement("button");
        const outsideBtn = document.createElement("button");
        content.appendChild(actionBtn);
        document.body.append(trigger, content, outsideBtn);

        const api0 = connectHoverCardWeb(service);
        const tp0 = api0.getTriggerProps();
        const cp0 = api0.getContentProps();
        (tp0.ref as (el: HTMLElement | null) => void)(trigger);
        (cp0.ref as (el: HTMLElement | null) => void)(content);

        // Focus trigger -> opens
        (tp0.onFocus as () => void)();
        expect(connectHoverCardWeb(service).open).toBe(true);

        // Blur trigger into actionBtn inside content -> stays open
        (tp0.onBlur as (e: FocusEvent) => void)(
            new FocusEvent("blur", { relatedTarget: actionBtn }),
        );
        expect(connectHoverCardWeb(service).open).toBe(true);

        // Blur content to another element inside content -> stays open
        const cp1 = connectHoverCardWeb(service).getContentProps();
        (cp1.onBlur as (e: FocusEvent) => void)(
            new FocusEvent("blur", { relatedTarget: trigger }),
        );
        expect(connectHoverCardWeb(service).open).toBe(true);

        // Blur content to outside -> closes
        (cp1.onBlur as (e: FocusEvent) => void)(
            new FocusEvent("blur", { relatedTarget: outsideBtn }),
        );
        expect(connectHoverCardWeb(service).open).toBe(false);
    });

    it("keeps card open when pointer moves from trigger onto content", () => {
        vi.useFakeTimers();
        const service = createService(hoverCardMachine, {
            props: { id: "hc-hover", openDelay: 100, closeDelay: 200 },
        });
        service.start();
        cleanups.push(() => service.stop());

        const api0 = connectHoverCardWeb(service);
        const tp = api0.getTriggerProps();
        const cp = api0.getContentProps();

        (tp.onPointerEnter as (e: PointerEvent) => void)({
            pointerType: "mouse",
        } as PointerEvent);
        vi.advanceTimersByTime(100);
        expect(connectHoverCardWeb(service).open).toBe(true);

        (tp.onPointerLeave as (e: PointerEvent) => void)({
            pointerType: "mouse",
        } as PointerEvent);
        (cp.onPointerEnter as (e: PointerEvent) => void)({
            pointerType: "mouse",
        } as PointerEvent);
        vi.advanceTimersByTime(500);
        expect(connectHoverCardWeb(service).open).toBe(true);

        (cp.onPointerLeave as (e: PointerEvent) => void)({
            pointerType: "mouse",
        } as PointerEvent);
        vi.advanceTimersByTime(200);
        expect(connectHoverCardWeb(service).open).toBe(false);
    });

    it("supports multi-trigger, persistentElements, and outside dismiss handlers", () => {
        const onTriggerValueChange = vi.fn();
        const onPointerDownOutside = vi.fn();
        const onRequestDismiss = vi.fn();
        const persistent = document.createElement("button");
        document.body.appendChild(persistent);

        const service = createService(hoverCardMachine, {
            props: {
                id: "hc-mt",
                openDelay: 0,
                ids: { trigger: (v) => `hc-trigger-${v}` },
                onTriggerValueChange,
                onPointerDownOutside,
                onRequestDismiss,
                persistentElements: [() => persistent],
            },
        });
        service.start();
        cleanups.push(() => service.stop());

        const t1 = document.createElement("button");
        const t2 = document.createElement("button");
        const content = document.createElement("div");
        const outside = document.createElement("div");
        document.body.append(t1, t2, content, outside);

        const api0 = connectHoverCardWeb(service);
        const p1 = api0.getTriggerProps({ value: "one" });
        const p2 = api0.getTriggerProps({ value: "two" });
        expect(p1.id).toBe("hc-trigger-one");
        expect(p2.id).toBe("hc-trigger-two");

        (p1.ref as (el: HTMLElement | null) => void)(t1);
        (p2.ref as (el: HTMLElement | null) => void)(t2);
        (api0.getContentProps().ref as (el: HTMLElement | null) => void)(
            content,
        );

        (p1.onPointerEnter as (e: PointerEvent) => void)({
            pointerType: "mouse",
        } as PointerEvent);
        expect(connectHoverCardWeb(service).open).toBe(true);
        expect(connectHoverCardWeb(service).triggerValue).toBe("one");
        expect(onTriggerValueChange).toHaveBeenCalledWith({ value: "one" });

        // Persistent element click does NOT dismiss
        persistent.dispatchEvent(
            new PointerEvent("pointerdown", { bubbles: true }),
        );
        expect(connectHoverCardWeb(service).open).toBe(true);
        expect(onPointerDownOutside).not.toHaveBeenCalled();

        // Outside pointerdown invokes handlers and closes
        outside.dispatchEvent(
            new PointerEvent("pointerdown", { bubbles: true }),
        );
        expect(onPointerDownOutside).toHaveBeenCalledTimes(1);
        expect(onRequestDismiss).toHaveBeenCalledTimes(1);
        expect(connectHoverCardWeb(service).open).toBe(false);
    });
});
