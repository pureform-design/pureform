import { createService } from "@pureform/fsm-core";
import { createWebTimer } from "@pureform/fsm-web";
import { machine as dialogMachine } from "@pureform/machines/dialog";
import { machine as popoverMachine } from "@pureform/machines/popover";
import { machine as presenceMachine } from "@pureform/machines/presence";
import { machine as tooltipMachine } from "@pureform/machines/tooltip";
import { afterEach, describe, expect, it, vi } from "vitest";

import { connectDialogWeb } from "./dialog";
import { connectPopoverWeb } from "./popover";
import { connectPresenceWeb } from "./presence";
import { connectTooltipWeb } from "./tooltip";

const cleanups: (() => void)[] = [];

afterEach(() => {
    while (cleanups.length > 0) {
        cleanups.pop()!();
    }
    document.body.innerHTML = "";
    document.documentElement.style.overflow = "";
    document.body.style.overflow = "";
});

describe("connectPresenceWeb", () => {
    it("unmounts immediately when the leaving node has no exit animation", () => {
        const service = createService(presenceMachine, {
            props: { present: true },
        });
        service.start();
        cleanups.push(() => service.stop());

        const el = document.createElement("div");
        document.body.appendChild(el);

        const api = connectPresenceWeb(service);
        api.setNode(el);
        expect(api.present).toBe(true);

        service.updateProps({ present: false });
        expect(connectPresenceWeb(service).present).toBe(false);
    });

    it("waits for all exit animations and ignores an interrupted enter animationcancel", () => {
        const style = document.createElement("style");
        style.textContent = `
            @keyframes pf-enter { from { opacity: 0; } to { opacity: 1; } }
            @keyframes pf-exit-a { from { opacity: 1; } to { opacity: 0; } }
            @keyframes pf-exit-b { from { transform: scale(1); } to { transform: scale(0.9); } }
            .pf-entering { animation: pf-enter 500ms linear; }
            .pf-exiting { animation: pf-exit-a 500ms linear, pf-exit-b 500ms linear; }
        `;
        document.head.appendChild(style);
        cleanups.push(() => style.remove());

        const el = document.createElement("div");
        el.className = "pf-entering";
        document.body.appendChild(el);

        const service = createService(presenceMachine, {
            props: { present: true },
        });
        service.start();
        cleanups.push(() => service.stop());

        connectPresenceWeb(service).setNode(el);
        expect(connectPresenceWeb(service).present).toBe(true);

        // Switch to exit class and leave
        el.className = "pf-exiting";
        service.updateProps({ present: false });
        expect(connectPresenceWeb(service).present).toBe(true);

        // Interrupted enter animation's animationcancel must NOT unmount
        el.dispatchEvent(
            new AnimationEvent("animationcancel", {
                animationName: "pf-enter",
            }),
        );
        expect(connectPresenceWeb(service).present).toBe(true);

        // First exit animation ends -> still waiting on second
        el.dispatchEvent(
            new AnimationEvent("animationend", { animationName: "pf-exit-a" }),
        );
        expect(connectPresenceWeb(service).present).toBe(true);

        // Second exit animation ends -> unmounts
        el.dispatchEvent(
            new AnimationEvent("animationend", { animationName: "pf-exit-b" }),
        );
        expect(connectPresenceWeb(service).present).toBe(false);
    });
});

