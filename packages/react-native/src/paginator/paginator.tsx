// The paginator: a row the registry styles, holding the page-size select with its label, the
// range label, and the first (optional), previous, next and last (optional) icon buttons, over the
// page and page size it keeps (there is no machine on React Native; `binding-core`'s arithmetic
// is the same). Angular Material's paginator is the model; M3 has none.

import { paginatorAnatomy } from "@pureform/anatomy";
import {
    DEFAULT_PAGE_SIZE,
    paginatorClampPage,
    paginatorPageSizes,
    paginatorRange,
    paginatorRangeLabel,
    paginatorSelection,
    paginatorSizeItems,
    paginatorTotalPages,
    providedTokensFromPaths,
} from "@pureform/binding-core";
import type {
    PaginatorPart,
    PaginatorRootOwnProps,
} from "@pureform/binding-core";
import { useMachine } from "@pureform/fsm-react-native";
import * as paginator from "@pureform/machines/paginator";
import { useId } from "react";
import type { ReactNode } from "react";

import { IconButton } from "../icon-button/icon-button";
import { useIcon } from "../icons";
import { testIdOf, withEngine } from "../parts";
import { ProvidedTokens } from "../provided-tokens";
import { Select } from "../select/select";
import type { SelectProps } from "../select/select";
import { useNativeSlotReader } from "../slot-props";
import type { InnerPropsOf, NativeSlotProps } from "../slot-props";
import { useComponentSlots } from "../styles";

function PaginatorIcon(props: {
    readonly role: "first" | "prev" | "next" | "last";
    readonly semantic: string;
    readonly fallback: string;
}): ReactNode {
    return useIcon("paginator", props.role, {
        semantic: props.semantic,
        fallback: props.fallback,
    });
}

/** What each part renders as, for its keyed `style` and `slotProps`. */
export interface PaginatorHosts {
    readonly firstTrigger: "View";
    readonly prevTrigger: "View";
    readonly nextTrigger: "View";
    readonly lastTrigger: "View";
    readonly root: "View";
    readonly pageSize: "View";
    readonly pageSizeLabel: "Text";
    readonly pageSizeSelect: "View";
    readonly rangeLabel: "Text";
    readonly actions: "View";
}

export interface PaginatorProps
    extends
        Omit<PaginatorRootOwnProps, "id" | "unstyled">,
        NativeSlotProps<PaginatorHosts> {
    /** The page size select's `style`, `slotProps`, `tokens`, `testId` and `menuProps`. */
    readonly selectProps?:
        | (InnerPropsOf<SelectProps> & {
              readonly menuProps?: SelectProps["menuProps"];
          })
        | undefined;
    readonly "aria-label"?: string | undefined;
}

type Trigger = "firstTrigger" | "prevTrigger" | "nextTrigger" | "lastTrigger";

