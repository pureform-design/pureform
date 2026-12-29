// A fake registry for the specs: button and checkbox classes that name the selection, so a test can
// read what the factory was given, plus a lazy chip whose loader the test controls.

import type { ComponentShape, Selection } from "@pureform/styling";
import { createWebRegistry, withTokenStyle } from "@pureform/styling-web";
import type { ClassFactory } from "@pureform/styling-web";

export type ButtonShape = {
    variants: { variant: "filled" | "text"; size: "small" | "large" };
    slots: "root" | "label" | "icon" | "touchTarget";
    tokens: "radius";
};

export type ChipShape = {
    variants: { variant: "assist" | "filter" };
    slots: "root" | "label";
    lazy: true;
} & ComponentShape;

const vars = { radius: "--pf-button-radius" } as const;

export const button: ClassFactory<ButtonShape> = (s) =>
    withTokenStyle(
        {
            root: {
                class: `button button--${String(s.variant ?? "filled")} button--${String(s.size ?? "small")}`,
            },
            label: { class: "button__label" },
            icon: { class: "button__icon" },
            touchTarget: { class: "button__touch-target" },
        },
        s.tokens,
        vars,
    );

export type CheckboxShape = {
    variants: { color: "primary" | "error" };
    slots:
        | "root"
        | "touchTarget"
        | "input"
        | "box"
        | "checkIcon"
        | "indeterminateIcon";
    tokens: "boxSize";
};

export const checkbox: ClassFactory<CheckboxShape> = (s) =>
    withTokenStyle(
        {
            root: {
                class: `checkbox checkbox--${String(s.color ?? "primary")}`,
            },
            touchTarget: { class: "checkbox__touch-target" },
            input: { class: "checkbox__input" },
            box: { class: "checkbox__box" },
            checkIcon: { class: "checkbox__check-icon" },
            indeterminateIcon: { class: "checkbox__indeterminate-icon" },
        },
        s.tokens,
        { boxSize: "--pf-checkbox-box-size" },
    );

export const chip: ClassFactory<ChipShape> = (s) => ({
    root: {
        class: `chip chip--${typeof s.variant === "string" ? s.variant : "assist"}`,
    },
    label: { class: "chip__label" },
});

/** A loader the test resolves by hand, counting its calls. */
export const deferredLoader = () => {
    let resolve!: (module: { chip: typeof chip }) => void;
    const promise = new Promise<{ chip: typeof chip }>((r) => {
        resolve = r;
    });
    const loader = { calls: 0, resolve: () => resolve({ chip }) };
    return {
        loader,
        lazy: () => {
            loader.calls++;
            return promise;
        },
    };
};

export const fakeRegistry = (lazy: () => Promise<unknown>) =>
    createWebRegistry({ button, checkbox, chip: { lazy } });

/** A static factory whose root class names the component and its selection
 *  (`icon-button icon-button--variant-filled icon-button--toggle-true`), and each other slot
 *  `<component>__<slot>`. */
const named =
    (
        component: string,
        slots: readonly string[],
    ): ClassFactory<ComponentShape> =>
    (s) => {
        const selected = Object.entries(s)
            .filter(
                (entry): entry is [string, string | boolean] =>
                    entry[0] !== "tokens" &&
                    (typeof entry[1] === "string" ||
                        typeof entry[1] === "boolean"),
            )
            .map(([key, value]) => `${component}--${key}-${String(value)}`);
        return Object.fromEntries(
            slots.map((slot) => [
                slot,
                {
                    class:
                        slot === "root"
                            ? [component, ...selected].join(" ")
                            : `${component}__${slot}`,
                },
            ]),
        ) as never;
    };

/** The toggles' fake factories, all static: the switch, radio, chip, icon button, and FAB. */
export const togglesRegistry = () =>
    createWebRegistry({
        switchControl: named("switch", [
            "root",
            "touchTarget",
            "input",
            "track",
            "stateLayer",
            "handle",
            "icon",
        ]),
        radio: named("radio", ["root", "touchTarget", "input", "ring", "dot"]),
        radioGroup: named("radioGroup", ["root", "item", "label"]),
        chip: named("chip", ["root", "icon", "label", "touchTarget"]),
        iconButton: named("icon-button", [
            "root",
            "touchTarget",
            "container",
            "icon",
            "outline",
        ]),
        fab: named("fab", [
            "root",
            "touchTarget",
            "container",
            "icon",
            "label",
        ]),
    });

