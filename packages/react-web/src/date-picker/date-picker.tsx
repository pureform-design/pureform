// The modal date picker: Root on Zag's dialog machine (the shared dialog parts: the trigger, the
// backdrop drawn by the scrim, the positioner and the surface), and inside it Zag's date picker
// running inline over a draft. The draft starts from the confirmed value each time the dialog
// opens; the confirm action commits it and closes, the cancel action closes and drops it. Each
// day and year is its own `calendarCell`. The ready-made DatePicker draws the header, the
// controls, the weekday row over the grid (or the year list) and the actions.

import {
    datePickerBackdropAnatomy,
    datePickerOverlayAnatomy,
} from "@pureform/anatomy";
import type {
    buttonAnatomy,
    ComponentAnatomy,
    TestIdOverride,
} from "@pureform/anatomy";
import {
    DATE_PICKER_ROOT_PROPS,
    datePickerSelection,
    isPresent,
    pickerLocale,
    pickerWeekStart,
    selectedDateText,
    todayIso,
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
} from "@pureform/binding-web";
import type {
    DialogWebApi,
    ElementSize,
    WebPortalProps,
} from "@pureform/binding-web";
import {
    normalizeReactProps,
    useMachine as useFsmMachine,
} from "@pureform/fsm-react-web";
import * as datePicker from "@pureform/machines/date-picker";
import {
    type ElementType,
    type ReactNode,
    useEffect,
    useId,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from "react";

import { Button } from "../button";
import { calendarParts, parseIso } from "../calendar-parts";
import type {
    CalendarCellProps,
    CalendarContext,
    CalendarPartProps,
    CalendarSlots,
    CalendarStepProps,
    CalendarTableProps,
    CalendarWeekdaysProps,
} from "../calendar-parts";
import { useControllable } from "../controllable";
import { DateInput } from "../date-input";
import { dialogParts } from "../dialog-parts";
import type { DialogChromeTriggerProps } from "../dialog-parts";
import {
    ChevronEndIcon,
    ChevronStartIcon,
    DropDownArrow,
    EditIcon,
} from "../glyphs";
import { IconButton } from "../icon-button";
import { useIcon } from "../icons";
import { createPartContext } from "../part-context";
import type { PartContext } from "../part-context";
import { asControl, useSlotProps } from "../parts";
import type { InnerPropsOf, SlotKeyedProps } from "../parts";
import { pickerAction } from "../picker-actions";
import type { PickerActionProps } from "../picker-actions";
import { Portal } from "../portal";
import type { PartProps } from "../props";
import { useDirection } from "../provider";
import { ReadyMadeTrigger } from "../trigger";

function DatePickerEditIcon(): ReactNode {
    return useIcon("datePicker", "edit", { fallback: <EditIcon /> });
}

function DatePickerDropdownIcon(): ReactNode {
    return useIcon("datePicker", "dropdown", {
        semantic: "dropDown",
        fallback: <DropDownArrow />,
    });
}

function DatePickerPrevIcon(): ReactNode {
    return useIcon("datePicker", "prev", {
        semantic: "chevronStart",
        fallback: <ChevronStartIcon />,
    });
}

function DatePickerNextIcon(): ReactNode {
    return useIcon("datePicker", "next", {
        semantic: "chevronEnd",
        fallback: <ChevronEndIcon />,
    });
}

type Anatomy = typeof datePickerOverlayAnatomy;

/** Root's props: the tokens, the dates' props (`value`, `defaultValue`, `selectionMode`,
 *  `locale`, `min`, …), the dialog's (`open`, `closeOnEscape`, …), `testId` and `unstyled` for
 *  every part, `as`, and the element's own props. */
export interface DatePickerRootProps
    extends
        Omit<PartProps, keyof DatePickerRootOwnProps>,
        DatePickerRootOwnProps {
    /** Another element or component to render instead of `<div>`. */
    readonly as?: ElementType | undefined;
}

/** A part's props: the element's own, and the part's `unstyled`. */
export type DatePickerPartProps = CalendarPartProps;

/** A button part's props: a part's, and `as` to render a component instead of `<button>`
 *  (`as={IconButton}`), which takes the rest of the props. */
export type DatePickerTriggerProps = DialogChromeTriggerProps;

/** A previous or next button's props. */
export type DatePickerStepProps = CalendarStepProps;

/** The grid's or the year list's props. */
export type DatePickerTableProps = CalendarTableProps;

/** A cell's props. */
export type DatePickerCellProps = CalendarCellProps;

/** What Root shares with the picker's parts, besides the dialog's. */
interface DatePickerContextValue extends CalendarContext {
    readonly dialog: DialogWebApi;
    readonly setDraft: (next: readonly string[]) => void;
    /** Commits the draft and closes. */
    readonly confirm: () => void;
    /** Closes, dropping the draft. */
    readonly cancel: () => void;
}

const NONE: readonly string[] = [];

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
    machineProps: (props) => ({
        closeOnEscape: props.closeOnEscape,
        closeOnInteractOutside: props.closeOnInteractOutside,
        restoreFocus: props.restoreFocus,
        // Focus goes to the chosen day (or today), the one in the tab order, as it opens.
        initialFocusEl: openDay,
    }),
    positionerLayout: (present) => dialogPositionerLayout(present),
});

