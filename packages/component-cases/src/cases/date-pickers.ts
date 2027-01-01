// The date pickers: the modal date picker (`open`, from a trigger drawn as a button; a calendar in
// a dialog that holds a draft until OK), the docked date picker (`value`, chosen from a calendar
// that opens under the field) and the date input (the date typed into segments). February 2026
// starts on a Sunday and fills four weeks, so in `en-US` the calendar's first cell is a day of
// the month, not one hidden outside it.

import {
    calendarCellAnatomy,
    compositeTestIds,
    testIds,
} from "@pureform/anatomy";

import { byRole, flagOf, textValueOf } from "../aria";
import type { ActOptions, ComponentCase } from "../types";
import { byTestId } from "../types";
import { userEvent } from "../user-event";
import { drawn, expandingTrigger, overlayParts } from "./overlay";

const modal = compositeTestIds.datePicker;
const docked = compositeTestIds.dockedDatePicker;
const input = testIds.dateInput;
const cell = testIds.calendarCell;

const DATE = ["2026-02-11"];

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

const modalParts = overlayParts(modal, {
    role: "dialog",
    trigger: (host) => byTestId(host, modal.trigger),
});

/** The day the arrow keys start from: the one in the tab order. */
const focusedDay = (host: HTMLElement) => {
    const selector = `[data-testid="${cell.trigger}"][tabindex="0"]`;
    const found =
        host.querySelector<HTMLElement>(selector) ??
        host.ownerDocument.querySelector<HTMLElement>(selector);
    if (!found) throw new Error("no day in the tab order");
    return found;
};

/** Keyboard focus on the first day, the surface the indication suite checks. */
const focusDay = async (host: HTMLElement) => {
    await userEvent.keyboard("{Shift}");
    byTestId(host.ownerDocument.body, cell.trigger).focus();
};

export const datePicker: ComponentCase = {
    component: "DatePicker",
    props: { trigger: "Pick a date", locale: "en-US", defaultValue: DATE },
    root: modal.root,
    examples: { closed: {} },
    opened: {
        plain: { defaultOpen: true },
        "week from Monday": { defaultOpen: true, locale: "en-GB" },
        range: {
            defaultOpen: true,
            selectionMode: "range",
            defaultValue: ["2026-02-10", "2026-02-13"],
        },
        "fixed weeks": {
            defaultOpen: true,
            fixedWeeks: true,
        },
        "two months": {
            defaultOpen: true,
            numOfMonths: 2,
            selectionMode: "range",
            defaultValue: ["2026-02-10", "2026-02-18"],
        },
        "mode toggle": { defaultOpen: true, allowModeToggle: true },
    },
    state: {
        prop: "open",
        from: false,
        to: true,
        act: modalParts.click,
        read: modalParts.read,
        serverRendered: false,
    },
    overlay: modalParts.overlay({
        also: (host) => [
            byTestId(
                host.ownerDocument.body,
                compositeTestIds.datePickerBackdrop.root,
            ),
        ],
    }),
    keyboard: {
        // Open, focus is on the chosen day, which the arrow keys move.
        focusable: (host) =>
            modalParts.shown(host)
                ? focusedDay(host)
                : modalParts.trigger(host),
        disables: false,
        keys: [
            { key: "{Enter}", does: "change" },
            { key: " ", does: "change" },
        ],
    },
    indication: {
        anatomy: calendarCellAnatomy,
        // Focus opens on the chosen day, not the first one the suite checks.
        props: { defaultOpen: true },
        focus: focusDay,
        modal: true,
    },
};

const dockedInput = (host: HTMLElement) =>
    byTestId<HTMLInputElement>(host, docked.input);

// Open: the calendar's button says so.
const dockedOpen = (host: HTMLElement) =>
    flagOf(expandingTrigger(host), "expanded");

/** A day's button, by its name, the long date (`en-US`). */
const dayNamed = (host: HTMLElement, value: string) => {
    const [year, month, date] = value.split("-").map(Number);
    const long = new Date(year!, month! - 1, date!).toLocaleDateString(
        "en-US",
        { month: "long", day: "numeric", year: "numeric" },
    );
    return byRole(host.ownerDocument.body, "button", {
        name: new RegExp(`\\b${long}$`),
    });
};

/** Waits for the calendar to open and be placed under the field. */
const placed = async (host: HTMLElement) => {
    for (let i = 0; i < 10; i++) {
        await frame();
        if (dockedOpen(host)) {
            await frame();
            await frame();
            return true;
        }
    }
    return false;
};

