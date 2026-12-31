import {
    connectColorPickerWeb,
    connectHoverCardWeb,
    connectPopoverWeb,
    connectSliderWeb,
} from "@pureform/binding-web";
import { createService } from "@pureform/fsm-core";
import {
    machine as colorPickerMachine,
    parse as parseColor,
} from "@pureform/machines/color-picker";
import { machine as hoverCardMachine } from "@pureform/machines/hover-card";
import { machine as popoverMachine } from "@pureform/machines/popover";
import { machine as sliderMachine } from "@pureform/machines/slider";
import type { Meta, StoryObj } from "@storybook/html-vite";
import { expect, waitFor } from "storybook/test";

function applyDomProps(
    el: HTMLElement,
    props: Record<string, unknown>,
    listeners: Array<() => void>,
) {
    for (const [key, value] of Object.entries(props)) {
        if (key === "ref") {
            if (typeof value === "function") {
                (value as (node: Element | null) => void)(el);
            }
            continue;
        }
        if (key === "style" && value && typeof value === "object") {
            Object.assign(el.style, value);
            continue;
        }
        if (key.startsWith("on") && typeof value === "function") {
            const eventName = key.slice(2).toLowerCase();
            const handler = value as EventListener;
            el.addEventListener(eventName, handler);
            listeners.push(() => el.removeEventListener(eventName, handler));
            continue;
        }
        if (value === undefined || value === false || value === null) {
            el.removeAttribute(key);
        } else if (value === true) {
            el.setAttribute(key, "");
        } else {
            el.setAttribute(key, String(value));
        }
    }
}

export default {
    title: "Showcase/Zag Parity",
    parameters: {
        a11y: { test: "off" },
    },
} satisfies Meta;

/** Interactive HoverCard (backing RichTooltip): hovering or focusing opens a card whose
 *  interactive actions can be focused without dismissing the overlay. */
export const HoverCardInteractive = {
    render: () => {
        const container = document.createElement("div");
        container.style.cssText =
            "display:flex;gap:12px;align-items:center;padding:32px;min-height:220px;";

        let sync = () => {};
        const service = createService(hoverCardMachine, {
            props: {
                id: "showcase-hover-card",
                openDelay: 0,
                closeDelay: 100,
            },
            onChange: () => sync(),
        });
        service.start();

        const triggerA = document.createElement("button");
        triggerA.type = "button";
        triggerA.textContent = "Hover or focus @pureform";
        triggerA.style.cssText =
            "padding:8px 14px;border-radius:8px;border:1px solid #6750a4;background:#fff;cursor:pointer;";

        const triggerB = document.createElement("button");
        triggerB.type = "button";
        triggerB.textContent = "Switch to @zag";
        triggerB.style.cssText =
            "padding:8px 14px;border-radius:8px;border:1px solid #6750a4;background:#fff;cursor:pointer;";

        const positioner = document.createElement("div");
        const content = document.createElement("div");
        content.style.cssText =
            "padding:14px 16px;border-radius:12px;background:#fff;border:1px solid #ccc;box-shadow:0 6px 20px rgba(0,0,0,.14);max-width:260px;";
        const title = document.createElement("div");
        title.style.cssText = "font-weight:600;margin-bottom:6px;";
        const desc = document.createElement("div");
        desc.style.cssText = "font-size:13px;color:#555;margin-bottom:10px;";
        desc.textContent =
            "Interactive hover-card with focusable actions and no role=tooltip.";
        const actionBtn = document.createElement("button");
        actionBtn.type = "button";
        actionBtn.textContent = "Open profile";
        actionBtn.style.cssText =
            "padding:6px 10px;border-radius:6px;border:none;background:#6750a4;color:#fff;cursor:pointer;";
        content.append(title, desc, actionBtn);
        positioner.append(content);
        container.append(triggerA, triggerB, positioner);

        let cleanups: Array<() => void> = [];
        sync = () => {
            for (const fn of cleanups) fn();
            cleanups = [];
            const api = connectHoverCardWeb(service);
            applyDomProps(
                triggerA,
                api.getTriggerProps({ value: "pureform" }),
                cleanups,
            );
            applyDomProps(
                triggerB,
                api.getTriggerProps({ value: "zag" }),
                cleanups,
            );
            applyDomProps(positioner, api.getPositionerProps(), cleanups);
            applyDomProps(content, api.getContentProps(), cleanups);
            title.textContent =
                api.triggerValue === "zag"
                    ? "@zag-js (switched trigger)"
                    : "@pureform/machines";
        };
        sync();
        return container;
    },
    play: async ({ canvasElement }) => {
        const triggerA = canvasElement.querySelectorAll("button")[0]!;
        triggerA.focus();
        await waitFor(() => {
            const content = canvasElement.querySelector<HTMLElement>(
                '[data-part="content"]',
            );
            expect(content?.getAttribute("data-state")).toBe("open");
            expect(content?.getAttribute("role")).toBeNull();
        });
    },
} satisfies StoryObj;