const context = createPartContext<DatePickerContextValue>("DatePicker");

// Runs the calendar inside the dialog's Root, over a draft of the confirmed value.
function Calendar({
    own,
    children,
}: {
    readonly own: DatePickerRootProps;
    readonly children: ReactNode;
}): ReactNode {
    const { api: dialogApi, scope } = chrome.context.use("Root");
    const id = useId();
    const dir = useDirection();
    const value = useControllable<
        "value",
        readonly string[],
        { readonly value: readonly string[] }
    >("DatePicker", "value", own);
    const [own_, setOwn] = useState(value.defaultValue ?? NONE);
    const confirmed = value.controlled ? value.value! : own_;
    const [draft, setDraft] = useState(confirmed);
    // The draft starts again from the confirmed value each time the dialog opens.
    const open = dialogApi.open;
    const [wasOpen, setWasOpen] = useState(open);
    if (wasOpen !== open) {
        setWasOpen(open);
        if (open) setDraft(confirmed);
    }
    const draftKey = draft.join(",");
    const zagValue = useMemo(
        () =>
            draftKey ? draftKey.split(",").filter(Boolean).map(parseIso) : [],
        [draftKey, parseIso],
    );
    const service = useFsmMachine(datePicker.machine, {
        id,
        dir,
        ...dateMachineProps(own, parseIso),
        inline: true,
        // Focuses the cells found in its content: the dialog's surface.
        ids: { content: dialogApi.getContentProps().id as string },
        value: zagValue,
        onValueChange: (details) =>
            setDraft(details.value.map(datePicker.toISO)),
        // Material's picker goes from the years straight back to the days, with the keys as
        // with a click.
        onViewChange: (details) => {
            if (details.view === "month") picker.setView("day");
        },
    });
    const picker = connectDatePickerWeb(service, normalizeReactProps);
    useEffect(() => {
        if (!open) return;
        picker.setView("day");
        picker.setFocusedValue(parseIso(draft.find(Boolean) ?? todayIso()));
        // oxlint-disable-next-line react-hooks/exhaustive-deps -- only opening resets the view and the focused day
    }, [open]);
    const close = () => dialogApi.setOpen(false);
    return (
        <context.Provider
            value={{
                scope: scope as never,
                picker,
                selected: draft,
                selectionMode: own.selectionMode ?? "single",
                locale: pickerLocale(own),
                weekStart: pickerWeekStart(own),
                yearBounds: { min: own.min, max: own.max },
                dialog: dialogApi,
                setDraft,
                confirm: () => {
                    const committed = draft.filter(Boolean);
                    if (!value.controlled) setOwn(committed);
                    value.machineProps.onValueChange({ value: committed });
                    close();
                },
                cancel: close,
            }}
        >
            {children}
            {own.name !== undefined ? (
                <input
                    type="hidden"
                    name={own.name}
                    value={confirmed.join(",")}
                    disabled={own.disabled}
                />
            ) : null}
        </context.Provider>
    );
}

/** The picker's root, a `<div>` around the trigger and the dialog. The registry doesn't style
 *  it. */
