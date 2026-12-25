import { trackFormControl } from "@pureform/fsm-web";
import * as datePicker from "@pureform/machines/date-picker";
import type {
    DateView,
    DayTableCellProps,
    TableCellProps,
    TableProps,
    ViewProps,
} from "@pureform/machines/date-picker";

import type { WebNormalizeProps } from "./button";
import { registerOverlayLayer, trackFloatingPosition } from "./overlay-dom";

const dataAttr = (condition: boolean | undefined): "" | undefined =>
    condition ? "" : undefined;

export interface DatePickerWebApi extends datePicker.Api {
    readonly getRootProps: () => Record<string, unknown>;
    readonly getLabelProps: () => Record<string, unknown>;
    readonly getControlProps: () => Record<string, unknown>;
    readonly getInputProps: () => Record<string, unknown>;
    readonly getTriggerProps: () => Record<string, unknown>;
    readonly getPositionerProps: () => Record<string, unknown>;
    readonly getContentProps: () => Record<string, unknown>;
    readonly getTitleProps: () => Record<string, unknown>;
    readonly getViewTriggerProps: (
        props?: ViewProps,
    ) => Record<string, unknown>;
    readonly getPrevTriggerProps: (
        props?: ViewProps,
    ) => Record<string, unknown>;
    readonly getNextTriggerProps: (
        props?: ViewProps,
    ) => Record<string, unknown>;
    readonly getTableProps: (props?: TableProps) => Record<string, unknown>;
    readonly getTableHeadProps: (props?: TableProps) => Record<string, unknown>;
    readonly getTableHeaderProps: (
        props?: TableProps,
    ) => Record<string, unknown>;
    readonly getTableRowProps: (props?: TableProps) => Record<string, unknown>;
    readonly getDayTableCellProps: (
        props: DayTableCellProps,
    ) => Record<string, unknown>;
    readonly getDayTableCellTriggerProps: (
        props: DayTableCellProps,
    ) => Record<string, unknown>;
    readonly getMonthTableCellProps: (
        props: TableCellProps,
    ) => Record<string, unknown>;
    readonly getMonthTableCellTriggerProps: (
        props: TableCellProps,
    ) => Record<string, unknown>;
    readonly getYearTableCellProps: (
        props: TableCellProps,
    ) => Record<string, unknown>;
    readonly getYearTableCellTriggerProps: (
        props: TableCellProps,
    ) => Record<string, unknown>;
}

interface DatePickerDomController {
    service: datePicker.Service;
    controlEl: HTMLElement | null;
    inputEl: HTMLInputElement | null;
    triggerEl: HTMLElement | null;
    positionerEl: HTMLElement | null;
    contentEl: HTMLElement | null;
    wasOpen: boolean;
    cleanupFieldset: (() => void) | null;
    cleanupOverlay: (() => void) | null;
    cleanupPosition: (() => void) | null;
    sync(): void;
    setControlEl: (node: unknown) => void;
    setInputEl: (node: unknown) => void;
    setTriggerEl: (node: unknown) => void;
    setPositionerEl: (node: unknown) => void;
    setContentEl: (node: unknown) => void;
}

const controllers = new WeakMap<object, DatePickerDomController>();