/** Multi-trigger Popover: one shared Popover machine dynamically switching its anchor
 *  and `triggerValue` across multiple triggers. */
export const MultiTriggerPopover = {
    render: () => {
        const container = document.createElement("div");
        container.style.cssText =
            "display:flex;gap:12px;align-items:center;padding:32px;min-height:220px;";

        let sync = () => {};
        const service = createService(popoverMachine, {
            props: { id: "showcase-multi-popover" },
            onChange: () => sync(),
        });
        service.start();

        const labels = ["Row 1", "Row 2", "Row 3"];
        const buttons = labels.map((label) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.textContent = label;
            btn.style.cssText =
                "padding:8px 14px;border-radius:8px;border:1px solid #006a6a;background:#fff;cursor:pointer;";
            container.append(btn);
            return btn;
        });

        const positioner = document.createElement("div");
        const content = document.createElement("div");
        content.style.cssText =
            "padding:12px 16px;border-radius:10px;background:#fff;border:1px solid #ccc;box-shadow:0 6px 20px rgba(0,0,0,.12);";
        const body = document.createElement("div");
        content.append(body);
        positioner.append(content);
        container.append(positioner);

        let cleanups: Array<() => void> = [];
        sync = () => {
            for (const fn of cleanups) fn();
            cleanups = [];
            const api = connectPopoverWeb(service);
            buttons.forEach((btn, i) => {
                applyDomProps(
                    btn,
                    api.getTriggerProps({ value: `row-${i + 1}` }),
                    cleanups,
                );
            });
            applyDomProps(positioner, api.getPositionerProps(), cleanups);
            applyDomProps(content, api.getContentProps(), cleanups);
            body.textContent = `Active trigger: ${api.triggerValue ?? "none"}`;
        };
        sync();
        return container;
    },
    play: async ({ canvasElement }) => {
        const buttons = canvasElement.querySelectorAll("button");
        buttons[0]!.click();
        await waitFor(() => {
            expect(canvasElement.textContent).toContain(
                "Active trigger: row-1",
            );
        });
        buttons[2]!.click();
        await waitFor(() => {
            expect(canvasElement.textContent).toContain(
                "Active trigger: row-3",
            );
        });
    },
} satisfies StoryObj;