function Root(props: DatePickerRootProps): ReactNode {
    return (
        <chrome.Root {...props}>
            <Calendar own={props}>{props.children}</Calendar>
        </chrome.Root>
    );
}

/** The button that opens the dialog. */
const Trigger: (props: DatePickerTriggerProps) => ReactNode = chrome.Trigger;

/** Dims the page behind the dialog, drawn by the scrim. */
const Backdrop: (props: DatePickerPartProps) => ReactNode = chrome.Backdrop;

/** Covers the viewport and centers the picker; hidden once it's closed and its exit animation is
 *  over. The registry doesn't style it. */
const Positioner: (props: DatePickerPartProps) => ReactNode = chrome.Positioner;

/** The picker's surface, the dialog. It stays while its exit animation runs. */
const Content: (props: DatePickerPartProps) => ReactNode = chrome.Content;

/** The row holding the headline, the selected date and the mode toggle. */
const Header: (props: DatePickerPartProps) => ReactNode = chrome.part(
    "header",
    "Header",
    "div",
);

/** The title, which names the dialog. */
const Headline: (props: DatePickerPartProps) => ReactNode = chrome.part(
    "headline",
    "Headline",
    "span",
    (api) => api.getTitleProps(),
);

/** The chosen date (the draft) as the header writes it. */
const SelectedDate: (props: DatePickerPartProps) => ReactNode = chrome.part(
    "selectedDate",
    "SelectedDate",
    "span",
);

/** The button that switches to the date input: `as={IconButton}` draws it as one. */
const ModeToggle: (props: DatePickerTriggerProps) => ReactNode = chrome.trigger(
    "modeToggle",
    "ModeToggle",
);

/** The line under the header. */
const Divider: (props: DatePickerPartProps) => ReactNode = chrome.part(
    "divider",
    "Divider",
    "hr",
);

/** The row holding the view trigger and the previous and next buttons. */
const Controls: (props: DatePickerPartProps) => ReactNode = chrome.part(
    "controls",
    "Controls",
    "div",
);

/** The buttons at the end. */
const Actions: (props: DatePickerPartProps) => ReactNode = chrome.part(
    "actions",
    "Actions",
    "div",
);

/** The month and year shown ("August 2026"), a button that switches between the days and the
 *  years. */
function ViewTrigger({
    unstyled,
    as,
    ...props
}: DatePickerTriggerProps): ReactNode {
    const { scope, picker } = context.use("ViewTrigger");
    const view = picker.view === "day" ? "year" : "day";
    return scope.render("viewTrigger" as never, {
        element: "button",
        as: as as ElementType | undefined,
        machine: {
            ...picker.getViewTriggerProps({ view: picker.view }),
            "aria-label": undefined,
            onClick: () => picker.setView(view),
        },
        unstyled,
        props: {
            ...props,
            // A component such as `Button` draws its label and arrow from props, so slot
            // children replace them: the label, without the arrow.
            ...(as && props.children != null
                ? { label: props.children, secondaryIcon: undefined }
                : {}),
        },
    });
}

const calendar = calendarParts(
    context as unknown as PartContext<CalendarContext>,
);

/** The weekday row; by default a Weekday per day, from the week's first. */
const Weekdays: (props: CalendarWeekdaysProps) => ReactNode = calendar.Weekdays;
/** A weekday's label: the narrow one shown, the long one as `aria-label`. */
const Weekday: (props: DatePickerPartProps) => ReactNode = calendar.Weekday;
/** The grid of days; by default a Week of Cells per week of the shown month. */
const Grid: (props: DatePickerTableProps) => ReactNode = calendar.Grid;
/** A week of the grid. */
const Week: (props: DatePickerPartProps) => ReactNode = calendar.Week;
/** A day (or a year, with `view="year"`): its own `calendarCell` component. */
const Cell: (props: DatePickerCellProps) => ReactNode = calendar.Cell;
/** The years, in the grid's place; by default a Cell per year. */
const YearList: (props: DatePickerTableProps) => ReactNode = calendar.YearList;
/** Shows the previous month. */
const Prev: (props: DatePickerStepProps) => ReactNode = calendar.Prev;
/** Shows the next month. */
const Next: (props: DatePickerStepProps) => ReactNode = calendar.Next;

