// The rich tooltip: `open`, when keyboard focus reaches its trigger (or the pointer rests on it, which
// the controlled rules can't use: leaving the trigger asks to close). Tab opens it, Escape closes
// it, and focus stays on the trigger. It has no form, and its `disabled` stops the tooltip, not
// the trigger. Open, it's placed against the trigger in the browser, so its open renderings are
// client-only.

import { compositeTestIds } from "@pureform/anatomy";

import { animationsDone } from "../animations";
import type { ActOptions, ComponentCase } from "../types";
import { userEvent } from "../user-event";
import { leavingOnWeb, overlayParts, visible } from "./overlay";

const ids = compositeTestIds.richTooltip;
const { trigger, overlay } = overlayParts(ids, {
    role: "tooltip",
    name: "Save",
});

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/** Hover-card backed RichTooltip intentionally omits `role="tooltip"` and `aria-describedby`
 *  so interactive actions inside the card remain accessible. */
const shown = (host: HTMLElement): boolean => {
    const nodes = host.ownerDocument.body.querySelectorAll<HTMLElement>(
        `[data-testid="${ids.content}"]`,
    );
    return Array.from(nodes).some((el) => visible(el) && !leavingOnWeb(el));
};

const placed = async (host: HTMLElement) => {
    for (let i = 0; i < 3; i++) await frame();
    if (shown(host)) {
        await frame();
        await frame();
        await animationsDone();
    }
};

/** Whether it's open: content surface is drawn and visible. */
const read = (host: HTMLElement): boolean => shown(host);

/** Keyboard focus reaches the trigger: a key press makes the keyboard the input, then the trigger
 *  takes focus. */
const focus = async (host: HTMLElement, _options: ActOptions = {}) => {
    trigger(host).blur();
    await userEvent.keyboard("a");
    trigger(host).focus();
    await placed(host);
};

export const richTooltip: ComponentCase = {
    component: "RichTooltip",
    props: {
        trigger: "Save",
        supportingText: "Save to drafts",
        openDelay: 0,
        closeDelay: 0,
    },
    root: ids.root,
    examples: {
        subhead: {
            subhead: "Drafts",
            supportingText: "Drafts stay on this device.",
        },
        caret: {
            subhead: "Drafts",
            supportingText: "Drafts stay on this device.",
            caret: true,
        },
    },
    opened: {
        subhead: {
            defaultOpen: true,
            subhead: "Drafts",
            supportingText: "Drafts stay on this device.",
        },
        caret: {
            defaultOpen: true,
            subhead: "Drafts",
            supportingText: "Drafts stay on this device.",
            caret: true,
        },
    },
    state: {
        prop: "open",
        from: false,
        to: true,
        act: focus,
        read,
        serverRendered: false,
    },
    overlay: overlay(),
    keyboard: {
        focusable: trigger,
        disables: false,
        // Tab, which reaches the trigger, opens it.
        focused: true,
        keys: [
            { key: "{Escape}", does: "change", to: false },
            // The trigger is a button: Enter clicks it.
            { key: "{Enter}", does: "click" },
        ],
    },
};