/** ColorPicker Popover Mode: floating trigger, hex/channel input, and `closeOnSelect` swatches. */
export const ColorPickerPopoverMode = {
    render: () => {
        const container = document.createElement("div");
        container.style.cssText =
            "display:flex;gap:12px;align-items:center;padding:32px;min-height:240px;";

        let sync = () => {};
        const service = createService(colorPickerMachine, {
            props: {
                id: "showcase-color-popover",
                inline: false,
                closeOnSelect: true,
                defaultValue: parseColor("#6750a4"),
            },
            onChange: () => sync(),
        });
        service.start();

        const trigger = document.createElement("button");
        trigger.type = "button";
        trigger.style.cssText =
            "display:inline-flex;align-items:center;gap:8px;padding:8px 14px;border-radius:8px;border:1px solid #888;background:#fff;cursor:pointer;";
        const dot = document.createElement("span");
        dot.style.cssText =
            "width:16px;height:16px;border-radius:4px;display:inline-block;border:1px solid rgba(0,0,0,.2);";
        const valueText = document.createElement("span");
        trigger.append(dot, valueText);

        const positioner = document.createElement("div");
        const content = document.createElement("div");
        content.style.cssText =
            "padding:14px;border-radius:12px;background:#fff;border:1px solid #ccc;box-shadow:0 8px 24px rgba(0,0,0,.15);display:flex;flex-direction:column;gap:10px;";

        const hexInput = document.createElement("input");
        hexInput.setAttribute("aria-label", "Hex color");
        hexInput.style.cssText =
            "padding:6px 8px;border:1px solid #aaa;border-radius:6px;font-family:monospace;";

        const swatchRow = document.createElement("div");
        swatchRow.style.cssText = "display:flex;gap:8px;";
        const swatches = ["#6750a4", "#006a6a", "#bf4040", "#1976d2"];
        const swatchButtons = swatches.map((hex) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.setAttribute("aria-label", `Pick ${hex}`);
            btn.style.cssText = `width:28px;height:28px;border-radius:6px;border:1px solid rgba(0,0,0,.2);background:${hex};cursor:pointer;`;
            swatchRow.append(btn);
            return { hex, btn };
        });

        content.append(hexInput, swatchRow);
        positioner.append(content);
        container.append(trigger, positioner);

        let cleanups: Array<() => void> = [];
        sync = () => {
            for (const fn of cleanups) fn();
            cleanups = [];
            const api = connectColorPickerWeb(service);
            applyDomProps(trigger, api.getTriggerProps(), cleanups);
            applyDomProps(positioner, api.getPositionerProps(), cleanups);
            applyDomProps(content, api.getContentProps(), cleanups);
            applyDomProps(
                hexInput,
                api.getChannelInputProps({ channel: "hex" }),
                cleanups,
            );
            const hexValue = api.value.toString("hex");
            hexInput.value = hexValue;
            valueText.textContent = hexValue;
            dot.style.background = hexValue;
            for (const { hex, btn } of swatchButtons) {
                applyDomProps(
                    btn,
                    api.getSwatchTriggerProps({ value: hex }),
                    cleanups,
                );
            }
        };
        sync();
        return container;
    },
    play: async ({ canvasElement }) => {
        const trigger = canvasElement.querySelector<HTMLButtonElement>(
            '[data-part="trigger"]',
        )!;
        trigger.click();
        await waitFor(() => {
            const content = canvasElement.querySelector<HTMLElement>(
                '[data-part="content"]',
            );
            expect(content?.getAttribute("data-state")).toBe("open");
        });
        const tealSwatch = canvasElement.querySelectorAll<HTMLButtonElement>(
            '[data-part="swatch-trigger"]',
        )[1]!;
        tealSwatch.click();
        await waitFor(() => {
            expect(trigger.textContent?.toLowerCase()).toContain("#006a6a");
        });
    },
} satisfies StoryObj;

/** Slider Thumb Collision Behavior (`push`): dragging or stepping thumb 0 pushes thumb 1
 *  forward instead of clamping. */
export const SliderThumbCollisionPush = {
    render: () => {
        const container = document.createElement("div");
        container.style.cssText =
            "padding:32px;max-width:360px;display:flex;flex-direction:column;gap:12px;";

        let sync = () => {};
        const service = createService(sliderMachine, {
            props: {
                id: "showcase-slider-push",
                defaultValue: [30, 50],
                min: 0,
                max: 100,
                thumbCollisionBehavior: "push",
                "aria-label": ["Range start", "Range end"],
            },
            onChange: () => sync(),
        });
        service.start();

        const readout = document.createElement("div");
        readout.style.cssText = "font-family:monospace;font-size:14px;";

        const pushBtn = document.createElement("button");
        pushBtn.type = "button";
        pushBtn.textContent = "Push thumb 0 to 70";
        pushBtn.style.cssText =
            "align-self:flex-start;padding:6px 12px;border-radius:6px;border:1px solid #6750a4;background:#fff;cursor:pointer;";
        pushBtn.addEventListener("click", () => {
            const api = connectSliderWeb(service);
            api.setThumbValue(0, 70);
        });

        container.append(readout, pushBtn);

        sync = () => {
            const api = connectSliderWeb(service);
            readout.textContent = `Values: [${api.value.join(", ")}]`;
        };
        sync();
        return container;
    },
    play: async ({ canvasElement }) => {
        const btn = canvasElement.querySelector("button")!;
        btn.click();
        await waitFor(() => {
            expect(canvasElement.textContent).toContain("Values: [70, 70]");
        });
    },
} satisfies StoryObj;
