// The modal date picker: Root on Zag's dialog machine (the shared dialog parts: the trigger, the
// backdrop drawn by the scrim, the positioner and the surface), and inside it Zag's date picker
// running inline over a draft: the draft starts from the confirmed `value` each time the dialog
// opens, the confirm action commits it (`onValueChange`) and closes, and the cancel action closes
// and drops it. The calendar's parts are the shared ones, each cell a `calendarCell` of its own.

import {
    datePickerBackdropAnatomy,
    datePickerOverlayAnatomy,
} from "@pureform/anatomy";
import type {
    buttonAnatomy,
    PartName,
    TestIdOverride,
} from "@pureform/anatomy";
import {
    DATE_PICKER_CONTENT_PROPS,
    DATE_PICKER_ROOT_PROPS,
    datePickerSelection,
    pickerLocale,
    selectedDateText,
} from "@pureform/binding-core";
import type {
    CalendarInstances,
    DatePickerContentProps,
    DatePickerMode,
    DatePickerPart,
    DatePickerRootOwnProps,
    Unstyled,
} from "@pureform/binding-core";
import {
    animateSize,
    connectDatePickerWeb,
    dateMachineProps,
    dialogPositionerLayout,
    WEB_PORTAL_PROPS,
} from "@pureform/binding-web";
import type {
    DatePickerWebApi,
    ElementSize,
    WebPortalProps,
} from "@pureform/binding-web";
import {
    normalizeSolidProps,
    useMachine as useFsmMachine,
} from "@pureform/fsm-solid-web";
import * as datePicker from "@pureform/machines/date-picker";
import type { JSX, ValidComponent } from "@solidjs/web";
import {
    type Accessor,
    createEffect,
    createMemo,
    createSignal,
    createUniqueId,
    For,
    merge,
    omit,
    Show,
    untrack,
} from "solid-js";

import { Button } from "../button";
import { calendarParts, parseDate } from "../calendar-parts";
import type {
    CalendarCellProps,
    CalendarContext,
    CalendarPartProps,
    CalendarStepProps,
    CalendarTableProps,
} from "../calendar-parts";
import { useControllable } from "../controllable";
import { DateInput } from "../date-input";
import { dialogParts } from "../dialog-parts";
import {
    ChevronEndIcon,
    ChevronStartIcon,
    DropDownArrow,
    EditIcon,
} from "../glyphs";
import { IconButton } from "../icon-button";
import { useIcon } from "../icons";
import { createPartContext } from "../part-context";
import { asControl, createSlotProps, plainParts, Present } from "../parts";
import type {
    ComponentScope,
    InnerPropsOf,
    SlotKeyedProps,
    SlotPropsOf,
} from "../parts";
import { pickerAction } from "../picker-actions";
import { Portal } from "../portal";
import type { PartProps } from "../props";
import { useDirection } from "../provider";
import { ReadyMadeTrigger } from "../trigger";

function DatePickerEditIcon(): JSX.Element {
    const icon = useIcon("datePicker", "edit", {
        fallback: () => <EditIcon />,
    });
    return <>{icon()}</>;
}

function DatePickerDropdownIcon(): JSX.Element {
    const icon = useIcon("datePicker", "dropdown", {
        semantic: "dropDown",
        fallback: () => <DropDownArrow />,
    });
    return <>{icon()}</>;
}

function DatePickerPrevIcon(): JSX.Element {
    const icon = useIcon("datePicker", "prev", {
        semantic: "chevronStart",
        fallback: () => <ChevronStartIcon />,
    });
    return <>{icon()}</>;
}

function DatePickerNextIcon(): JSX.Element {
    const icon = useIcon("datePicker", "next", {
        semantic: "chevronEnd",
        fallback: () => <ChevronEndIcon />,
    });
    return <>{icon()}</>;
}

type Anatomy = typeof datePickerOverlayAnatomy;