describe("connectDialogWeb", () => {
    it("opens, locks scroll, hides siblings, does not write --z-index on backdrop/positioner, and dismisses on Escape", () => {
        const onEscapeKeyDown = vi.fn();
        const service = createService(dialogMachine, {
            props: {
                id: "dlg-1",
                defaultOpen: false,
                onEscapeKeyDown,
            },
        });
        service.start();
        cleanups.push(() => service.stop());

        const sibling = document.createElement("div");
        sibling.id = "background-sibling";
        document.body.appendChild(sibling);

        const trigger = document.createElement("button");
        const backdrop = document.createElement("div");
        const positioner = document.createElement("div");
        const content = document.createElement("div");
        const title = document.createElement("h2");
        content.appendChild(title);
        positioner.appendChild(content);
        document.body.appendChild(trigger);
        document.body.appendChild(backdrop);
        document.body.appendChild(positioner);

        const attach = () => {
            const api = connectDialogWeb(service);
            const tProps = api.getTriggerProps();
            const bProps = api.getBackdropProps();
            const pProps = api.getPositionerProps();
            const cProps = api.getContentProps();
            const titleProps = api.getTitleProps();

            (tProps.ref as (el: HTMLElement | null) => void)(trigger);
            (cProps.ref as (el: HTMLElement | null) => void)(content);
            (titleProps.ref as (el: HTMLElement | null) => void)(title);

            // Backdrop & positioner must not set --z-index or --layer-index
            expect(bProps.style).toBeUndefined();
            expect(
                (pProps.style as Record<string, unknown> | undefined)?.[
                    "--z-index"
                ],
            ).toBeUndefined();
            expect(
                (pProps.style as Record<string, unknown> | undefined)?.[
                    "--layer-index"
                ],
            ).toBeUndefined();

            return api;
        };

        const api = attach();
        expect(api.open).toBe(false);

        // Open dialog
        (api.getTriggerProps().onClick as () => void)();
        expect(connectDialogWeb(service).open).toBe(true);
        expect(document.documentElement.style.overflow).toBe("hidden");
        expect(sibling.getAttribute("aria-hidden")).toBe("true");
        expect(content.getAttribute("aria-labelledby")).toBe(
            "dialog:dlg-1:title",
        );

        // Escape dismisses
        document.dispatchEvent(
            new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
        );
        expect(onEscapeKeyDown).toHaveBeenCalledTimes(1);
        expect(connectDialogWeb(service).open).toBe(false);
        expect(document.documentElement.style.overflow).toBe("");
        expect(sibling.getAttribute("aria-hidden")).toBeNull();
    });

    it("honors preventDefault on onEscapeKeyDown", () => {
        const service = createService(dialogMachine, {
            props: {
                id: "dlg-2",
                defaultOpen: true,
                onEscapeKeyDown: (e) => e.preventDefault(),
            },
        });
        service.start();
        cleanups.push(() => service.stop());

        const content = document.createElement("div");
        document.body.appendChild(content);
        const cProps = connectDialogWeb(service).getContentProps();
        (cProps.ref as (el: HTMLElement | null) => void)(content);

        document.dispatchEvent(
            new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
        );
        expect(connectDialogWeb(service).open).toBe(true);
    });
});

describe("connectPopoverWeb", () => {
    it("toggles open, positions relative to trigger, and dismisses on outside pointerdown", () => {
        const service = createService(popoverMachine, {
            props: {
                id: "pop-1",
                positioning: { placement: "bottom-start" },
            },
        });
        service.start();
        cleanups.push(() => service.stop());

        const trigger = document.createElement("button");
        const positioner = document.createElement("div");
        const content = document.createElement("div");
        const outside = document.createElement("div");
        positioner.appendChild(content);
        document.body.appendChild(trigger);
        document.body.appendChild(positioner);
        document.body.appendChild(outside);

        const api = connectPopoverWeb(service);
        (api.getTriggerProps().ref as (el: HTMLElement | null) => void)(
            trigger,
        );
        (api.getPositionerProps().ref as (el: HTMLElement | null) => void)(
            positioner,
        );
        (api.getContentProps().ref as (el: HTMLElement | null) => void)(
            content,
        );

        (api.getTriggerProps().onClick as () => void)();
        expect(connectPopoverWeb(service).open).toBe(true);
        expect(positioner.dataset.placement).toBeDefined();

        // Pointerdown outside dismisses
        outside.dispatchEvent(
            new PointerEvent("pointerdown", { bubbles: true }),
        );
        expect(connectPopoverWeb(service).open).toBe(false);
    });

    it("respects restoreFocus=false prop and close({ restoreFocus: false })", () => {
        const trigger = document.createElement("button");
        const positioner = document.createElement("div");
        const content = document.createElement("div");
        const inner = document.createElement("button");
        content.appendChild(inner);
        positioner.appendChild(content);
        document.body.appendChild(trigger);
        document.body.appendChild(positioner);

        const s1 = createService(popoverMachine, {
            props: { id: "pop-rf-1", defaultOpen: true, restoreFocus: false },
        });
        s1.start();
        cleanups.push(() => s1.stop());
        trigger.focus();
        const api1 = connectPopoverWeb(s1);
        (api1.getTriggerProps().ref as (el: HTMLElement | null) => void)(
            trigger,
        );
        (api1.getPositionerProps().ref as (el: HTMLElement | null) => void)(
            positioner,
        );
        (api1.getContentProps().ref as (el: HTMLElement | null) => void)(
            content,
        );
        inner.focus();
        api1.close();
        expect(document.activeElement).toBe(inner);

        const s2 = createService(popoverMachine, {
            props: { id: "pop-rf-2", defaultOpen: true, restoreFocus: true },
        });
        s2.start();
        cleanups.push(() => s2.stop());
        trigger.focus();
        const api2 = connectPopoverWeb(s2);
        (api2.getTriggerProps().ref as (el: HTMLElement | null) => void)(
            trigger,
        );
        (api2.getPositionerProps().ref as (el: HTMLElement | null) => void)(
            positioner,
        );
        (api2.getContentProps().ref as (el: HTMLElement | null) => void)(
            content,
        );
        inner.focus();
        api2.close({ restoreFocus: false });
        expect(document.activeElement).toBe(inner);
    });
});

