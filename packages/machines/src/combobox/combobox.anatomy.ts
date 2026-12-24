const toKebab = (s: string) =>
    s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

const COMBOBOX_KEYS = [
    "root",
    "label",
    "control",
    "input",
    "trigger",
    "clearTrigger",
    "positioner",
    "content",
    "list",
    "item",
    "itemText",
    "itemIndicator",
    "itemGroup",
    "itemGroupLabel",
    "container",
    "leadingIcon",
    "prefixText",
    "suffixText",
    "trailingIcon",
    "supportingText",
] as const;

// Pureform's combobox parts, including the preset's names for what the autocomplete draws:
// `control` is the field's `container`, and `trigger` the arrow (`trailingIcon`).
export const anatomy = {
    keys: (): string[] => [...COMBOBOX_KEYS],
};

export const parts = Object.fromEntries(
    COMBOBOX_KEYS.map((key) => [
        key,
        {
            attrs: {
                "data-scope": "combobox",
                "data-part": toKebab(key),
            },
        },
    ]),
) as Record<
    (typeof COMBOBOX_KEYS)[number],
    {
        readonly attrs: {
            readonly "data-scope": "combobox";
            readonly "data-part": string;
        };
    }
>;

const SEARCH_VIEW_KEYS = [
    "root",
    "trigger",
    "header",
    "leading",
    "input",
    "trailing",
    "divider",
    "content",
] as const;

// The search view: dialog around combobox. The dialog's content is the view's `root`, and the
// combobox's input its `input` and its list its `content`; the header, the leading and trailing
// icons, and the divider are drawn only. The external trigger has its own sizing slot, even
// though the dialog machine handles its behavior.
export const searchViewAnatomy = {
    keys: (): string[] => [...SEARCH_VIEW_KEYS],
};