function PaginatorImpl(props: PaginatorProps): ReactNode {
    const nativeSlots = useNativeSlotReader("paginator");
    const {
        styles: s,
        views: v,
        selected,
    } = useComponentSlots<PaginatorPart>(
        "paginator",
        paginatorSelection(props),
    );
    const count = Math.max(props.count ?? 0, 0);
    const machineId = useId();
    const service = useMachine(paginator.machine, {
        id: machineId,
        count,
        siblingCount: props.siblingCount,
        boundaryCount: props.boundaryCount,
        page: props.page,
        defaultPage: props.defaultPage ?? 1,
        pageSize: props.pageSize,
        defaultPageSize: props.defaultPageSize ?? DEFAULT_PAGE_SIZE,
        onPageChange: props.onPageChange,
        onPageSizeChange: props.onPageSizeChange,
    });
    const api = paginator.createApi(service);
    const pageSize = api.pageSize;
    const page = paginatorClampPage(api.page, count, pageSize);
    const pages = paginatorTotalPages(count, pageSize);
    const id = (part: PaginatorPart) =>
        testIdOf(paginatorAnatomy, part, props.testId);
    const slot = nativeSlots(props);
    const words = props.translations;
    const go = (next: number) => {
        const target = paginatorClampPage(next, count, pageSize);
        if (target !== page) api.setPage(target);
    };
    const choose = (size: number) => {
        if (size === pageSize) return;
        api.setPageSize(size);
    };
    const first = page <= 1;
    const last = page >= pages;
    const label = words?.itemsPerPage ?? "Items per page:";
    const trigger = (
        part: Trigger,
        name: string,
        glyph: ReactNode,
        disabled: boolean,
        to: number,
    ) => {
        const Slot = v[part];
        return (
            <Slot.View
                {...slot.props(part)}
                style={slot.style(part, s[part])}
                testID={id(part)}
            >
                <IconButton
                    aria-label={name}
                    icon={glyph}
                    mirrorIcon
                    testId={`${id(part)}-button`}
                    disabled={disabled || props.disabled}
                    onPress={() => go(to)}
                />
            </Slot.View>
        );
    };
    return (
        <v.root.View
            {...slot.props("root")}
            role="group"
            aria-label={props["aria-label"] ?? words?.rootLabel ?? "Pagination"}
            style={slot.style("root", s.root)}
            testID={id("root")}
        >
            {props.hidePageSize ? null : (
                <v.pageSize.View
                    {...slot.props("pageSize")}
                    style={slot.style("pageSize", s.pageSize)}
                    testID={id("pageSize")}
                >
                    <v.pageSizeLabel.Text
                        {...slot.props("pageSizeLabel")}
                        style={slot.style("pageSizeLabel", s.pageSizeLabel)}
                        testID={id("pageSizeLabel")}
                    >
                        {label}
                    </v.pageSizeLabel.Text>
                    <v.pageSizeSelect.View
                        {...slot.props("pageSizeSelect")}
                        style={slot.style("pageSizeSelect", s.pageSizeSelect)}
                        testID={id("pageSizeSelect")}
                    >
                        <ProvidedTokens
                            tokens={providedTokensFromPaths(
                                selected.providedTokens["pageSizeSelect"],
                            )}
                        >
                            <Select
                                {...props.selectProps}
                                variant="outlined"
                                density={props.density}
                                aria-label={label}
                                items={paginatorSizeItems(
                                    paginatorPageSizes(
                                        props.pageSizeOptions,
                                        pageSize,
                                    ),
                                )}
                                value={String(pageSize)}
                                disabled={props.disabled}
                                onValueChange={(details) => {
                                    const next = Number(details.value);
                                    if (next > 0) choose(next);
                                }}
                            />
                        </ProvidedTokens>
                    </v.pageSizeSelect.View>
                </v.pageSize.View>
            )}
            <v.rangeLabel.Text
                {...slot.props("rangeLabel")}
                aria-live="polite"
                style={slot.style("rangeLabel", s.rangeLabel)}
                testID={id("rangeLabel")}
            >
                {paginatorRangeLabel(
                    paginatorRange(page, pageSize, count),
                    words,
                )}
            </v.rangeLabel.Text>
            <v.actions.View
                {...slot.props("actions")}
                style={slot.style("actions", s.actions)}
                testID={id("actions")}
            >
                <ProvidedTokens
                    tokens={providedTokensFromPaths(
                        selected.providedTokens["actions"],
                    )}
                >
                    {props.showFirstLastButtons
                        ? trigger(
                              "firstTrigger",
                              words?.firstPage ?? "First page",
                              <PaginatorIcon
                                  role="first"
                                  semantic="firstPage"
                                  fallback="«"
                              />,
                              first,
                              1,
                          )
                        : null}
                    {trigger(
                        "prevTrigger",
                        words?.previousPage ?? "Previous page",
                        <PaginatorIcon
                            role="prev"
                            semantic="chevronStart"
                            fallback="‹"
                        />,
                        first,
                        page - 1,
                    )}
                    {trigger(
                        "nextTrigger",
                        words?.nextPage ?? "Next page",
                        <PaginatorIcon
                            role="next"
                            semantic="chevronEnd"
                            fallback="›"
                        />,
                        last,
                        page + 1,
                    )}
                    {props.showFirstLastButtons
                        ? trigger(
                              "lastTrigger",
                              words?.lastPage ?? "Last page",
                              <PaginatorIcon
                                  role="last"
                                  semantic="lastPage"
                                  fallback="»"
                              />,
                              last,
                              pages,
                          )
                        : null}
                </ProvidedTokens>
            </v.actions.View>
        </v.root.View>
    );
}

/** The paginator (Angular Material's; M3 has none): `<Paginator count={95} defaultPageSize={10} />`. */
export const Paginator = withEngine(PaginatorImpl, "Paginator");