describe("connectTooltipWeb", () => {
    it("opens on focus, ignores touch pointermove, and closes on Escape", () => {
        const service = createService(tooltipMachine, {
            props: {
                id: "tt-web-1",
                openDelay: 0,
                closeDelay: 0,
            },
            host: { timer: createWebTimer() },
        });
        service.start();
        cleanups.push(() => service.stop());

        const trigger = document.createElement("button");
        const positioner = document.createElement("div");
        const content = document.createElement("div");
        positioner.appendChild(content);
        document.body.appendChild(trigger);
        document.body.appendChild(positioner);

        const api = connectTooltipWeb(service);
        const tProps = api.getTriggerProps();
        (tProps.ref as (el: HTMLElement | null) => void)(trigger);
        (api.getPositionerProps().ref as (el: HTMLElement | null) => void)(
            positioner,
        );
        (api.getContentProps().ref as (el: HTMLElement | null) => void)(
            content,
        );

        // Touch pointermove is ignored
        (tProps.onPointerMove as (e: PointerEvent) => void)(
            new PointerEvent("pointermove", { pointerType: "touch" }),
        );
        expect(connectTooltipWeb(service).open).toBe(false);

        // Focus opens immediately
        (tProps.onFocus as () => void)();
        expect(connectTooltipWeb(service).open).toBe(true);

        // Escape closes
        document.dispatchEvent(
            new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
        );
        expect(connectTooltipWeb(service).open).toBe(false);
    });

    it("cleans up document listeners when refs detach while open", () => {
        const service = createService(tooltipMachine, {
            props: { id: "tt-web-detach", defaultOpen: true },
            host: { timer: createWebTimer() },
        });
        service.start();
        cleanups.push(() => service.stop());

        const trigger = document.createElement("button");
        const positioner = document.createElement("div");
        const content = document.createElement("div");
        positioner.appendChild(content);
        document.body.appendChild(trigger);
        document.body.appendChild(positioner);

        const api = connectTooltipWeb(service);
        const setTrigger = api.getTriggerProps().ref as (
            el: HTMLElement | null,
        ) => void;
        const setPositioner = api.getPositionerProps().ref as (
            el: HTMLElement | null,
        ) => void;
        const setContent = api.getContentProps().ref as (
            el: HTMLElement | null,
        ) => void;

        setTrigger(trigger);
        setPositioner(positioner);
        setContent(content);
        expect(connectTooltipWeb(service).open).toBe(true);

        // Detach all refs while open (simulating unmount)
        setTrigger(null);
        setPositioner(null);
        setContent(null);

        // Escape should no longer dispatch into the detached tooltip
        document.dispatchEvent(
            new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
        );
        expect(service.state.get()).toBe("open");
    });
});