/** Commits the chosen dates and closes the dialog: `as={Button}` draws it as a button. */
const ConfirmTrigger: (props: PickerActionProps) => ReactNode = pickerAction(
    "ConfirmTrigger",
    (name) => context.use(name).confirm,
);
/** Closes the dialog and drops the dates chosen since it opened. */
const CancelTrigger: (props: PickerActionProps) => ReactNode = pickerAction(
    "CancelTrigger",
    (name) => context.use(name).cancel,
);

/** The ready-made picker's props: Root's, with `className`, `style`, `slotProps` and `unstyled`
 *  keyed by part (the backdrop's too, and `cell` for each calendar cell; a cell, week or weekday
 *  also by copy, `CalendarInstances`), and the trigger's label, the headline, the placeholder and the actions' labels as
 *  content. */
export interface DatePickerProps
    extends
        Omit<
            DatePickerRootProps,
            keyof SlotKeyedProps<Anatomy, Extra> | "children"
        >,
        Omit<
            SlotKeyedProps<Anatomy, Extra, CalendarInstances>,
            "testId" | "unstyled"
        >,
        DatePickerContentProps<ReactNode>,
        WebPortalProps {
    readonly testId?: TestIdOverride<DatePickerPart> | undefined;
    readonly unstyled?:
        | Unstyled<DatePickerPart | "cell", CalendarInstances>
        | undefined;
    /** The Cancel action, drawn as a button. */
    readonly cancelButtonProps?: ButtonInnerProps | undefined;
    /** The OK action, drawn as a button. */
    readonly confirmButtonProps?: ButtonInnerProps | undefined;
}

type ButtonInnerProps = InnerPropsOf<typeof buttonAnatomy>;

type Extra = "backdrop" | "cell";

