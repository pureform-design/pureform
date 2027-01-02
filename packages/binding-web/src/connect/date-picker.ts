import { trackFormControl } from "@pureform/fsm-web";
import * as datePicker from "@pureform/machines/date-picker";
import type {
    DateView,
    DayTableCellProps,
    InputProps,
    PresetTriggerProps,
    TableCellProps,
    TableProps,
    ViewProps,
} from "@pureform/machines/date-picker";

import type { WebNormalizeProps } from "./button";
import { registerOverlayLayer, trackFloatingPosition } from "./overlay-dom";

const dataAttr = (condition: boolean | undefined): "" | undefined =>
    condition ? "" : undefined;

const VIEW_ORDER: readonly DateView[] = ["day", "month", "year"];

export interface DatePickerWebApi extends datePicker.Api {
    readonly getRootProps: () => Record<string, unknown>;
    readonly getLabelProps: () => Record<string, unknown>;
    readonly getControlProps: () => Record<string, unknown>;
    readonly getInputProps: (props?: InputProps) => Record<string, unknown>;
    readonly getTriggerProps: () => Record<string, unknown>;
    readonly getClearTriggerProps: () => Record<string, unknown>;
    readonly getPresetTriggerProps: (
        props: PresetTriggerProps,
    ) => Record<string, unknown>;
    readonly getMonthSelectProps: () => Record<string, unknown>;
    readonly getYearSelectProps: () => Record<string, unknown>;
    readonly getLiveRegionProps: () => Record<string, unknown>;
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
    inputEls: Map<number, HTMLInputElement>;
    inputRefCallbacks: Map<number, (node: unknown) => void>;
    lastSyncedValues: readonly datePicker.DateValue[];
    triggerEl: HTMLElement | null;
    positionerEl: HTMLElement | null;
    contentEl: HTMLElement | null;
    wasOpen: boolean;
    cleanupFieldset: (() => void) | null;
    cleanupOverlay: (() => void) | null;
    cleanupPosition: (() => void) | null;
    sync(): void;
    syncInputs(format: (d: datePicker.DateValue) => string): void;
    setControlEl: (node: unknown) => void;
    setInputEl: (node: unknown) => void;
    getInputRef: (index: number) => (node: unknown) => void;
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
        inputEls: new Map(),
        inputRefCallbacks: new Map(),
        lastSyncedValues: [...service.context.get("value")],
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
        getInputRef(index: number) {
            let cb = ctrl!.inputRefCallbacks.get(index);
            if (!cb) {
                cb = (node: unknown) => {
                    const el =
                        typeof HTMLInputElement !== "undefined" &&
                        node instanceof HTMLInputElement
                            ? node
                            : null;
                    if (el) {
                        ctrl!.inputEls.set(index, el);
                    } else {
                        ctrl!.inputEls.delete(index);
                    }
                    if (index === 0) {
                        ctrl!.setInputEl(el);
                    }
                };
                ctrl!.inputRefCallbacks.set(index, cb);
            }
            return cb;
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
        syncInputs(format: (d: datePicker.DateValue) => string) {
            const prevValues = ctrl!.lastSyncedValues;
            const nextValues = ctrl!.service.context.get("value");
            for (const [idx, el] of ctrl!.inputEls) {
                const prevVal = prevValues[idx];
                const nextVal = nextValues[idx];
                const endpointChanged =
                    prevVal === undefined
                        ? nextVal !== undefined
                        : nextVal === undefined ||
                          prevVal.compare(nextVal) !== 0;
                if (!endpointChanged) continue;
                const formatted = nextVal ? format(nextVal) : "";
                if (el.value !== formatted) {
                    el.value = formatted;
                }
            }
            ctrl!.lastSyncedValues = [...nextValues];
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
                        fitViewport: true,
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
        const target =
            container?.querySelector<HTMLElement>(
                `[data-part="table-cell-trigger"][data-value="${valueAttr}"]:not([data-outside-range])`,
            ) ??
            container?.querySelector<HTMLElement>(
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
    const translations = service.prop("translations");
    const minView = service.prop("minView") ?? "day";
    const maxView = service.prop("maxView") ?? "year";

    ctrl.sync();
    ctrl.syncInputs(api.format);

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

        getInputProps(props: InputProps = {}) {
            const index = props.index ?? 0;
            const inputId =
                index === 0 ? api.inputId : `${api.inputId}:${index}`;
            const commitAndSync = (
                target: HTMLInputElement,
                fixOnBlur?: boolean,
            ) => {
                if (api.disabled || api.readOnly) return;
                service.send({
                    type: "INPUT.CHANGE",
                    value: target.value,
                    index,
                });
                service.send({ type: "INPUT.COMMIT", index, fixOnBlur });
                ctrl.syncInputs(api.format);
                const nextValues = service.context.get("value");
                const nextText = service.refs.get("preservedInvalidInput")
                    ? index === 0
                        ? service.context.get("inputValue")
                        : (service.context.get("inputValues")[index] ?? "")
                    : (() => {
                          const committed = nextValues[index];
                          return committed ? api.format(committed) : "";
                      })();
                if (target.value !== nextText) {
                    target.value = nextText;
                }
            };
            return normalize({
                ...parts.input.attrs,
                id: inputId,
                ref: ctrl.getInputRef(index),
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
                "data-index": index,
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
                "data-invalid": dataAttr(api.invalid),
                "data-state": api.open ? "open" : "closed",
                defaultValue: api.valueAsString[index] ?? "",
                onInput(event: Event) {
                    const target = event.currentTarget as HTMLInputElement;
                    service.send({
                        type: "INPUT.CHANGE",
                        value: target.value,
                        index,
                    });
                },
                onBlur(event: Event) {
                    commitAndSync(
                        event.currentTarget as HTMLInputElement,
                        props.fixOnBlur,
                    );
                },
                onKeyDown(event: KeyboardEvent) {
                    if (event.key === "Enter") {
                        commitAndSync(
                            event.currentTarget as HTMLInputElement,
                            props.fixOnBlur,
                        );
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
                "aria-label":
                    translations?.trigger?.(api.open) ??
                    (api.open ? "Close calendar" : "Open calendar"),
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

        getClearTriggerProps() {
            return normalize({
                ...parts.clearTrigger.attrs,
                id: api.clearTriggerId,
                type: "button",
                dir: api.dir,
                hidden: api.value.length === 0,
                disabled: api.disabled,
                "aria-label": translations?.clearTrigger ?? "Clear value",
                "data-disabled": dataAttr(api.disabled),
                "data-readonly": dataAttr(api.readOnly),
                onClick() {
                    if (!interactive) return;
                    api.clearValue();
                    ctrl.syncInputs(api.format);
                },
            });
        },

        getPresetTriggerProps(props: PresetTriggerProps) {
            const dates = Array.isArray(props.value)
                ? props.value
                : api.getRangePresetValue(
                      props.value as datePicker.DateRangePreset,
                  );
            const valueStr = dates.map((d) => datePicker.toISO(d));
            return normalize({
                ...parts.presetTrigger.attrs,
                type: "button",
                dir: api.dir,
                disabled: api.disabled,
                "aria-label":
                    translations?.presetTrigger?.(valueStr) ??
                    `Select ${valueStr.join(" to ")}`,
                "data-value": Array.isArray(props.value)
                    ? valueStr.join(",")
                    : props.value,
                "data-disabled": dataAttr(api.disabled),
                onClick() {
                    if (!interactive) return;
                    const resolved = Array.isArray(props.value)
                        ? props.value
                        : api.getRangePresetValue(
                              props.value as datePicker.DateRangePreset,
                          );
                    const min = service.prop("min");
                    const max = service.prop("max");
                    const isDateUnavailable = service.prop("isDateUnavailable");
                    const selectionMode =
                        service.prop("selectionMode") ?? "single";
                    const maxSelectedDates = service.prop("maxSelectedDates");
                    if (selectionMode === "single" && resolved.length > 1) {
                        return;
                    }
                    if (
                        selectionMode === "multiple" &&
                        maxSelectedDates !== undefined &&
                        resolved.length > maxSelectedDates
                    ) {
                        return;
                    }
                    const invalidPreset = resolved.some(
                        (d) =>
                            datePicker.isDateOutOfBounds(d, min, max) ||
                            Boolean(isDateUnavailable?.(d)),
                    );
                    if (invalidPreset) return;
                    api.setValue(resolved);
                    ctrl.syncInputs(api.format);
                    if (resolved[0]) {
                        api.setFocusedValue(resolved[0]);
                    }
                    if (
                        !service.prop("inline") &&
                        service.prop("closeOnSelect")
                    ) {
                        service.send({ type: "CLOSE", restoreFocus: true });
                    }
                },
            });
        },

        getMonthSelectProps() {
            return normalize({
                ...parts.monthSelect.attrs,
                id: api.monthSelectId,
                dir: api.dir,
                disabled: api.disabled,
                "aria-label": translations?.monthSelect ?? "Select month",
                "data-disabled": dataAttr(api.disabled),
                value: api.focusedValue.month,
                onChange(event: Event) {
                    if (api.disabled) return;
                    const target = event.currentTarget as HTMLSelectElement;
                    const month = Number(target.value);
                    if (month >= 1 && month <= 12) {
                        api.setFocusedValue(api.focusedValue.set({ month }));
                    }
                },
            });
        },

        getYearSelectProps() {
            return normalize({
                ...parts.yearSelect.attrs,
                id: api.yearSelectId,
                dir: api.dir,
                disabled: api.disabled,
                "aria-label": translations?.yearSelect ?? "Select year",
                "data-disabled": dataAttr(api.disabled),
                value: api.focusedValue.year,
                onChange(event: Event) {
                    if (api.disabled) return;
                    const target = event.currentTarget as HTMLSelectElement;
                    const year = Number(target.value);
                    if (!Number.isNaN(year) && year > 0) {
                        api.setFocusedValue(api.focusedValue.set({ year }));
                    }
                },
            });
        },

        getLiveRegionProps() {
            return normalize({
                role: "status",
                "aria-live": "polite",
                "aria-atomic": true,
                style: {
                    position: "absolute",
                    width: "1px",
                    height: "1px",
                    padding: "0",
                    margin: "-1px",
                    overflow: "hidden",
                    clip: "rect(0, 0, 0, 0)",
                    whiteSpace: "nowrap",
                    border: "0",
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
                "aria-label": translations?.content ?? "Calendar",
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
            const minIdx = VIEW_ORDER.indexOf(minView);
            const maxIdx = Math.max(minIdx, VIEW_ORDER.indexOf(maxView));
            const curIdx = VIEW_ORDER.indexOf(view);
            const cannotSwitch = minIdx === maxIdx;
            return normalize({
                ...parts.viewTrigger.attrs,
                type: "button",
                dir: api.dir,
                disabled: api.disabled || cannotSwitch,
                "aria-label": translations?.viewTrigger?.(view),
                "data-view": view,
                "data-disabled": dataAttr(api.disabled || cannotSwitch),
                onClick() {
                    if (api.disabled || cannotSwitch) return;
                    const nextIdx = curIdx < maxIdx ? curIdx + 1 : minIdx;
                    service.send({
                        type: "VIEW.SET",
                        view: VIEW_ORDER[nextIdx]!,
                    });
                },
            });
        },

        getPrevTriggerProps(props: ViewProps = {}) {
            const view: DateView = props.view ?? api.view;
            const defaultLabel =
                view === "year"
                    ? "Previous decade"
                    : view === "month"
                      ? "Previous year"
                      : "Previous month";
            return normalize({
                ...parts.prevTrigger.attrs,
                type: "button",
                dir: api.dir,
                disabled: api.disabled,
                "aria-label": translations?.prevTrigger?.(view) ?? defaultLabel,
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
            const defaultLabel =
                view === "year"
                    ? "Next decade"
                    : view === "month"
                      ? "Next year"
                      : "Next month";
            return normalize({
                ...parts.nextTrigger.attrs,
                type: "button",
                dir: api.dir,
                disabled: api.disabled,
                "aria-label": translations?.nextTrigger?.(view) ?? defaultLabel,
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
                onPointerLeave() {
                    if (api.selectionMode === "range") {
                        service.send({ type: "HOVER.SET", value: null });
                    }
                },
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
            // In multi-month grids, an outside-range copy of a date that is also
            // visible in another month must not create a duplicate tab stop; keep
            // tabIndex 0 on an outside copy only when no in-range copy is displayed.
            const focusable =
                state.focused &&
                (!state.outsideRange ||
                    props.value.compare(api.visibleRange.start) < 0 ||
                    props.value.compare(api.visibleRange.end) > 0);
            return normalize({
                ...parts.tableCellTrigger.attrs,
                id: `date-picker:${id}:day:${iso}`,
                role: "button",
                tabIndex: focusable ? 0 : -1,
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
                "data-in-hover-range": dataAttr(state.inHoveredRange),
                "data-hover-range-start": dataAttr(state.firstInHoveredRange),
                "data-hover-range-end": dataAttr(state.lastInHoveredRange),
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