const FIELD_SLOTS = [
    "root",
    "container",
    "leadingIcon",
    "prefixText",
    "input",
    "suffixText",
    "label",
    "trailingIcon",
    "supportingText",
    "counter",
] as const;

/** The text inputs' fake factories, all static: the text field, text area, select, tags input and its input chips, and the menu
 *  the select draws its list with. */
export const textInputsRegistry = () =>
    createWebRegistry({
        textField: named("text-field", FIELD_SLOTS),
        textArea: named("text-area", FIELD_SLOTS),
        select: named("select", FIELD_SLOTS),
        autocomplete: named("autocomplete", FIELD_SLOTS),
        tagsInput: named("tags-input", FIELD_SLOTS),
        numberField: named("number-field", [
            "root",
            "container",
            "leadingIcon",
            "prefixText",
            "input",
            "suffixText",
            "label",
            "control",
            "decrementTrigger",
            "incrementTrigger",
            "supportingText",
        ]),
        codeField: named("code-field", [
            "root",
            "label",
            "control",
            "input",
            "supportingText",
        ]),
        inputChip: named("input-chip", [
            "root",
            "avatar",
            "icon",
            "label",
            "remove",
            "touchTarget",
        ]),
        separator: named("separator", ["root"]),
        menu: named("menu", [
            "root",
            "itemGroup",
            "itemGroupLabel",
            "item",
            "itemLeading",
            "itemContent",
            "itemLabel",
            "itemSupportingText",
            "itemTrailing",
            "itemTrailingText",
        ]),
    });

/** The overlays' fake factories, all static: the menu, tooltip, dialog, scrim, and snackbar, and
 *  the button their ready-made triggers draw. */
export const overlaysRegistry = () =>
    createWebRegistry({
        separator: named("separator", ["root"]),
        menu: named("menu", [
            "root",
            "item",
            "itemGroup",
            "itemGroupLabel",
            "itemLeading",
            "itemContent",
            "itemLabel",
            "itemSupportingText",
            "itemTrailing",
            "itemTrailingText",
        ]),
        splitButton: named("split-button", [
            "root",
            "leadingButton",
            "trailingButton",
            "trailingIcon",
        ]),
        fabMenu: named("fab-menu", [
            "root",
            "list",
            "item",
            "itemIcon",
            "itemLabel",
            "closeTrigger",
        ]),
        tooltip: named("tooltip", ["root", "caret", "supportingText"]),
        richTooltip: named("richTooltip", [
            "root",
            "caret",
            "subhead",
            "supportingText",
            "actions",
        ]),
        popover: named("popover", [
            "root",
            "caret",
            "title",
            "body",
            "actions",
        ]),
        dialog: named("dialog", [
            "root",
            "icon",
            "headline",
            "body",
            "actions",
        ]),
        fullscreenDialog: named("fullscreen-dialog", [
            "root",
            "header",
            "closeTrigger",
            "headline",
            "confirmAction",
            "body",
        ]),
        bottomSheet: named("bottom-sheet", ["root", "dragHandle", "content"]),
        sideSheet: named("side-sheet", [
            "root",
            "header",
            "backButton",
            "headline",
            "closeTrigger",
            "content",
            "actions",
        ]),
        dragHandle: named("drag-handle", ["root", "handle"]),
        iconButton: named("icon-button", [
            "root",
            "touchTarget",
            "container",
            "icon",
            "outline",
        ]),
        scrim: named("scrim", ["root"]),
        searchView: named("search-view", [
            "root",
            "header",
            "leading",
            "input",
            "trailing",
            "divider",
            "content",
        ]),
        searchBar: named("search-bar", [
            "root",
            "leading",
            "input",
            "trailing",
        ]),
        snackbar: named("snackbar", [
            "root",
            "supportingText",
            "actions",
            "action",
            "close",
        ]),
        toast: named("toast", [
            "group",
            "root",
            "icon",
            "title",
            "description",
            "actionTrigger",
            "closeTrigger",
        ]),
        button: named("button", ["root", "touchTarget", "icon", "label"]),
    });

const NAV_SLOTS = [
    "root",
    "item",
    "indicator",
    "activeIndicator",
    "icon",
    "label",
] as const;

/** Navigation and lists' fake factories, all static: the tabs, navigation bar and rail, and list
 *  item. */