/** Opens the calendar with its button (the one saying `aria-expanded`) and chooses a day by its
 *  name. */
const choose =
    (value: string) =>
    async (host: HTMLElement, options: ActOptions = {}) => {
        await userEvent.click(expandingTrigger(host), options);
        if (!(await placed(host))) return;
        await userEvent.click(
            await drawn(() => dayNamed(host, value)),
            options,
        );
    };

/** The date the field shows, as an ISO date (`en-US`'s `mm/dd/yyyy`). */
const readDocked = (host: HTMLElement): string => {
    const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(
        textValueOf(dockedInput(host)),
    );
    return match ? `${match[3]}-${match[1]}-${match[2]}` : "";
};

export const dockedDatePicker: ComponentCase = {
    component: "DockedDatePicker",
    props: { label: "Date", locale: "en-US" },
    root: docked.root,
    examples: {
        empty: {},
        "custom actions": { actions: "Choose a day to continue" },
        chosen: { defaultValue: DATE },
        filled: { variant: "filled", defaultValue: DATE },
        "secondary color": { focusColor: "secondary", defaultValue: DATE },
        error: { error: "Pick a weekday" },
        compact: { density: "compact", defaultValue: DATE },
    },
    opened: {
        calendar: { defaultOpen: true, defaultValue: DATE },
        "week from Monday": {
            defaultOpen: true,
            defaultValue: DATE,
            locale: "en-GB",
        },
    },
    state: {
        prop: "value",
        from: ["2026-02-11"],
        to: ["2026-02-12"],
        act: choose("2026-02-12"),
        read: (host) => [readDocked(host)],
    },
    overlay: {
        surface: (host) => byTestId(host.ownerDocument.body, docked.content),
        parts: (host) => [byTestId(host.ownerDocument.body, docked.positioner)],
    },
    keyboard: {
        focusable: dockedInput,
        // Typing changes the text; the value follows once the field loses focus.
        keys: [{ key: "{Enter}", does: "nothing" }],
    },
    indication: {
        anatomy: calendarCellAnatomy,
        props: { defaultValue: DATE },
        focus: focusDay,
        open: async (host) => {
            await userEvent.click(byTestId(host, docked.trailingIcon));
            await placed(host);
        },
    },
};

/** The date input's editable segment at `index`. */
const segment = (index: number) => (host: HTMLElement) => {
    const found = [
        ...host.querySelectorAll<HTMLElement>(
            `[data-testid="${input.segment}"][role="spinbutton"]`,
        ),
    ][index];
    if (!found) throw new Error(`no segment ${index}`);
    return found;
};

export const dateInput: ComponentCase = {
    component: "DateInput",
    props: { label: "Date", locale: "en-US" },
    root: input.root,
    examples: {
        empty: {},
        typed: { defaultValue: DATE },
        range: {
            selectionMode: "range",
            label: undefined,
            defaultValue: ["2026-02-10", "2026-02-18"],
        },
        filled: { variant: "filled", defaultValue: DATE },
        "secondary color": { focusColor: "secondary", defaultValue: DATE },
        error: { error: "Pick a weekday" },
        "day first": { locale: "en-GB", defaultValue: DATE },
        "with time (12h)": {
            granularity: "minute",
            hourCycle: 12,
            defaultValue: ["2026-02-11T14:30:00"],
        },
        "with seconds (24h)": {
            granularity: "second",
            hourCycle: 24,
            shouldForceLeadingZeros: true,
            defaultValue: ["2026-02-11T14:30:45"],
        },
        "icons and affixes": {
            leadingIcon: "→",
            trailingIcon: "→",
            mirrorLeadingIcon: true,
            mirrorTrailingIcon: true,
            prefixText: "$",
            suffixText: "USD",
            defaultValue: DATE,
        },
    },
    keyboard: {
        focusable: segment(0),
        keys: [{ key: "{Enter}", does: "nothing" }],
        // The arrow keys move between the segments in reading order.
        arrows: {
            ltr: [
                { key: "{ArrowRight}", does: "nothing", focuses: segment(1) },
                { key: "{ArrowLeft}", does: "nothing" },
            ],
            rtl: [
                { key: "{ArrowLeft}", does: "nothing", focuses: segment(1) },
                { key: "{ArrowRight}", does: "nothing" },
            ],
        },
    },
};
