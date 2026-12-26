// The selection list: a listbox whose options are list items. Its `value` is the selected
// options' values (`aria-selected`), which a click on an option replaces (single selection, the
// default), or in multiple mode adds to. The list takes focus, and the keyboard highlights an option, which shows as hovered.

import { listItemAnatomy, testIds } from "@pureform/anatomy";

import type { ActOptions, ComponentCase } from "../types";
import { byTestId, itemSources } from "../types";
import { userEvent } from "../user-event";

const ITEMS = [
    { value: "inbox", headline: "Inbox", leading: "✉" },
    { value: "starred", headline: "Starred", leading: "★" },
    { value: "sent", headline: "Sent", leading: "➤" },
];

const list = (host: HTMLElement) => byTestId(host, testIds.list.root);

const options = (host: HTMLElement) => [
    ...host.querySelectorAll<HTMLElement>(
        `[data-testid="${testIds.listItem.root}"]`,
    ),
];

/** The selected options' values, from `aria-selected`, which every option has. */
const read = (host: HTMLElement): string[] =>
    options(host).flatMap((option, index) => {
        const selected = option.getAttribute("aria-selected");
        if (selected !== "true" && selected !== "false") {
            throw new Error(`aria-selected is ${String(selected)}`);
        }
        return selected === "true" ? [ITEMS[index]!.value] : [];
    });

export const selectionList: ComponentCase = {
    component: "SelectionList",
    props: { "aria-label": "Folders", items: ITEMS },
    root: testIds.list.root,
    examples: {
        multiple: {
            selectionMode: "multiple",
            defaultValue: ["inbox", "sent"],
        },
        single: { defaultValue: ["starred"] },
        "segmented, secondary color": {
            variant: "segmented",
            selectedColor: "secondary",
            defaultValue: ["starred"],
        },
        disabled: { disabled: true },
    },
    state: {
        prop: "value",
        from: ["inbox"],
        to: ["starred"],
        act: async (host: HTMLElement, options_: ActOptions = {}) => {
            await userEvent.click(options(host)[1]!, options_);
        },
        read,
    },
    keyboard: {
        focusable: list,
        keys: [],
    },
    // Focus on the list highlights the first option, which shows as hovered.
    indication: itemSources(listItemAnatomy, ITEMS, {
        focus: async (host) => {
            list(host).focus();
        },
    }),
};