export const navigationRegistry = () =>
    createWebRegistry({
        tabs: named("tabs", [
            "root",
            "tab",
            "tabContent",
            "icon",
            "label",
            "indicator",
        ]),
        navigationBar: named("navigation-bar", NAV_SLOTS),
        navigationRail: named("navigation-rail", [
            ...NAV_SLOTS,
            "header",
            "sectionLabel",
        ]),
        badge: named("badge", ["root"]),
        separator: named("separator", ["root"]),
        list: tokened("list", ["root", "item", "subheader"], {
            paddingBlock: "--padding-block",
        }),
        scrim: named("scrim", ["root"]),
        fadeThrough: named("fade-through", ["root", "page"]),
        horizontalSharedAxis: named("horizontal-shared-axis", [
            "root",
            "page",
            "scrim",
        ]),
        listItem: tokened(
            "list-item",
            [
                "root",
                "leading",
                "content",
                "overline",
                "headline",
                "supportingText",
                "trailing",
                "trailingText",
                "indicator",
                "region",
                "frame",
                "action",
            ],
            { height: "--height" },
        ),
    });

/** A fake factory like `named`'s that also writes some tokens to Root, by `vars`. */
const tokened =
    (
        component: string,
        slots: readonly string[],
        vars: Readonly<Record<string, `--${string}`>>,
    ): ClassFactory<ComponentShape> =>
    (s) =>
        withTokenStyle(
            named(component, slots)(s) as never,
            s.tokens as never,
            vars,
        ) as never;

/** A fake factory like `named`'s that also writes the `value` token to Root as `--value`. */
const valued =
    (
        component: string,
        slots: readonly string[],
    ): ClassFactory<ComponentShape> =>
    (s) =>
        withTokenStyle(named(component, slots)(s) as never, s.tokens as never, {
            value: "--value",
        }) as never;

/** The file upload's fake factories, all static: the file upload, and the button, list item, icon
 *  button and linear progress it draws its trigger and files with. */
export const fileUploadRegistry = () =>
    createWebRegistry({
        fileUpload: named("file-upload", [
            "root",
            "label",
            "dropzone",
            "icon",
            "headline",
            "supportingText",
            "itemGroup",
            "item",
            "error",
        ]),
        button: named("button", [
            "root",
            "touchTarget",
            "icon",
            "label",
            "secondaryIcon",
        ]),
        iconButton: named("icon-button", [
            "root",
            "touchTarget",
            "container",
            "icon",
            "outline",
        ]),
        listItem: named("list-item", [
            "root",
            "leading",
            "content",
            "overline",
            "headline",
            "supportingText",
            "trailing",
            "trailingText",
            "indicator",
            "region",
            "frame",
            "action",
        ]),
        linearProgress: valued("linear-progress", [
            "root",
            "track",
            "indicator",
            "stopIndicator",
        ]),
    });

/** The display components' fake factories, all static: the progress indicators and slider (with
 *  their `value` token), card, search bar, ripple, and the single-part components. */