/** Root's props: the tokens, the dates' props (`value`, `selectionMode`, `locale`, `min`, …), the
 *  dialog's (`open`, `closeOnEscape`, …), `testId` and `unstyled` for every part, `as`, and the
 *  element's own props. */
export interface DatePickerRootProps
    extends
        Omit<PartProps, keyof DatePickerRootOwnProps>,
        DatePickerRootOwnProps {
    /** Another element or component to render instead of `<div>`. */
    readonly as?: ValidComponent | undefined;
}

/** A part's props: the element's own, and the part's `unstyled`. */
export type DatePickerPartProps = CalendarPartProps;

/** A trigger's props: a part's, and `as` to render a component instead of `<button>` (`as={
 *  Button}`), which takes the rest of the props. */
export interface DatePickerTriggerProps extends DatePickerPartProps {
    readonly as?: ValidComponent | undefined;
    readonly [prop: string]: unknown;
}

export type {
    CalendarCellProps as DatePickerCellProps,
    CalendarStepProps as DatePickerStepProps,
    CalendarTableProps as DatePickerTableProps,
};

/** The open picker's day in the tab order. */
const openDay = (): HTMLElement | null =>
    document.querySelector<HTMLElement>(
        '[data-scope="date-picker"][data-pf-part="content"][data-state="open"] [data-scope="calendar-cell"][data-pf-part="trigger"][tabindex="0"]',
    );

const chrome = dialogParts({
    name: "DatePicker",
    anatomy: datePickerOverlayAnatomy,
    backdropAnatomy: datePickerBackdropAnatomy,
    rootProps: DATE_PICKER_ROOT_PROPS,
    selection: (props: DatePickerRootProps) => datePickerSelection(props),
    machineProps: (props: DatePickerRootProps) => ({
        /* oxlint-disable solid/reactivity -- a callback the shared part calls where it tracks, not a component */
        closeOnEscape: props.closeOnEscape,
        closeOnInteractOutside: props.closeOnInteractOutside,
        restoreFocus: props.restoreFocus,
        /* oxlint-enable solid/reactivity */
        // Focus goes to the chosen day (or today), the one in the tab order, as it opens.
        initialFocusEl: openDay,
    }),
    positionerLayout: (present) => dialogPositionerLayout(present),
});

/** What the picker inside the dialog shares with its parts. */
interface PickerContextValue {
    readonly scope: ComponentScope<Anatomy>;
    readonly picker: Accessor<DatePickerWebApi>;
    /** The dates chosen in the calendar, not yet confirmed. */
    readonly draft: Accessor<readonly string[]>;
    readonly setDraft: (next: readonly string[]) => void;
    readonly open: Accessor<boolean>;
    readonly locale: Accessor<string>;
    readonly yearBounds: CalendarContext["yearBounds"];
    readonly confirm: () => void;
    readonly cancel: () => void;
}

const pickerContext = createPartContext<PickerContextValue>("DatePicker");