// Inside Root, so it can read the view and the draft.
function ReadyMadeContent({ own }: { readonly own: DatePickerProps }) {
    const { picker, selected, setDraft, locale, dialog, confirm, cancel } =
        context.use("Root");
    const slot = useSlotProps<Anatomy, Extra, CalendarInstances>(own);
    const slots: CalendarSlots = slot;
    const days = picker.view === "day";
    const [localMode, setLocalMode] = useState<DatePickerMode>(
        own.defaultMode ?? "calendar",
    );
    const [wasOpen, setWasOpen] = useState(dialog.open);
    if (wasOpen !== dialog.open) {
        setWasOpen(dialog.open);
        if (dialog.open && own.mode === undefined) {
            setLocalMode(own.defaultMode ?? "calendar");
        }
    }
    const currentMode: DatePickerMode = own.mode ?? localMode;
    const contentEl = useRef<HTMLElement | null>(null);
    const lastSize = useRef<ElementSize | undefined>(undefined);
    const lastMode = useRef<DatePickerMode | undefined>(undefined);
    useLayoutEffect(() => {
        if (!dialog.open) {
            lastSize.current = undefined;
            lastMode.current = undefined;
            return;
        }
        const el = contentEl.current;
        const prev = lastMode.current;
        lastMode.current = currentMode;
        if (!el) return;
        if (prev !== undefined && prev !== currentMode) {
            const next = animateSize(el, lastSize.current);
            if (next) lastSize.current = next;
            return;
        }
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
            lastSize.current = { width: rect.width, height: rect.height };
        }
    }, [currentMode, dialog.open]);
    const canToggle = Boolean(
        own.allowModeToggle ||
        own.onModeToggle ||
        own.mode !== undefined ||
        own.onModeChange,
    );
    const handleModeToggle = () => {
        const el = contentEl.current;
        if (el) {
            const rect = el.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
                lastSize.current = { width: rect.width, height: rect.height };
            }
        }
        if (own.allowModeToggle || own.mode !== undefined || own.onModeChange) {
            const next: DatePickerMode =
                currentMode === "calendar" ? "input" : "calendar";
            if (own.mode === undefined) setLocalMode(next);
            own.onModeChange?.({ mode: next });
        }
        own.onModeToggle?.();
    };
    const isMultiMonth =
        currentMode === "calendar" && (own.numOfMonths ?? 1) > 1;
    const contentSlot = slot("content");
    const slotRef = contentSlot.ref as
        | ((node: HTMLElement | null) => void)
        | { current: HTMLElement | null }
        | undefined;
    const setContentRef = (node: HTMLElement | null) => {
        contentEl.current = node;
        if (typeof slotRef === "function") slotRef(node);
        else if (slotRef && "current" in slotRef) slotRef.current = node;
    };
    return (
        <>
            <ReadyMadeTrigger
                trigger={own.trigger}
                slot={slot("trigger")}
                part={Trigger}
            />
            <Portal
                disabled={own.portalled === false}
                container={own.portalContainer}
            >
                <Backdrop {...slot("backdrop")} />
                <Positioner {...slot("positioner")}>
                    <Content
                        {...contentSlot}
                        ref={setContentRef}
                        aria-label={
                            currentMode === "input"
                                ? typeof own.headline === "string"
                                    ? own.headline
                                    : "Enter date"
                                : undefined
                        }
                        style={
                            isMultiMonth
                                ? {
                                      ...(contentSlot.style as object),
                                      width: "auto",
                                      maxWidth: "none",
                                  }
                                : contentSlot.style
                        }
                    >
                        {currentMode === "input" ? (
                            <DateInput
                                value={selected}
                                onValueChange={(details) => {
                                    setDraft(details.value);
                                    const first = details.value.find(Boolean);
                                    if (first) {
                                        try {
                                            picker.setFocusedValue(
                                                parseIso(first),
                                            );
                                        } catch {
                                            // Ignore incomplete input.
                                        }
                                    }
                                }}
                                locale={locale}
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
                                    canToggle ? handleModeToggle : undefined
                                }
                                modeToggleLabel={
                                    own.modeToggleLabel ?? "Switch to calendar"
                                }
                                style={{
                                    root: {
                                        width: "100%",
                                        background: "transparent",
                                        boxShadow: "none",
                                        borderRadius: 0,
                                    },
                                }}
                            />
                        ) : (
                            <>
                                <Header {...slot("header")}>
                                    <Headline {...slot("headline")}>
                                        {own.headline ?? "Select date"}
                                    </Headline>
                                    <SelectedDate {...slot("selectedDate")}>
                                        {selectedDateText(selected, locale) ??
                                            own.placeholder ??
                                            "Selected date"}
                                    </SelectedDate>
                                    {canToggle ? (
                                        <ModeToggle
                                            icon={<DatePickerEditIcon />}
                                            aria-label={
                                                own.modeToggleLabel ??
                                                "Switch to text input"
                                            }
                                            onClick={handleModeToggle}
                                            {...asControl(
                                                slot("modeToggle"),
                                                IconButton,
                                            )}
                                        />
                                    ) : null}
                                </Header>
                                <Divider {...slot("divider")} />
                                <Controls {...slot("controls")}>
                                    <ViewTrigger
                                        variant="text"
                                        label={new Intl.DateTimeFormat(locale, {
                                            month: "long",
                                            year: "numeric",
                                            timeZone: "UTC",
                                        }).format(
                                            new Date(
                                                `${datePicker.toISO(picker.visibleRange.start)}T00:00:00Z`,
                                            ),
                                        )}
                                        secondaryIcon={
                                            <DatePickerDropdownIcon />
                                        }
                                        {...asControl(
                                            {
                                                ...slot("viewTrigger"),
                                                style: {
                                                    marginInlineEnd: "auto",
                                                    ...(slot("viewTrigger")
                                                        .style as object),
                                                },
                                            },
                                            Button,
                                        )}
                                    />
                                    {days ? (
                                        <>
                                            <Prev
                                                icon={<DatePickerPrevIcon />}
                                                mirror
                                                {...asControl(
                                                    slot("prev"),
                                                    IconButton,
                                                )}
                                            />
                                            <Next
                                                icon={<DatePickerNextIcon />}
                                                mirror
                                                {...asControl(
                                                    slot("next"),
                                                    IconButton,
                                                )}
                                            />
                                        </>
                                    ) : null}
                                </Controls>
                                {days ? (
                                    (own.numOfMonths ?? 1) > 1 ? (
                                        <div
                                            style={{
                                                display: "flex",
                                                gap: "16px",
                                                alignItems: "flex-start",
                                            }}
                                        >
                                            {Array.from(
                                                {
                                                    length:
                                                        own.numOfMonths ?? 1,
                                                },
                                                (_, offset) => {
                                                    const monthTitle =
                                                        picker.getOffset({
                                                            months: offset,
                                                        }).visibleRangeText
                                                            .formatted;
                                                    return (
                                                        <div key={offset}>
                                                            <div
                                                                style={{
                                                                    textAlign:
                                                                        "center",
                                                                    fontWeight: 500,
                                                                    fontSize:
                                                                        "0.875rem",
                                                                    paddingBlock:
                                                                        "4px",
                                                                }}
                                                            >
                                                                {monthTitle}
                                                            </div>
                                                            <Weekdays
                                                                {...slot(
                                                                    "weekdays",
                                                                )}
                                                                slots={slots}
                                                            />
                                                            <Grid
                                                                {...slot(
                                                                    "grid",
                                                                )}
                                                                slots={slots}
                                                                offset={offset}
                                                            />
                                                        </div>
                                                    );
                                                },
                                            )}
                                        </div>
                                    ) : (
                                        <>
                                            <Weekdays
                                                {...slot("weekdays")}
                                                slots={slots}
                                            />
                                            <Grid
                                                {...slot("grid")}
                                                slots={slots}
                                            />
                                        </>
                                    )
                                ) : (
                                    <YearList
                                        {...slot("yearList")}
                                        slots={slots}
                                    />
                                )}
                                <Actions {...slot("actions")}>
                                    <CancelTrigger
                                        {...own.cancelButtonProps}
                                        as={Button}
                                        variant="text"
                                        label={own.cancelLabel ?? "Cancel"}
                                    />
                                    <ConfirmTrigger
                                        {...own.confirmButtonProps}
                                        as={Button}
                                        variant="text"
                                        label={own.confirmLabel ?? "OK"}
                                    />
                                </Actions>
                            </>
                        )}
                    </Content>
                </Positioner>
            </Portal>
        </>
    );
}