export const displayRegistry = () =>
    createWebRegistry({
        checkbox,
        linearProgress: valued("linear-progress", [
            "root",
            "track",
            "indicator",
            "stopIndicator",
        ]),
        circularProgress: valued("circular-progress", [
            "root",
            "track",
            "trackEndHalf",
            "trackEndArc",
            "trackStartHalf",
            "trackStartArc",
            "endHalf",
            "endArc",
            "startHalf",
            "startArc",
            "trackTailCap",
            "trackHeadCap",
            "tailCap",
            "headCap",
        ]),
        loadingIndicator: named("loading-indicator", [
            "root",
            "container",
            "indicator",
        ]),
        skeleton: named("skeleton", [
            "root",
            "placeholder",
            "shimmer",
            "content",
        ]),
        slider: ((s: Selection<ComponentShape>) =>
            withTokenStyle(
                named("slider", [
                    "root",
                    "startTrack",
                    "track",
                    "activeTrack",
                    "markerGroup",
                    "marker",
                    "stateLayer",
                    "insetIcon",
                    "handle",
                    "valueIndicator",
                    "input",
                ])(s) as never,
                s.tokens as never,
                {
                    value: "--value",
                    activeStart: "--activeStart",
                    activeEnd: "--activeEnd",
                    stopActive: "--stopActive",
                },
            )) as never,
        accordion: named("accordion", [
            "root",
            "item",
            "trigger",
            "leading",
            "text",
            "title",
            "description",
            "indicator",
            "content",
        ]),
        tree: named("tree", [
            "root",
            "label",
            "tree",
            "branch",
            "node",
            "leading",
            "content",
            "text",
            "supportingText",
            "trailing",
            "indicator",
            "group",
        ]),
        horizontalSharedAxis: named("horizontal-shared-axis", [
            "root",
            "page",
            "scrim",
        ]),
        stepper: named("stepper", [
            "root",
            "list",
            "item",
            "trigger",
            "indicator",
            "label",
            "caption",
            "separator",
            "content",
        ]),
        carousel: named("carousel", [
            "root",
            "itemGroup",
            "item",
            "mask",
            "content",
        ]),
        gridList: named("grid-list", [
            "root",
            "tile",
            "content",
            "media",
            "header",
            "footer",
            "headline",
            "subhead",
        ]),
        card: named("card", [
            "root",
            "touchTarget",
            "actionArea",
            "media",
            "header",
            "avatar",
            "badge",
            "headerText",
            "headline",
            "subhead",
            "headerAction",
            "content",
            "supportingText",
            "actions",
            "footer",
        ]),
        dataTable: named("data-table", [
            "root",
            "header",
            "body",
            "footer",
            "headerRow",
            "row",
            "alternateRow",
            "footerRow",
            "headerCell",
            "cell",
            "footerCell",
            "selectionCell",
            "sortHeader",
            "sortLabel",
            "sortIndicator",
        ]),
        timePicker: named("time-picker", [
            "root",
            "headline",
            "body",
            "hourSelector",
            "separator",
            "minuteSelector",
            "scrollItem",
            "periodSelector",
            "period",
            "dial",
            "dialTrack",
            "dialHandle",
            "dialCenter",
            "dialLabel",
            "actions",
        ]),
        timeInput: named("time-input", [
            "root",
            "headline",
            "body",
            "hourField",
            "minuteField",
            "input",
            "fieldLabel",
            "separator",
            "periodSelector",
            "period",
            "actions",
        ]),
        appBar: named("app-bar", [
            "root",
            "leading",
            "content",
            "headline",
            "subtitle",
            "trailing",
        ]),
        searchBar: named("search-bar", [
            "root",
            "leading",
            "input",
            "trailing",
        ]),
        ripple: named("ripple", ["root", "ripple"]),
        avatar: named("avatar", ["root", "image", "fallback"]),
        splitter: named("splitter", [
            "root",
            "panel",
            "resizeTrigger",
            "resizeTriggerIndicator",
        ]),
        badge: named("badge", ["root"]),
        media: named("media", ["root"]),
        separator: named("separator", ["root"]),
        scrim: named("scrim", ["root"]),
        supportingText: named("supporting-text", ["root"]),
        field: named("field", ["root"]),
        label: named("label", ["root", "requiredIndicator"]),
        input: named("input", ["root"]),
        plainTextarea: named("plain-textarea", ["root"]),
        description: named("description", ["root"]),
        errorText: named("error-text", ["root"]),
        text: named("text", ["root"]),
        icon: named("icon", ["root"]),
        touchTarget: named("touch-target", ["root"]),
    });

/** The button group's fake factories: the group, and the buttons and icon buttons in it. */
export const buttonGroupRegistry = () =>
    createWebRegistry({
        buttonGroup: named("button-group", ["root"]),
        button: named("button", [
            "root",
            "label",
            "icon",
            "secondaryIcon",
            "touchTarget",
        ]),
        iconButton: named("icon-button", [
            "root",
            "touchTarget",
            "container",
            "icon",
            "outline",
        ]),
    });

/** The toolbar's fake factories: the bar, its icon buttons and buttons, and the overflow menu. */
export const toolbarRegistry = () =>
    createWebRegistry({
        toolbar: named("toolbar", ["root"]),
        separator: named("separator", ["root"]),
        button: named("button", [
            "root",
            "label",
            "icon",
            "secondaryIcon",
            "touchTarget",
        ]),
        // Writes the accent token to Root as `--accent`, for the unstyled vibrant toolbar's spec.
        iconButton: ((s) =>
            withTokenStyle(
                named("icon-button", [
                    "root",
                    "touchTarget",
                    "container",
                    "icon",
                    "outline",
                ])(s) as never,
                s.tokens as never,
                { accent: "--accent" },
            )) as ClassFactory<ComponentShape>,
        menu: named("menu", [
            "root",
            "itemGroup",
            "itemGroupLabel",
            "item",
            "itemLeading",
            "itemContent",
            "itemLabel",
            "itemSupportingText",
            "itemTrailing",
            "itemTrailingText",
        ]),
    });

/** An icon button whose factory writes its `accent` token to Root as `--accent`, for the
 *  `ProvidedTokens` specs. */