function getController(service: datePicker.Service): DatePickerDomController {
    const key = service.refs as object;
    let ctrl = controllers.get(key);
    if (ctrl) {
        ctrl.service = service;
        return ctrl;
    }

    const teardownOverlay = () => {
        ctrl!.cleanupOverlay?.();
        ctrl!.cleanupOverlay = null;
    };

    const teardownPosition = () => {
        ctrl!.cleanupPosition?.();
        ctrl!.cleanupPosition = null;
    };

    const teardownOpen = () => {
        teardownOverlay();
        teardownPosition();
    };

    ctrl = {
        service,
        controlEl: null,
        inputEl: null,
        triggerEl: null,
        positionerEl: null,
        contentEl: null,
        wasOpen: false,
        cleanupFieldset: null,
        cleanupOverlay: null,
        cleanupPosition: null,
        setControlEl(node: unknown) {
            const el =
                typeof HTMLElement !== "undefined" &&
                node instanceof HTMLElement
                    ? node
                    : null;
            if (ctrl!.controlEl === el) return;
            ctrl!.controlEl = el;
            ctrl!.sync();
        },
        setInputEl(node: unknown) {
            const el =
                typeof HTMLInputElement !== "undefined" &&
                node instanceof HTMLInputElement
                    ? node
                    : null;
            if (ctrl!.inputEl === el) return;
            ctrl!.cleanupFieldset?.();
            ctrl!.cleanupFieldset = null;
            ctrl!.inputEl = el;
            if (el) {
                ctrl!.cleanupFieldset = trackFormControl(el, {
                    onFieldsetDisabledChange(disabled) {
                        ctrl!.service.send({
                            type: "FIELDSET.DISABLED_CHANGE",
                            disabled,
                        });
                        if (
                            ctrl!.service.context.get("fieldsetDisabled") !==
                            disabled
                        ) {
                            setTimeout(() => {
                                ctrl!.service.send({
                                    type: "FIELDSET.DISABLED_CHANGE",
                                    disabled,
                                });
                            }, 0);
                        }
                    },
                    onFormReset() {
                        ctrl!.service.send({ type: "FORM.RESET" });
                    },
                });
            }
        },
        setTriggerEl(node: unknown) {
            const el =
                typeof HTMLElement !== "undefined" &&
                node instanceof HTMLElement
                    ? node
                    : null;
            if (ctrl!.triggerEl === el) return;
            ctrl!.triggerEl = el;
            ctrl!.sync();
        },
        setPositionerEl(node: unknown) {
            const el =
                typeof HTMLElement !== "undefined" &&
                node instanceof HTMLElement
                    ? node
                    : null;
            if (ctrl!.positionerEl === el) return;
            ctrl!.positionerEl = el;
            ctrl!.sync();
        },
        setContentEl(node: unknown) {
            const el =
                typeof HTMLElement !== "undefined" &&
                node instanceof HTMLElement
                    ? node
                    : null;
            if (ctrl!.contentEl === el) return;
            ctrl!.contentEl = el;
            ctrl!.sync();
        },
        sync() {
            const svc = ctrl!.service;
            const inline = Boolean(svc.prop("inline"));
            const open = !inline && svc.context.get("open");

            if (open && !ctrl!.wasOpen) {
                ctrl!.wasOpen = true;
            } else if (!open && ctrl!.wasOpen) {
                ctrl!.wasOpen = false;
                teardownOpen();
                if (svc.refs.get("restoreFocusOnClose")) {
                    (ctrl!.triggerEl ?? ctrl!.inputEl)?.focus({
                        preventScroll: true,
                    });
                }
                return;
            }

            if (!open) {
                teardownOpen();
                return;
            }

            if (!ctrl!.contentEl) {
                teardownOverlay();
            } else if (!ctrl!.cleanupOverlay) {
                const doc =
                    ctrl!.contentEl.ownerDocument ??
                    ctrl!.controlEl?.ownerDocument;
                if (doc) {
                    ctrl!.cleanupOverlay = registerOverlayLayer(doc, {
                        getContent: () => ctrl!.contentEl,
                        getExcludeElements: () => [
                            ctrl!.controlEl,
                            ctrl!.triggerEl,
                        ],
                        closeOnEscape: () => true,
                        closeOnInteractOutside: () => true,
                        onEscapeKeyDown(event) {
                            event.preventDefault();
                            ctrl!.service.send({
                                type: "CLOSE",
                                restoreFocus: true,
                            });
                        },
                        onDismiss() {
                            ctrl!.service.send({
                                type: "CLOSE",
                                restoreFocus: false,
                            });
                        },
                    });
                }
            }

            if (!ctrl!.positionerEl || !(ctrl!.controlEl ?? ctrl!.triggerEl)) {
                teardownPosition();
            } else if (!ctrl!.cleanupPosition) {
                ctrl!.cleanupPosition = trackFloatingPosition(
                    {
                        getAnchor: () => ctrl!.controlEl ?? ctrl!.triggerEl,
                        getPositioner: () => ctrl!.positionerEl,
                        getContent: () => ctrl!.contentEl,
                    },
                    {
                        placement: "bottom-start",
                        dir: svc.prop("dir"),
                        gutter: 4,
                        flip: true,
                        shift: true,
                    },
                );
            }
        },
    };
    controllers.set(key, ctrl);
    return ctrl;
}