/** The ready-made picker: the trigger, drawn as a button, when given a label, the backdrop, and
 *  the dialog with its header (the mode toggle when `allowModeToggle` or `onModeToggle` is given),
 *  the month's controls, the days (or the years) and the Cancel and OK actions. */
function ReadyMade(props: DatePickerProps): ReactNode {
    const {
        className: _className,
        style: _style,
        slotProps: _slotProps,
        trigger: _trigger,
        headline: _headline,
        placeholder: _placeholder,
        cancelLabel: _cancelLabel,
        confirmLabel: _confirmLabel,
        cancelButtonProps: _cancelButtonProps,
        confirmButtonProps: _confirmButtonProps,
        onModeToggle: _onModeToggle,
        modeToggleLabel: _modeToggleLabel,
        allowModeToggle: _allowModeToggle,
        mode: _mode,
        defaultMode: _defaultMode,
        onModeChange: _onModeChange,
        portalled: _portalled,
        portalContainer: _portalContainer,
        ...rootProps
    } = props;
    const slot = useSlotProps(
        props as SlotKeyedProps<ComponentAnatomy, "backdrop">,
    );
    return (
        <Root {...rootProps} {...(slot("root") as object)}>
            <ReadyMadeContent own={props} />
        </Root>
    );
}

/** Material's modal date picker. Use it ready-made, `<DatePicker trigger="Pick a date"
 *  defaultValue={["2026-08-17"]} onValueChange={…} />`, or compose its parts under
 *  `DatePicker.Root`: `Trigger`, `Backdrop`, then `Positioner` holding `Content`, which holds
 *  `Header` (`Headline`, `SelectedDate`, `ModeToggle`), `Divider`, `Controls` (`ViewTrigger`,
 *  `Prev`, `Next`), `Weekdays` of `Weekday`s over a `Grid` of `Week`s of `Cell`s (or a
 *  `YearList`), and `Actions` (with `CancelTrigger` and `ConfirmTrigger`). */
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