// Inside the dialog's Root: runs the calendar over the draft.
function Picker(props: {
    readonly root: DatePickerRootProps;
    readonly children?: JSX.Element;
}): JSX.Element {
    const { scope, api: dialog } = chrome.context.use("Root");
    // oxlint-disable-next-line solid/reactivity -- the dialog Root's own props, passed once and never replaced
    const root = props.root;
    const id = createUniqueId();
    const dir = useDirection();
    const value = useControllable<
        "value",
        readonly string[],
        { readonly value: readonly string[] }
    >("DatePicker", "value", root);
    const [own, setOwn] = createSignal<readonly string[]>(
        value.defaultValue ?? [],
    );
    const confirmed = () =>
        value.controlled() ? (value.value() ?? []) : own();
    const [draft, setDraft] = createSignal<readonly string[]>(
        untrack(confirmed),
    );
    const service = useFsmMachine(datePicker.machine, () => ({
        id,
        dir: dir(),
        ...dateMachineProps(root, parseDate),
        inline: true,
        closeOnSelect: false,
        // Finds the focused day inside its content: here, the dialog's.
        ids: {
            content: (dialog().getContentProps() as { id?: string }).id,
        },
        value: draft().filter(Boolean).map(parseDate),
        onValueChange: (details: datePicker.ValueChangeDetails) =>
            setDraft(details.value.map(datePicker.toISO)),
        // Material's picker goes from the years straight back to the days.
        onViewChange: (details: datePicker.ViewChangeDetails) => {
            if (details.view === "month") picker().setView("day");
        },
    }));
    const picker = createMemo(() =>
        connectDatePickerWeb(service, normalizeSolidProps),
    );
    // Each opening starts over from the confirmed dates, on the day view of the first.
    createEffect(
        () => dialog().open,
        (open) => {
            if (!open) return;
            // ok to be untracked here, we're only concerned when open's value actually changes
            const dates = untrack(confirmed);
            const api = untrack(picker);

            setDraft(dates);
            api.setView("day");
            const first = dates.find(Boolean);
            if (first) api.setFocusedValue(parseDate(first));
        },
    );
    const confirm = () => {
        const dates = draft().filter(Boolean);
        if (!value.controlled()) setOwn(dates);
        value.machineProps().onValueChange({ value: dates });
        dialog().setOpen(false);
    };
    return (
        <pickerContext.Provider
            value={{
                scope: scope as unknown as ComponentScope<Anatomy>,
                picker,
                draft,
                setDraft,
                open: () => dialog().open,
                locale: () => pickerLocale(root),
                yearBounds: () => ({ min: root.min, max: root.max }),
                confirm,
                cancel: () => dialog().setOpen(false),
            }}
        >
            {props.children}
            <Show when={root.name}>
                <input
                    type="hidden"
                    name={root.name}
                    value={confirmed().join(",")}
                />
            </Show>
        </pickerContext.Provider>
    );
}

/** The date picker's root, a `<div>` around the trigger and the dialog. The registry doesn't
 *  style it. */
function Root(props: DatePickerRootProps): JSX.Element {
    return (
        <chrome.Root {...props}>
            <Picker root={props}>{props.children}</Picker>
        </chrome.Root>
    );
}

/** The button that opens the dialog. */
const Trigger: (props: DatePickerTriggerProps) => JSX.Element = chrome.Trigger;

/** Dims the page behind the dialog, drawn by the scrim; hidden once it's closed and its exit
 *  animation is over. */
const Backdrop: (props: DatePickerPartProps) => JSX.Element = chrome.Backdrop;

/** Covers the viewport and centers the dialog; hidden once it's closed and its exit animation is
 *  over. The registry doesn't style it. */
const Positioner: (props: DatePickerPartProps) => JSX.Element =
    chrome.Positioner;

/** The picker's surface, the dialog. It stays while its exit animation runs. */
const Content: (props: DatePickerPartProps) => JSX.Element = chrome.Content;

const block = plainParts<Anatomy>(pickerContext.use, "div");
const inline = plainParts<Anatomy>(pickerContext.use, "span");

/** The header: the headline, the selected date, and the mode toggle. */
const Header = block<DatePickerPartProps>("header", "Header");

/** The title, an `<h2>`, which names the dialog. */
const Headline: (props: DatePickerPartProps) => JSX.Element = chrome.part(
    "headline",
    "Headline",
    "h2",
    (api) => api.getTitleProps(),
);

/** The chosen date, or a placeholder. */
const SelectedDate = inline<DatePickerPartProps>(
    "selectedDate",
    "SelectedDate",
);

/** The button that switches to the date input: `as={IconButton}` draws it as one. */
const ModeToggle: (props: DatePickerTriggerProps) => JSX.Element =
    chrome.trigger("modeToggle", "ModeToggle", () => ({ type: "button" }));