export const providedTokensRegistry = () =>
    createWebRegistry({
        iconButton: ((s) =>
            withTokenStyle(
                named("icon-button", [
                    "root",
                    "touchTarget",
                    "container",
                    "icon",
                    "outline",
                ])(s) as never,
                s.tokens as never,
                { accent: "--accent" },
            )) as ClassFactory<ComponentShape>,
    });

/** The date pickers' fake factories, all static: the modal and docked date pickers, the date
 *  input, the calendar cell, and the scrim, button and icon button they draw with. */
export const datePickersRegistry = () =>
    createWebRegistry({
        datePicker: named("date-picker", [
            "root",
            "header",
            "headline",
            "selectedDate",
            "modeToggle",
            "divider",
            "controls",
            "viewTrigger",
            "prev",
            "next",
            "weekdays",
            "weekday",
            "grid",
            "week",
            "yearList",
            "actions",
        ]),
        dockedDatePicker: named("docked-date-picker", [
            ...FIELD_SLOTS,
            "content",
            "controls",
            "prev",
            "monthButton",
            "next",
            "yearButton",
            "weekdays",
            "weekday",
            "grid",
            "week",
            "monthList",
            "yearList",
            "actions",
        ]),
        dateInput: named("date-input", [
            "root",
            "header",
            "headline",
            "selectedDate",
            "modeToggle",
            "divider",
            "field",
            "container",
            "leadingIcon",
            "prefixText",
            "input",
            "suffixText",
            "label",
            "trailingIcon",
            "supportingText",
            "segment",
            "actions",
        ]),
        calendarCell: named("calendar-cell", ["root", "trigger"]),
        scrim: named("scrim", ["root"]),
        button: named("button", ["root", "touchTarget", "icon", "label"]),
        iconButton: named("icon-button", [
            "root",
            "touchTarget",
            "container",
            "icon",
            "outline",
        ]),
    });

/** The paginator's fake factories: the row, its icon-button triggers, and the select with its
 *  menu. */
export const paginatorRegistry = () =>
    createWebRegistry({
        paginator: named("paginator", [
            "root",
            "pageSize",
            "pageSizeLabel",
            "pageSizeSelect",
            "rangeLabel",
            "actions",
            "firstTrigger",
            "prevTrigger",
            "nextTrigger",
            "lastTrigger",
        ]),
        iconButton: named("icon-button", [
            "root",
            "touchTarget",
            "container",
            "icon",
            "outline",
        ]),
        select: named("select", FIELD_SLOTS),
        menu: named("menu", [
            "root",
            "itemGroup",
            "itemGroupLabel",
            "item",
            "itemLabel",
        ]),
    });

/** The chip set's fake factories: the set, and the chips in it. */
export const chipSetRegistry = () =>
    createWebRegistry({
        chipSet: named("chip-set", ["root"]),
        chip: named("chip", [
            "root",
            "icon",
            "label",
            "trailingIcon",
            "touchTarget",
        ]),
    });

/** The color picker's fake factories: the picker, the text field its hex field is, and the icon
 *  button its eye dropper is. */
export const colorPickerRegistry = () =>
    createWebRegistry({
        colorPicker: named("colorPicker", [
            "root",
            "label",
            "content",
            "area",
            "areaBackground",
            "areaThumb",
            "channelSlider",
            "transparencyGrid",
            "channelSliderTrack",
            "channelSliderThumb",
            "control",
            "valueSwatch",
            "swatchGroup",
            "swatchTrigger",
            "swatch",
        ]),
        textField: named("text-field", FIELD_SLOTS),
        iconButton: named("icon-button", [
            "root",
            "touchTarget",
            "container",
            "icon",
            "outline",
        ]),
        ripple: named("ripple", ["root", "ripple"]),
    });

/** The rating's fake factory: its parts, with the root's selected variants in its class. */
export const ratingRegistry = () =>
    createWebRegistry({
        rating: named("rating", [
            "root",
            "label",
            "control",
            "item",
            "icon",
            "fill",
            "halfFill",
        ]),
    });

/** The native select's fake factory: its parts, and the plain field's pieces around it. */
export const nativeSelectRegistry = () =>
    createWebRegistry({
        nativeSelect: named("nativeSelect", [
            "root",
            "select",
            "icon",
            "group",
            "option",
        ]),
        field: named("field", ["root"]),
        label: named("label", ["root", "requiredIndicator"]),
        description: named("description", ["root"]),
        errorText: named("error-text", ["root"]),
    });
