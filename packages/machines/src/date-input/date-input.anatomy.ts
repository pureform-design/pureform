const toKebab = (s: string) =>
    s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

const KEYS = [
    "root",
    "label",
    "control",
    "segmentGroup",
    "segment",
    "hiddenInput",
    "header",
    "headline",
    "selectedDate",
    "selectedTime",
    "modeToggle",
    "divider",
    "field",
    "container",
    "leadingIcon",
    "prefixText",
    "input",
    "suffixText",
    "trailingIcon",
    "supportingText",
    "actions",
] as const;

export const anatomy = {
    keys: (): string[] => [...KEYS],
};

export const parts = Object.fromEntries(
    KEYS.map((key) => [
        key,
        {
            attrs: {
                "data-scope": "date-input",
                "data-part": toKebab(key),
            },
        },
    ]),
) as Record<
    (typeof KEYS)[number],
    {
        readonly attrs: {
            readonly "data-scope": "date-input";
            readonly "data-part": string;
        };
    }
>;