/** The line under the header, an `<hr>`. */
function Divider(props: DatePickerPartProps): JSX.Element {
    const { scope } = pickerContext.use("Divider");
    const rest = omit(props, "unstyled");
    return scope.render("divider", {
        element: "hr",
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The row of the view trigger and the previous and next buttons. */
const Controls = block<DatePickerPartProps>("controls", "Controls");

/** The month and year shown, "August 2026". */
const monthAndYear = (locale: string, focused: datePicker.DateValue): string =>
    new Intl.DateTimeFormat(locale, {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
    }).format(new Date(`${datePicker.toISO(focused)}T00:00:00Z`));

/** Switches between the days and the years; shows the month and year shown, and an arrow. */
function ViewTrigger(props: DatePickerTriggerProps): JSX.Element {
    const { scope, picker, locale } = pickerContext.use("ViewTrigger");
    const children = {
        get children() {
            return (
                // oxlint-disable-next-line solid/components-return-once -- a live props getter the part reads, not a component body
                props.children ?? (
                    <>
                        {monthAndYear(locale(), picker().focusedValue)}
                        <DatePickerDropdownIcon />
                    </>
                )
            );
        },
    };
    // A component such as `Button` draws its own label and arrow from props, so slot children
    // replace them: the label, without the arrow, as they replaced the whole content before.
    const content = {
        get label() {
            return props.as
                ? (props.children ??
                      props["label"] ??
                      monthAndYear(locale(), picker().focusedValue))
                : props["label"];
        },
        get secondaryIcon() {
            // oxlint-disable-next-line solid/components-return-once -- a live props getter the part reads, not a component body
            if (!props.as) return props["secondaryIcon"];
            // oxlint-disable-next-line solid/components-return-once -- same getter
            return props.children == null
                ? (props["secondaryIcon"] ?? <DatePickerDropdownIcon />)
                : undefined;
        },
    };
    const merged = merge(
        omit(props, "unstyled", "children", "as"),
        children,
        content,
    );
    return scope.render("viewTrigger", {
        element: "button",
        as: () => props.as,
        machine: () => {
            const api = picker();
            return {
                ...api.getViewTriggerProps({ view: api.view }),
                // Its text, the month and year, names it.
                "aria-label": undefined,
                onClick: () =>
                    picker().setView(picker().view === "day" ? "year" : "day"),
            };
        },
        unstyled: () => props.unstyled,
        props: merged,
    });
}

const calendar = calendarParts((name) => {
    const { scope, picker, yearBounds } = pickerContext.use(name);
    return {
        scope: scope as unknown as CalendarContext["scope"],
        picker,
        yearBounds,
    };
}, "datePicker");

/** The button that shows the previous month (or the previous years). Its chevron flips under
 *  `rtl` unless `mirror={false}`. */
const Prev: (props: CalendarStepProps) => JSX.Element = calendar.Prev;
/** The button that shows the next month (or the next years). */
const Next: (props: CalendarStepProps) => JSX.Element = calendar.Next;
/** The row of weekday labels. */
const Weekdays: (props: DatePickerPartProps) => JSX.Element = calendar.Weekdays;
/** A weekday's label: the narrow one, named by the long one (`aria-label`). */
const Weekday: (props: DatePickerPartProps) => JSX.Element = calendar.Weekday;
/** The grid of the shown month's weeks. The arrow keys move between days, Enter chooses one. */
const Grid: (props: CalendarTableProps) => JSX.Element = calendar.Grid;
/** A week, a row of seven cells. */
const Week: (props: CalendarTableProps) => JSX.Element = calendar.Week;
/** A day (or, with `view`, a year), drawn by the `calendarCell` component. */
const Cell: (props: CalendarCellProps) => JSX.Element = calendar.Cell;
/** The years, in the year view, each a `Cell` with `view="year"`. */
const YearList: (props: CalendarTableProps) => JSX.Element = calendar.YearList;

/** The buttons at the end. */
const Actions = block<DatePickerPartProps>("actions", "Actions");

/** Commits the chosen dates and closes the dialog: `as={Button}` draws it as a button. */
const ConfirmTrigger = pickerAction(
    "ConfirmTrigger",
    (name) => pickerContext.use(name).confirm,
);
/** Closes the dialog and drops the dates chosen since it opened. */
const CancelTrigger = pickerAction(
    "CancelTrigger",
    (name) => pickerContext.use(name).cancel,
);

/** The ready-made date picker's props: Root's, with `class`, `style`, `slotProps` and
 *  `unstyled` keyed by part (the backdrop's too, and `cell` for each calendar cell; a cell, week
 *  or weekday also by copy, `CalendarInstances`), and the trigger's label, the headline, the placeholder, the actions' labels, and the mode
 *  toggle as content. */
export interface DatePickerProps
    extends
        Omit<
            DatePickerRootProps,
            keyof SlotKeyedProps<Anatomy, "backdrop"> | "children"
        >,
        SlotKeyedProps<Anatomy, Extra, CalendarInstances>,
        DatePickerContentProps<JSX.Element>,
        WebPortalProps {
    readonly testId?: TestIdOverride<DatePickerPart>;
    readonly unstyled?: Unstyled<DatePickerPart | "cell", CalendarInstances>;
    /** The Cancel action, drawn as a button. */
    readonly cancelButtonProps?: ButtonInnerProps | undefined;
    /** The OK action, drawn as a button. */
    readonly confirmButtonProps?: ButtonInnerProps | undefined;
}

type ButtonInnerProps = InnerPropsOf<typeof buttonAnatomy>;

type Extra = "backdrop" | "cell";

const READY_MADE_PROPS = [
    "class",
    "style",
    "slotProps",
    "cancelButtonProps",
    "confirmButtonProps",
    ...DATE_PICKER_CONTENT_PROPS,
    ...WEB_PORTAL_PROPS,
] as const;

// Inside Root, so it reads the draft and the view.
function ReadyMadeContent(props: {
    readonly own: DatePickerProps;
    readonly slots: SlotPropsOf<PartName<Anatomy> | Extra, CalendarInstances>;
}): JSX.Element {
    const { picker, draft, setDraft, open, locale, confirm, cancel } =
        pickerContext.use("Root");
    // oxlint-disable-next-line solid/reactivity -- the parent's own props, passed once and never replaced
    const own = props.own;
    // oxlint-disable-next-line solid/reactivity -- the parent's slot props function, passed once and never replaced
    const slots = props.slots;
    const [localMode, setLocalMode] = createSignal<DatePickerMode>(
        untrack(() => own.defaultMode ?? "calendar"),
    );
    createEffect(open, (isOpen) => {
        if (isOpen && own.mode === undefined) {
            setLocalMode(own.defaultMode ?? "calendar");
        }
    });
    const currentMode = (): DatePickerMode => own.mode ?? localMode();
    let contentEl: HTMLElement | undefined;
    let lastSize: ElementSize | undefined;
    let lastMode: DatePickerMode | undefined;
    createEffect(
        () => [open(), currentMode()] as const,
        ([isOpen, mode]) => {
            if (!isOpen) {
                lastSize = undefined;
                lastMode = undefined;
                return;
            }
            const prev = lastMode;
            lastMode = mode;
            if (!contentEl) return;
            if (prev !== undefined && prev !== mode) {
                const next = animateSize(contentEl, lastSize);
                if (next) lastSize = next;
                return;
            }
            const rect = contentEl.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
                lastSize = { width: rect.width, height: rect.height };
            }
        },
    );
    const canToggle = () =>
        Boolean(
            own.allowModeToggle ||
            own.onModeToggle ||
            own.mode !== undefined ||
            own.onModeChange,
        );
    const handleModeToggle = () => {
        if (contentEl) {
            const rect = contentEl.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
                lastSize = { width: rect.width, height: rect.height };
            }
        }
        if (own.allowModeToggle || own.mode !== undefined || own.onModeChange) {
            const next: DatePickerMode =
                currentMode() === "calendar" ? "input" : "calendar";
            if (own.mode === undefined) setLocalMode(next);
            own.onModeChange?.({ mode: next });
        }
        own.onModeToggle?.();
    };
    const isMultiMonth = () =>
        currentMode() === "calendar" && (own.numOfMonths ?? 1) > 1;
    const contentSlot = slots("content");
    return (
        <Content
            {...contentSlot}
            ref={(el: HTMLElement) => {
                contentEl = el;
                const userRef = contentSlot.ref as
                    | ((node: HTMLElement) => void)
                    | undefined;
                userRef?.(el);
                const rect = el.getBoundingClientRect();
                if (rect.width > 0 && rect.height > 0) {
                    lastSize = { width: rect.width, height: rect.height };
                }
            }}
            aria-label={
                currentMode() === "input"
                    ? typeof own.headline === "string"
                        ? own.headline
                        : "Enter date"
                    : undefined
            }
            style={
                isMultiMonth()
                    ? {
                          ...(contentSlot.style as object),
                          width: "auto",
                          "max-width": "none",
                      }
                    : contentSlot.style
            }
        >
            <Show
                when={currentMode() === "calendar"}
                fallback={
                    <DateInput
                        value={draft()}
                        onValueChange={(details) => {
                            setDraft(details.value);
                            const first = details.value.find(Boolean);
                            if (first) {
                                try {
                                    picker().setFocusedValue(parseDate(first));
                                } catch {
                                    // Ignore incomplete input.
                                }
                            }
                        }}
                        locale={locale()}
                        selectionMode={own.selectionMode}
                        min={own.min}
                        max={own.max}
                        isDateUnavailable={own.isDateUnavailable}
                        disabled={own.disabled}
                        readOnly={own.readOnly}
                        required={own.required}
                        invalid={own.invalid}
                        headline={own.headline ?? "Enter date"}
                        placeholder={own.placeholder}
                        cancelLabel={own.cancelLabel}
                        confirmLabel={own.confirmLabel}
                        cancelButtonProps={own.cancelButtonProps}
                        confirmButtonProps={own.confirmButtonProps}
                        onCancel={cancel}
                        onConfirm={confirm}
                        onModeToggle={
                            canToggle() ? handleModeToggle : undefined
                        }
                        modeToggleLabel={
                            own.modeToggleLabel ?? "Switch to calendar"
                        }
                        style={{
                            root: {
                                width: "100%",
                                background: "transparent",
                                "box-shadow": "none",
                                "border-radius": "0",
                            },
                        }}
                    />
                }
            >
                <Header {...slots("header")}>
                    <Headline {...slots("headline")}>
                        <Present value={own.headline} fallback="Select date" />
                    </Headline>
                    <SelectedDate {...slots("selectedDate")}>
                        {selectedDateText(draft(), locale()) ?? (
                            <Present
                                value={own.placeholder}
                                fallback="Selected date"
                            />
                        )}
                    </SelectedDate>
                    <Show when={canToggle()}>
                        <ModeToggle
                            icon={<DatePickerEditIcon />}
                            aria-label={
                                own.modeToggleLabel ?? "Switch to text input"
                            }
                            onClick={handleModeToggle}
                            {...asControl(slots("modeToggle"), IconButton)}
                        />
                    </Show>
                </Header>
                <Divider {...slots("divider")} />
                <Controls {...slots("controls")}>
                    <ViewTrigger
                        variant="text"
                        label={monthAndYear(
                            locale(),
                            picker().visibleRange.start,
                        )}
                        secondaryIcon={<DatePickerDropdownIcon />}
                        {...asControl(
                            {
                                ...slots("viewTrigger"),
                                style: {
                                    "margin-inline-end": "auto",
                                    ...(slots("viewTrigger").style as object),
                                },
                            },
                            Button,
                        )}
                    />
                    <Show when={picker().view === "day"}>
                        <Prev
                            icon={<DatePickerPrevIcon />}
                            {...asControl(slots("prev"), IconButton)}
                        />
                        <Next
                            icon={<DatePickerNextIcon />}
                            {...asControl(slots("next"), IconButton)}
                        />
                    </Show>
                </Controls>
                <Show
                    when={picker().view === "day"}
                    fallback={
                        <YearList {...slots("yearList")}>
                            <calendar.YearCells slots={slots} />
                        </YearList>
                    }
                >
                    <Show
                        when={(own.numOfMonths ?? 1) > 1}
                        fallback={<calendar.DayCalendar slots={slots} />}
                    >
                        <div
                            style={{
                                display: "flex",
                                gap: "16px",
                                "align-items": "flex-start",
                            }}
                        >
                            <For
                                each={Array.from(
                                    { length: own.numOfMonths ?? 1 },
                                    (_, i) => i,
                                )}
                                keyed={false}
                            >
                                {(offset) => (
                                    <div>
                                        <div
                                            style={{
                                                "text-align": "center",
                                                "font-weight": 500,
                                                "font-size": "0.875rem",
                                                "padding-block": "4px",
                                            }}
                                        >
                                            {
                                                picker().getOffset({
                                                    months: offset(),
                                                }).visibleRangeText.formatted
                                            }
                                        </div>
                                        <calendar.DayCalendar
                                            offset={offset()}
                                            slots={slots}
                                        />
                                    </div>
                                )}
                            </For>
                        </div>
                    </Show>
                </Show>
                <Actions {...slots("actions")}>
                    <CancelTrigger
                        {...own.cancelButtonProps}
                        as={Button}
                        variant="text"
                        label={
                            <Present
                                value={own.cancelLabel}
                                fallback="Cancel"
                            />
                        }
                    />
                    <ConfirmTrigger
                        {...own.confirmButtonProps}
                        as={Button}
                        variant="text"
                        label={
                            <Present value={own.confirmLabel} fallback="OK" />
                        }
                    />
                </Actions>
            </Show>
        </Content>
    );
}

/** The ready-made date picker: the trigger, drawn as a button, when given a label, the backdrop,
 *  and the dialog with the header, the calendar (the days, or the years), and Cancel and OK. */
function ReadyMade(props: DatePickerProps): JSX.Element {
    const slots = createSlotProps<Anatomy, Extra, CalendarInstances>(props);
    const backdrop = slots("backdrop");
    const own = omit(props, ...READY_MADE_PROPS) as DatePickerRootProps;
    return (
        <Root {...own} {...(slots("root") as object)}>
            <ReadyMadeTrigger
                trigger={props.trigger}
                slot={slots("trigger")}
                part={Trigger}
            />
            <Portal
                disabled={props.portalled === false}
                container={props.portalContainer}
            >
                <Backdrop {...backdrop} />
                <Positioner {...slots("positioner")}>
                    <ReadyMadeContent own={props} slots={slots} />
                </Positioner>
            </Portal>
        </Root>
    );
}

/** Material's modal date picker. Use it ready-made, `<DatePicker trigger="Pick a date"
 *  onValueChange={…} />`, or compose its parts under `DatePicker.Root`: `Trigger`, `Backdrop`,
 *  then `Positioner` holding `Content`, which holds `Header` (`Headline`, `SelectedDate`,
 *  `ModeToggle`), `Divider`, `Controls` (`ViewTrigger`, `Prev`, `Next`), `Weekdays` of `Weekday`s
 *  and `Grid` of `Week`s of `Cell`s (or `YearList` of year `Cell`s), and `Actions` (with
 *  `CancelTrigger` and `ConfirmTrigger`). */
export const DatePicker = Object.assign(ReadyMade, {
    Root,
    Trigger,
    Backdrop,
    Positioner,
    Content,
    Header,
    Headline,
    SelectedDate,
    ModeToggle,
    Divider,
    Controls,
    ViewTrigger,
    Prev,
    Next,
    Weekdays,
    Weekday,
    Grid,
    Week,
    Cell,
    YearList,
    Actions,
    CancelTrigger,
    ConfirmTrigger,
});