const focusCellByValue = (
    doc: Document | undefined,
    contentId: string,
    valueAttr: string,
): void => {
    if (!doc) return;
    queueMicrotask(() => {
        const container = doc.getElementById(contentId);
        const target = container?.querySelector<HTMLElement>(
            `[data-part="table-cell-trigger"][data-value="${valueAttr}"]`,
        );
        target?.focus();
    });
};

const focusActiveViewCell = (
    doc: Document | undefined,
    contentId: string,
    service: datePicker.Service,
): void => {
    const view = service.context.get("view");
    const focused = service.context.get("focusedValue");
    const targetValue =
        view === "day"
            ? datePicker.toISO(focused)
            : view === "month"
              ? String(focused.month)
              : String(focused.year);
    focusCellByValue(doc, contentId, targetValue);
};

export function connectDatePickerWeb(
    service: datePicker.Service,
    normalize: WebNormalizeProps,
): DatePickerWebApi {
    const api = datePicker.connect(service);
    const ctrl = getController(service);
    const { parts } = datePicker;
    const isRtl = api.dir === "rtl";
    const interactive = !api.disabled && !api.readOnly;
    const id = service.prop("id");

    ctrl.sync();

    return {
        ...api,

        getRootProps() {
            return normalize({
                ...parts.root.attrs,
                id: api.rootId,
                dir: api.dir,
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
                "data-invalid": dataAttr(api.invalid),
            });
        },

        getLabelProps() {
            return normalize({
                ...parts.label.attrs,
                id: api.labelId,
                dir: api.dir,
                htmlFor: api.inputId,
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
                "data-invalid": dataAttr(api.invalid),
                "data-required": dataAttr(api.required),
            });
        },

        getControlProps() {
            return normalize({
                ...parts.control.attrs,
                id: api.controlId,
                ref: ctrl.setControlEl,
                dir: api.dir,
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
                "data-invalid": dataAttr(api.invalid),
            });
        },

        getInputProps() {
            const commitAndSync = (target: HTMLInputElement) => {
                if (api.disabled || api.readOnly) return;
                service.send({
                    type: "INPUT.CHANGE",
                    value: target.value,
                });
                service.send({ type: "INPUT.COMMIT" });
                const nextText = service.refs.get("preservedInvalidInput")
                    ? service.context.get("inputValue")
                    : (() => {
                          const committed = service.context.get("value")[0];
                          const locale = service.prop("locale") ?? "en-US";
                          return committed
                              ? datePicker.formatDateForLocale(
                                    committed,
                                    locale,
                                )
                              : "";
                      })();
                if (target.value !== nextText) {
                    target.value = nextText;
                }
            };
            return normalize({
                ...parts.input.attrs,
                id: api.inputId,
                ref: ctrl.setInputEl,
                dir: api.dir,
                type: "text",
                autoComplete: "off",
                autoCorrect: "off",
                spellCheck: false,
                name: service.prop("name"),
                form: service.prop("form"),
                placeholder: service.prop("placeholder"),
                disabled: api.disabled,
                readOnly: api.readOnly,
                required: api.required,
                "aria-invalid": api.invalid || undefined,
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
                "data-invalid": dataAttr(api.invalid),
                "data-state": api.open ? "open" : "closed",
                defaultValue: api.valueAsString[0] ?? "",
                onInput(event: Event) {
                    const target = event.currentTarget as HTMLInputElement;
                    service.send({
                        type: "INPUT.CHANGE",
                        value: target.value,
                    });
                },
                onBlur(event: Event) {
                    commitAndSync(event.currentTarget as HTMLInputElement);
                },
                onKeyDown(event: KeyboardEvent) {
                    if (event.key === "Enter") {
                        commitAndSync(event.currentTarget as HTMLInputElement);
                    } else if (event.key === "Escape" && api.open) {
                        event.preventDefault();
                        service.send({ type: "CLOSE", restoreFocus: true });
                    }
                },
            });
        },

        getTriggerProps() {
            return normalize({
                ...parts.trigger.attrs,
                id: api.triggerId,
                ref: ctrl.setTriggerEl,
                type: "button",
                dir: api.dir,
                disabled: api.disabled,
                "aria-label": api.open ? "Close calendar" : "Open calendar",
                "aria-controls": api.contentId,
                "aria-expanded": api.open,
                "aria-haspopup": "grid",
                "data-state": api.open ? "open" : "closed",
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
                onClick() {
                    if (!interactive) return;
                    service.send({ type: "TOGGLE" });
                },
            });
        },

        getPositionerProps() {
            return normalize({
                ...parts.positioner.attrs,
                id: api.positionerId,
                ref: ctrl.setPositionerEl,
                dir: api.dir,
                style: {
                    position: "absolute",
                    isolation: "isolate",
                    minWidth: "max-content",
                    top: "0",
                    left: "0",
                },
            });
        },

        getContentProps() {
            return normalize({
                ...parts.content.attrs,
                id: api.contentId,
                ref: ctrl.setContentEl,
                dir: api.dir,
                role: "application",
                hidden: !api.open,
                "data-state": api.open ? "open" : "closed",
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
            });
        },

        getTitleProps() {
            return normalize({
                ...parts.rangeText.attrs,
                id: `date-picker:${id}:title`,
                dir: api.dir,
            });
        },

        getViewTriggerProps(props: ViewProps = {}) {
            const view: DateView = props.view ?? api.view;
            return normalize({
                ...parts.viewTrigger.attrs,
                type: "button",
                dir: api.dir,
                disabled: api.disabled,
                "data-view": view,
                "data-disabled": dataAttr(api.disabled),
                onClick() {
                    if (api.disabled) return;
                    const next: DateView =
                        view === "day"
                            ? "month"
                            : view === "month"
                              ? "year"
                              : "day";
                    service.send({ type: "VIEW.SET", view: next });
                },
            });
        },

        getPrevTriggerProps(props: ViewProps = {}) {
            const view: DateView = props.view ?? api.view;
            return normalize({
                ...parts.prevTrigger.attrs,
                type: "button",
                dir: api.dir,
                disabled: api.disabled,
                "aria-label":
                    view === "year"
                        ? "Previous decade"
                        : view === "month"
                          ? "Previous year"
                          : "Previous month",
                "data-view": view,
                "data-disabled": dataAttr(api.disabled),
                onClick() {
                    if (api.disabled) return;
                    service.send({ type: "VIEW.PREV", view });
                },
            });
        },

        getNextTriggerProps(props: ViewProps = {}) {
            const view: DateView = props.view ?? api.view;
            return normalize({
                ...parts.nextTrigger.attrs,
                type: "button",
                dir: api.dir,
                disabled: api.disabled,
                "aria-label":
                    view === "year"
                        ? "Next decade"
                        : view === "month"
                          ? "Next year"
                          : "Next month",
                "data-view": view,
                "data-disabled": dataAttr(api.disabled),
                onClick() {
                    if (api.disabled) return;
                    service.send({ type: "VIEW.NEXT", view });
                },
            });
        },

        getTableProps(props: TableProps = {}) {
            const view = props.view ?? api.view;
            return normalize({
                ...parts.table.attrs,
                id: props.id ?? `date-picker:${id}:table:${view}`,
                dir: api.dir,
                role: "grid",
                "aria-readonly": api.readOnly || undefined,
                "aria-disabled": api.disabled || undefined,
                "aria-multiselectable":
                    api.selectionMode !== "single" || undefined,
                "data-view": view,
                "data-columns": props.columns,
            });
        },

        getTableHeadProps(props: TableProps = {}) {
            return normalize({
                ...parts.tableHead.attrs,
                dir: api.dir,
                "aria-hidden": true,
                "data-view": props.view ?? api.view,
            });
        },

        getTableHeaderProps(props: TableProps = {}) {
            return normalize({
                ...parts.tableHeader.attrs,
                dir: api.dir,
                "data-view": props.view ?? api.view,
            });
        },

        getTableRowProps(props: TableProps = {}) {
            return normalize({
                ...parts.tableRow.attrs,
                dir: api.dir,
                "data-view": props.view ?? api.view,
            });
        },

        getDayTableCellProps(props: DayTableCellProps) {
            const state = api.getDayTableCellState(props);
            return normalize({
                ...parts.tableCell.attrs,
                role: "gridcell",
                "aria-disabled": state.disabled || undefined,
                "aria-selected": state.selected || undefined,
                "aria-invalid": state.invalid || undefined,
                "data-value": datePicker.toISO(props.value),
            });
        },

        getDayTableCellTriggerProps(props: DayTableCellProps) {
            const state = api.getDayTableCellState(props);
            const iso = datePicker.toISO(props.value);
            return normalize({
                ...parts.tableCellTrigger.attrs,
                id: `date-picker:${id}:day:${iso}`,
                role: "button",
                tabIndex: state.focused ? 0 : -1,
                "aria-label": state.ariaLabel,
                "aria-disabled": state.disabled || undefined,
                "aria-current": state.today ? "date" : undefined,
                "data-value": iso,
                "data-view": "day",
                "data-disabled": dataAttr(state.disabled),
                "data-selectable": dataAttr(state.selectable),
                "data-selected": dataAttr(state.selected),
                "data-today": dataAttr(state.today),
                "data-focus": dataAttr(state.focused),
                "data-outside-range": dataAttr(state.outsideRange),
                "data-in-range": dataAttr(state.inRange),
                "data-range-start": dataAttr(state.firstInRange),
                "data-range-end": dataAttr(state.lastInRange),
                "data-unavailable": dataAttr(state.unavailable),
                "data-weekend": dataAttr(state.weekend),
                onClick() {
                    if (!interactive || !state.selectable) return;
                    service.send({ type: "DAY.SELECT", value: props.value });
                },
                onPointerEnter() {
                    if (api.selectionMode === "range") {
                        service.send({
                            type: "HOVER.SET",
                            value: props.value,
                        });
                    }
                },
                onFocus() {
                    service.send({ type: "FOCUS.SET", value: props.value });
                },
                onKeyDown(event: KeyboardEvent) {
                    const doc = (event.currentTarget as HTMLElement | null)
                        ?.ownerDocument;
                    const sign = isRtl ? -1 : 1;
                    let next = props.value;
                    switch (event.key) {
                        case "ArrowRight":
                            next = props.value.add({ days: sign });
                            break;
                        case "ArrowLeft":
                            next = props.value.add({ days: -sign });
                            break;
                        case "ArrowDown":
                            next = props.value.add({ weeks: 1 });
                            break;
                        case "ArrowUp":
                            next = props.value.subtract({ weeks: 1 });
                            break;
                        case "PageUp":
                            next = event.shiftKey
                                ? props.value.subtract({ years: 1 })
                                : props.value.subtract({ months: 1 });
                            break;
                        case "PageDown":
                            next = event.shiftKey
                                ? props.value.add({ years: 1 })
                                : props.value.add({ months: 1 });
                            break;
                        case "Home":
                            next = props.value.set({ day: 1 });
                            break;
                        case "End":
                            next = props.value
                                .set({ day: 1 })
                                .add({ months: 1 })
                                .subtract({ days: 1 });
                            break;
                        case "Enter":
                        case " ":
                            event.preventDefault();
                            if (interactive && state.selectable) {
                                service.send({
                                    type: "DAY.SELECT",
                                    value: props.value,
                                });
                            }
                            return;
                        default:
                            return;
                    }
                    event.preventDefault();
                    service.send({ type: "FOCUS.SET", value: next });
                    focusCellByValue(
                        doc,
                        api.contentId,
                        datePicker.toISO(next),
                    );
                },
            });
        },

        getMonthTableCellProps(props: TableCellProps) {
            const state = api.getMonthTableCellState(props);
            return normalize({
                ...parts.tableCell.attrs,
                role: "gridcell",
                "aria-disabled": state.disabled || undefined,
                "aria-selected": state.selected || undefined,
                "data-value": props.value,
            });
        },

        getMonthTableCellTriggerProps(props: TableCellProps) {
            const state = api.getMonthTableCellState(props);
            const columns = props.columns ?? 3;
            return normalize({
                ...parts.tableCellTrigger.attrs,
                id: `date-picker:${id}:month:${props.value}`,
                role: "button",
                tabIndex: state.focused ? 0 : -1,
                "aria-label": state.valueText,
                "aria-disabled": state.disabled || undefined,
                "data-value": props.value,
                "data-view": "month",
                "data-disabled": dataAttr(state.disabled),
                "data-selectable": dataAttr(state.selectable),
                "data-selected": dataAttr(state.selected),
                "data-focus": dataAttr(state.focused),
                onClick() {
                    if (!interactive || !state.selectable) return;
                    service.send({ type: "MONTH.SELECT", month: props.value });
                },
                onKeyDown(event: KeyboardEvent) {
                    const doc = (event.currentTarget as HTMLElement | null)
                        ?.ownerDocument;
                    const sign = isRtl ? -1 : 1;
                    let delta = 0;
                    switch (event.key) {
                        case "ArrowRight":
                            delta = sign;
                            break;
                        case "ArrowLeft":
                            delta = -sign;
                            break;
                        case "ArrowDown":
                            delta = columns;
                            break;
                        case "ArrowUp":
                            delta = -columns;
                            break;
                        case "Enter":
                        case " ":
                            event.preventDefault();
                            if (interactive && state.selectable) {
                                service.send({
                                    type: "MONTH.SELECT",
                                    month: props.value,
                                });
                                focusActiveViewCell(
                                    doc,
                                    api.contentId,
                                    service,
                                );
                            }
                            return;
                        default:
                            return;
                    }
                    event.preventDefault();
                    const nextMonth = Math.min(
                        12,
                        Math.max(1, props.value + delta),
                    );
                    service.send({
                        type: "FOCUS.SET",
                        value: api.focusedValue.set({ month: nextMonth }),
                    });
                    focusCellByValue(doc, api.contentId, String(nextMonth));
                },
            });
        },

        getYearTableCellProps(props: TableCellProps) {
            const state = api.getYearTableCellState(props);
            return normalize({
                ...parts.tableCell.attrs,
                role: "gridcell",
                "aria-disabled": state.disabled || undefined,
                "aria-selected": state.selected || undefined,
                "data-value": props.value,
            });
        },

        getYearTableCellTriggerProps(props: TableCellProps) {
            const state = api.getYearTableCellState(props);
            const columns = props.columns ?? 3;
            return normalize({
                ...parts.tableCellTrigger.attrs,
                id: `date-picker:${id}:year:${props.value}`,
                role: "button",
                tabIndex: state.focused ? 0 : -1,
                "aria-label": state.valueText,
                "aria-disabled": state.disabled || undefined,
                "data-value": props.value,
                "data-view": "year",
                "data-disabled": dataAttr(state.disabled),
                "data-selectable": dataAttr(state.selectable),
                "data-selected": dataAttr(state.selected),
                "data-focus": dataAttr(state.focused),
                onClick() {
                    if (!interactive || !state.selectable) return;
                    service.send({ type: "YEAR.SELECT", year: props.value });
                },
                onKeyDown(event: KeyboardEvent) {
                    const doc = (event.currentTarget as HTMLElement | null)
                        ?.ownerDocument;
                    const sign = isRtl ? -1 : 1;
                    let delta = 0;
                    switch (event.key) {
                        case "ArrowRight":
                            delta = sign;
                            break;
                        case "ArrowLeft":
                            delta = -sign;
                            break;
                        case "ArrowDown":
                            delta = columns;
                            break;
                        case "ArrowUp":
                            delta = -columns;
                            break;
                        case "Enter":
                        case " ":
                            event.preventDefault();
                            if (interactive && state.selectable) {
                                service.send({
                                    type: "YEAR.SELECT",
                                    year: props.value,
                                });
                                focusActiveViewCell(
                                    doc,
                                    api.contentId,
                                    service,
                                );
                            }
                            return;
                        default:
                            return;
                    }
                    event.preventDefault();
                    const nextYear = props.value + delta;
                    service.send({
                        type: "FOCUS.SET",
                        value: api.focusedValue.set({ year: nextYear }),
                    });
                    focusCellByValue(doc, api.contentId, String(nextYear));
                },
            });
        },
    };
}
