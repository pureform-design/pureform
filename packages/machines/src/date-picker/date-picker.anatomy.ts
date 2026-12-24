const toKebab = (s: string) =>
    s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

const makeAnatomy = <const T extends readonly string[]>(
    scope: string,
    keys: T,
) => ({
    keys: (): string[] => [...keys],
    parts: Object.fromEntries(
        keys.map((key) => [
            key,
            {
                attrs: {
                    "data-scope": scope,
                    "data-part": toKebab(key),
                },
            },
        ]),
    ) as Record<
        T[number],
        {
            readonly attrs: {
                readonly "data-scope": string;
                readonly "data-part": string;
            };
        }
    >,
});

const ZAG_KEYS = [
    "clearTrigger",
    "content",
    "control",
    "input",
    "label",
    "monthSelect",
    "nextTrigger",
    "positioner",
    "presetTrigger",
    "prevTrigger",
    "rangeText",
    "root",
    "table",
    "tableBody",
    "tableCell",
    "tableCellTrigger",
    "tableHead",
    "tableHeader",
    "tableRow",
    "trigger",
    "view",
    "viewControl",
    "viewTrigger",
    "yearSelect",
] as const;

const CALENDAR_KEYS = [
    "controls",
    "prev",
    "next",
    "weekdays",
    "weekday",
    "grid",
    "week",
    "yearList",
    "actions",
] as const;

const MAIN_KEYS = [
    ...ZAG_KEYS,
    "header",
    "headline",
    "selectedDate",
    "modeToggle",
    "divider",
    ...CALENDAR_KEYS,
] as const;

const DOCKED_KEYS = [
    ...ZAG_KEYS,
    "container",
    "leadingIcon",
    "prefixText",
    "suffixText",
    "trailingIcon",
    "supportingText",
    "monthButton",
    "yearButton",
    "monthList",
    ...CALENDAR_KEYS,
] as const;

const CELL_KEYS = ["root", "trigger"] as const;

const main = makeAnatomy("date-picker", MAIN_KEYS);
const docked = makeAnatomy("date-picker", DOCKED_KEYS);
const cell = makeAnatomy("calendarCell", CELL_KEYS);

export const anatomy = { keys: main.keys };
export const parts = main.parts;
export const dockedAnatomy = { keys: docked.keys };
export const cellAnatomy = { keys: cell.keys };
