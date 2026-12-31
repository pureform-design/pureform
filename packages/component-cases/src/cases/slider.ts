// The slider: `value` from 40 to 50, by a click in the middle of the root (Zag's control), which
// submits through its hidden input, resets, and takes the arrow keys by direction on its handle.
// The slider role's `aria-valuenow` (the web's handle, React Native's root) follows the value.

import { sliderAnatomy, testIds } from "@pureform/anatomy";

import { byRole, valueNowOf } from "../aria";
import type { ActOptions, ComponentCase } from "../types";
import { byTestId, ownSource } from "../types";
import { userEvent } from "../user-event";

const ids = testIds.slider;

const handle = (host: HTMLElement) => byTestId(host, ids.handle);

/** The element with the slider role: the web's handle, React Native's root. */
const thumb = (host: HTMLElement) => byRole(host, "slider");

/** Its `aria-valuenow`. */
const read = (host: HTMLElement): number => valueNowOf(thumb(host));

const click = (host: HTMLElement, options: ActOptions = {}) =>
    userEvent.click(byTestId(host, ids.root), options);

const step = (by: number) => 40 + by;

export const slider: ComponentCase = {
    component: "Slider",
    props: { "aria-label": "Volume" },
    root: ids.root,
    examples: {
        "at 40": { defaultValue: 40 },
        empty: { defaultValue: 0 },
        full: { defaultValue: 100 },
        "secondary color": { defaultValue: 60, color: "secondary" },
        round: { defaultValue: 40, handleShape: "round" },
        large: { defaultValue: 40, size: "large" },
        "with an inset icon": {
            defaultValue: 40,
            size: "large",
            insetIcon: "♪",
        },
        "with an inset icon, vertical": {
            defaultValue: 40,
            size: "medium",
            insetIcon: "♪",
            orientation: "vertical",
            style: { height: "200px" },
        },
        "from 1 to 5": { min: 1, max: 5, defaultValue: 3 },
        range: { defaultValue: [20, 60], "aria-label": ["From", "To"] },
        "range (push)": {
            defaultValue: [30, 50],
            minStepsBetweenThumbs: 10,
            thumbCollisionBehavior: "push",
            "aria-label": ["From", "To"],
        },
        "range (swap)": {
            defaultValue: [30, 50],
            thumbCollisionBehavior: "swap",
            "aria-label": ["From", "To"],
        },
        centered: { defaultValue: 30, centered: true },
        stops: { min: 0, max: 10, defaultValue: 4, stops: true },
        "value indicator": { defaultValue: 40, valueIndicator: true },
        vertical: {
            defaultValue: 40,
            orientation: "vertical",
            style: { height: "200px" },
        },
        disabled: { defaultValue: 40, disabled: true },
        "read-only": { defaultValue: 40, readOnly: true },
    },
    state: { prop: "value", from: 40, to: 50, act: click, read },
    form: {
        control: (host) => byTestId<HTMLInputElement>(host, ids.input),
        aria: handle,
        disabled: (host) =>
            byTestId(host, ids.root).hasAttribute("data-disabled"),
        submits: {
            props: { name: "volume", defaultValue: 40 },
            entries: [["volume", "40"]],
        },
        resets: true,
        invalid: { props: { invalid: true } },
    },
    keyboard: {
        focusable: thumb,
        keys: [
            { key: "{Enter}", does: "nothing" },
            { key: " ", does: "nothing" },
            { key: "{Home}", does: "change", to: 0 },
            { key: "{End}", does: "change", to: 100 },
        ],
        arrows: {
            ltr: [
                { key: "{ArrowLeft}", does: "change", to: step(-1) },
                { key: "{ArrowRight}", does: "change", to: step(1) },
                { key: "{ArrowUp}", does: "change", to: step(1) },
                { key: "{ArrowDown}", does: "change", to: step(-1) },
            ],
            rtl: [
                { key: "{ArrowLeft}", does: "change", to: step(1) },
                { key: "{ArrowRight}", does: "change", to: step(-1) },
                { key: "{ArrowUp}", does: "change", to: step(1) },
                { key: "{ArrowDown}", does: "change", to: step(-1) },
            ],
        },
    },
    // The round slider: its state layer is the surface the anatomy declares. M3 Expressive's bar
    // slider (the default) draws none, only its handle narrowing on a press.
    indication: ownSource(sliderAnatomy, {
        props: { defaultValue: 40, handleShape: "round" },
        drags: true,
    }),
};
