// The select: Root on Zag's select machine, the field's parts as the preset draws them (a
// read-only combobox `<input>` in the text field's container, the arrow as its trailing icon),
// the list of options drawn as a menu, a hidden native `<select>` that submits, and the
// ready-made Select over them. The binding owns the form reset and the fieldset rule rather than
// Zag.

import { selectAnatomy, selectMenuAnatomy } from "@pureform/anatomy";
import type { PartName } from "@pureform/anatomy";
import {
    flattenEntries,
    hasEntryGroups,
    isPresent,
    SELECT_COLLECTION,
    SELECT_ROOT_PROPS,
    segmentEntries,
    selectMenuSelection,
    selectSummary,
    selectSelection,
    selectSupportingTextId,
} from "@pureform/binding-core";
import type {
    Direction,
    MenuScopeInstances,
    SelectContentProps,
    SelectEntry,
    SelectItem,
    SelectRootOwnProps,
    SelectValue,
    SelectValueKeys,
    SelectValueProps,
    Unstyled,
} from "@pureform/binding-core";
import {
    connectSelectWeb,
    markMenuGroupEdges,
    presentProps,
    scrollHighlightedOptionIntoView,
    selectHiddenSelectProps,
    selectInputProps,
    selectMachineProps,
    selectValueProps,
    stackPositioner,
    toZagValue,
} from "@pureform/binding-web";
import type { SelectWebApi, WebPortalProps } from "@pureform/binding-web";
import {
    normalizeReactProps,
    useMachine,
    usePartRef,
} from "@pureform/fsm-react-web";
import * as select from "@pureform/machines/select";
import {
    type ElementType,
    Fragment,
    type ReactNode,
    useCallback,
    useEffect,
    useId,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from "react";

import { useControllable } from "../controllable";
import { useExclusiveDropdown } from "../exclusive-dropdown";
import { useFieldsetDisabled, useFormReset } from "../form";
import { CheckIcon, DropDownArrow } from "../glyphs";
import { useIcon } from "../icons";
import { useItemInteractionSources } from "../interaction";
import type { ItemInteractionSources } from "../interaction";
import { createPartContext } from "../part-context";
import type { PartContext } from "../part-context";
import { useComponent, useSlotProps } from "../parts";
import type { ComponentScope, MenuScopeProps, SlotKeyedProps } from "../parts";
import { Portal } from "../portal";
import { usePresence } from "../presence";
import type { Presence } from "../presence";
import { omitProps } from "../props";
import type { PartProps } from "../props";
import { useDirection } from "../provider";
import { selectFieldParts } from "../select-field-parts";
import type { SelectFieldContext } from "../select-field-parts";
import { Separator } from "../separator";

function SelectIndicatorIcon(): ReactNode {
    return useIcon("select", "indicator", {
        semantic: "dropDown",
        fallback: <DropDownArrow />,
    });
}

function SelectCheckIcon(): ReactNode {
    return useIcon("select", "check", { fallback: <CheckIcon /> });
}

type Anatomy = typeof selectAnatomy;
type MenuAnatomy = typeof selectMenuAnatomy;

/** What Root shares with its parts. */
interface SelectContextValue {
    readonly scope: ComponentScope<Anatomy>;
    readonly menu: ComponentScope<MenuAnatomy>;
    readonly service: select.Service<SelectItem<ReactNode>>;
    readonly api: SelectWebApi<SelectItem<ReactNode>>;
    readonly dir: Direction;
    readonly entries: readonly SelectEntry<ReactNode>[];
    readonly items: readonly SelectItem<ReactNode>[];
    /** The supporting text's id, and the message it shows instead of its own. */
    readonly supportingTextId: string;
    readonly errorText: string | undefined;
    /** The field's text for the chosen options. */
    readonly valueText: string;
    readonly setHiddenSelect: (element: HTMLSelectElement | null) => void;
    readonly sources: ItemInteractionSources;
    readonly presence: Presence;
}

/** What an option shares with its parts. */
interface ItemContextValue {
    readonly item: SelectItem<ReactNode>;
}

const context = createPartContext<SelectContextValue>("Select");
const itemContext = createPartContext<ItemContextValue>("Select", "Item");

/** Root's props: the variants and tokens, the machine's props (`items`, `value`, `open`, `name`,
 *  …), `testId` and `unstyled` for the field's parts, `as`, and the element's own props. */
export type SelectRootProps = RootBaseProps & SelectValueProps;

interface RootBaseProps
    extends
        Omit<PartProps, keyof SelectRootOwnProps<ReactNode>>,
        Omit<SelectRootOwnProps<ReactNode>, SelectValueKeys> {
    /** Another element or component to render instead of `<div>`. */
    readonly as?: ElementType | undefined;
    /** The list's own props, drawn as a menu: `testId`, `unstyled`, and `tokens` (the ready-made
     *  also takes `className`, `style`, and `slotProps` keyed by the menu's parts, an option's
     *  also by option, `MenuScopeInstances`). */
    readonly menuProps?: SelectMenuProps | undefined;
}

export type { SelectValueProps };

/** The select's list's own props, keyed by the menu's parts (an option's also by option). */
export type SelectMenuProps = MenuScopeProps<
    MenuAnatomy,
    SelectItem<ReactNode>
>;

const NO_MENU_PROPS: SelectMenuProps = {};

/** A part's props: the element's own, and the part's `unstyled`. */
export interface SelectPartProps extends PartProps {
    readonly unstyled?: boolean | undefined;
}

/** An icon part's props: a part's, and `mirror` to flip it under `rtl`. */
export interface SelectIconProps extends SelectPartProps {
    readonly mirror?: boolean | undefined;
}

/** An option's props: the option, as data, and a part's. */
export interface SelectItemProps extends SelectPartProps {
    readonly item: SelectItem<ReactNode>;
}

const NO_ITEMS: readonly SelectEntry<ReactNode>[] = [];

/** The select's root, a `<div>` around the field, the supporting text, the hidden select, and
 *  the list. */
function Root(props: SelectRootProps): ReactNode {
    const id = useId();
    const dir = useDirection();
    const value = useControllable<"value", SelectValue>(
        "Select",
        "value",
        props as SelectRootOwnProps<ReactNode>,
    );
    const open = useControllable<"open", boolean>("Select", "open", props);
    const [hidden, setHidden] = useState<HTMLSelectElement | null>(null);
    const fieldsetDisabled = useFieldsetDisabled(hidden);
    const entries = props.items ?? NO_ITEMS;
    const items = useMemo(() => flattenEntries(entries), [entries]);
    const collection = useMemo(
        () =>
            select.collection<SelectItem<ReactNode>>({
                items,
                ...SELECT_COLLECTION,
            }),
        [items],
    );
    const sources = useItemInteractionSources();
    const service = useMachine(select.machine, {
        id,
        ...sources.machineProps,
        dir,
        collection,
        ...selectMachineProps(props, fieldsetDisabled),
        ...selectValueProps(value.machineProps, props.multiple),
        ...open.machineProps,
    }) as select.Service<SelectItem<ReactNode>>;
    const api = connectSelectWeb(service, normalizeReactProps);
    useExclusiveDropdown(api.open, () =>
        service.send({ type: "CLOSE", restoreFocus: false }),
    );
    const presence = usePresence(api.open, (surface) => {
        const positioner = service.parts.get<HTMLElement>("positioner");
        return positioner ? stackPositioner(positioner, surface) : undefined;
    });
    useFormReset(hidden, {
        resetsTo: value.resetsTo ?? (props.multiple ? [] : null),
        onBeforeReset: value.beforeReset,
        onReset: () => {
            const nextValue =
                toZagValue(
                    value.defaultValue ?? (props.multiple ? [] : null),
                ) ?? [];
            value.reset(() =>
                service.send({
                    type: "VALUE.SET",
                    value: nextValue,
                }),
            );
            // Browser form.reset() selects option 0 when no option has defaultSelected; sync the
            // hidden select to the effective value so controlled selections retained by the owner
            // stay intact while genuinely empty resets clear selectedIndex.
            if (hidden) {
                const effective = service.context.get("value");
                if (effective.length === 0) {
                    hidden.selectedIndex = -1;
                } else if (!props.multiple) {
                    hidden.value = effective[0] ?? "";
                } else {
                    const selected = new Set(effective);
                    for (const option of hidden.options) {
                        option.selected = selected.has(option.value);
                    }
                }
            }
        },
    });
    // An error blocks submitting, as the hidden select's custom validity.
    useEffect(() => {
        hidden?.setCustomValidity(props.error ?? "");
    }, [hidden, props.error]);
    // Clear selectedIndex after every commit while empty, since React reapplying value="" on a
    // <select> without a blank option leaves the first option selected in browsers.
    useLayoutEffect(() => {
        if (hidden && api.value.length === 0) {
            hidden.selectedIndex = -1;
        }
    });
    useEffect(() => {
        if (!api.open || api.highlightedValue === null) return;
        scrollHighlightedOptionIntoView(
            service.parts.get<HTMLElement>("content"),
        );
    }, [api.open, api.highlightedValue, service]);
    const scope = useComponent(selectAnatomy, {
        selection: selectSelection(props),
        testId: props.testId,
        unstyled: props.unstyled,
    });
    const menuProps = props.menuProps ?? NO_MENU_PROPS;
    const grouped = useMemo(() => hasEntryGroups(entries), [entries]);
    const menu = useComponent(selectMenuAnatomy, {
        selection: {
            ...selectMenuSelection({ ...props, grouped }),
            tokens: menuProps.tokens,
        },
        testId:
            menuProps.testId ??
            (typeof props.testId === "string" ? props.testId : undefined),
        unstyled: menuProps.unstyled as Unstyled<PartName<MenuAnatomy>>,
        indication: props.indication,
    });
    const {
        as,
        menuProps: _menuProps,
        ...rest
    } = omitProps(props, SELECT_ROOT_PROPS);
    return (
        <context.Provider
            value={{
                scope,
                menu,
                service,
                api,
                dir,
                entries,
                items,
                supportingTextId: selectSupportingTextId(props, id),
                errorText: props.error || undefined,
                valueText: props.summary
                    ? selectSummary(api.selectedItems, props.summary)
                    : api.valueAsString,
                setHiddenSelect: setHidden,
                sources,
                presence,
            }}
        >
            {scope.render("root", {
                element: "div",
                as,
                machine: api.getRootProps(),
                props: rest,
            })}
        </context.Provider>
    );
}

/** The filled or outlined box holding the icons, the input, and the label. */
function Container({ unstyled, ...props }: SelectPartProps): ReactNode {
    const { scope, service, api } = context.use("Container");
    const controlRef = usePartRef(service, "control");
    return scope.render("container", {
        element: "div",
        machine: api.getControlProps(),
        ref: controlRef,
        unstyled,
        props,
    });
}

/** The combobox: a read-only `<input>` showing the chosen option, which opens the list on a
 *  click, Enter, Space, or an arrow key, and changes the value with the arrow keys sideways. */
function Input({ unstyled, ...props }: SelectPartProps): ReactNode {
    const { scope, service, api, valueText } = context.use("Input");
    const triggerRef = usePartRef(service, "trigger");
    // RTL direction is handled natively by the select machine.
    return scope.render("input", {
        element: "input",
        machine: selectInputProps(api.getTriggerProps(), valueText, undefined),
        ref: triggerRef,
        unstyled,
        props,
    });
}

const field = selectFieldParts(
    context as unknown as PartContext<SelectFieldContext>,
    itemContext,
);

/** The floating label. */
const Label: (props: SelectPartProps) => ReactNode = field.Label;

/** An icon at the start of the field. Turn on Root's `leadingIcon` with it. */
const LeadingIcon: (props: SelectIconProps) => ReactNode = field.LeadingIcon;

/** Text before the value, shown once the label floats. Turn on Root's `prefixText` with it. */
const PrefixText: (props: SelectPartProps) => ReactNode = field.PrefixText;
/** Text after the value, shown once the label floats. Turn on Root's `suffixText` with it. */
const SuffixText: (props: SelectPartProps) => ReactNode = field.SuffixText;

/** Helper text under the field. With an `error`, it shows the error instead. */
const SupportingText: (props: SelectPartProps) => ReactNode =
    field.SupportingText;

/** Places the list under the field; hidden once it's closed and its exit animation is over. The
 *  registry doesn't style it. */
function Positioner({ unstyled, ...props }: SelectPartProps): ReactNode {
    const { menu, service, api, presence } = context.use("Positioner");
    const positionerRef = usePartRef(service, "positioner");
    return menu.render("positioner", {
        element: "div",
        machine: presentProps(api.getPositionerProps(), presence.present),
        ref: positionerRef,
        unstyled,
        props,
    });
}

/** The list of options, drawn as a menu. It stays while its exit animation runs. */
function Content({ unstyled, ...props }: SelectPartProps): ReactNode {
    const { menu, service, api, presence } = context.use("Content");
    const contentRef = usePartRef(service, "content");
    const ref = useCallback(
        (element: HTMLElement | null) => {
            contentRef(element);
            presence.ref(element);
            if (!element) return undefined;
            const stop = markMenuGroupEdges(element);
            return () => {
                stop();
                contentRef(null);
                presence.ref(null);
            };
        },
        // oxlint-disable-next-line react-hooks/exhaustive-deps -- presence.ref is the stable callback; presence itself is new each render
        [contentRef, presence.ref],
    );
    return menu.render("root", {
        element: "div",
        ref,
        machine: presentProps(api.getContentProps(), presence.present),
        unstyled,
        props,
    });
}

/** The arrow at the end, which turns over while the list is open. */
function TrailingIcon({
    unstyled,
    mirror,
    ...props
}: SelectIconProps): ReactNode {
    const { scope, api } = context.use("TrailingIcon");
    return scope.render("trailingIcon", {
        element: "span",
        machine: api.getIndicatorProps(),
        states: { mirrored: mirror },
        unstyled,
        props,
    });
}

/** The hidden native `<select>`, with an option per item: it submits the value, resets, validates
 *  `required`, and takes autofill. The registry doesn't style it. */
function HiddenSelect({ unstyled, ...props }: SelectPartProps): ReactNode {
    const { scope, service, api, items, setHiddenSelect } =
        context.use("HiddenSelect");
    const hiddenRef = usePartRef(service, "hiddenSelect");
    // A select shows its first option until told otherwise; with no value, nothing is selected
    // from the start, so `required` holds. The callback reads the value through a ref: a new
    // callback would detach and reattach the select as the value empties or fills, setting Root's
    // state and rendering it again.
    const empty = useRef(false);
    // oxlint-disable-next-line react/refs -- the latest value for callbacks that run after render, not read while rendering (the hidden select's callback ref)
    empty.current = api.value.length === 0;
    // oxlint-disable-next-line react/preserve-manual-memoization -- the package isn't built with React Compiler; this callback ref is memoized by hand
    const ref = useCallback(
        (element: HTMLElement | null) => {
            if (element instanceof HTMLSelectElement && empty.current)
                element.selectedIndex = -1;
            hiddenRef(element);
            setHiddenSelect(element as HTMLSelectElement | null);
        },
        // oxlint-disable-next-line react/preserve-manual-memoization -- the package isn't built with React Compiler; this callback ref is memoized by hand
        [hiddenRef, setHiddenSelect],
    );
    // oxlint-disable-next-line react/refs -- the callback reads the ref when it runs, after render
    return scope.render("hiddenSelect", {
        element: "select",
        machine: selectHiddenSelectProps(api.getHiddenSelectProps()),
        ref,
        unstyled,
        props: {
            ...props,
            children: items.map((item) => (
                <option
                    key={item.value}
                    value={item.value}
                    disabled={item.disabled}
                >
                    {item.label}
                </option>
            )),
        },
    });
}

/** A group's props: its `id`, which its label points at, and a part's. */
export interface SelectItemGroupProps extends SelectPartProps {
    readonly id: string;
    readonly labelled?: boolean | undefined;
}

/** A group label's props: the `id` of its group, and a part's. */
export interface SelectItemGroupLabelProps extends Omit<SelectPartProps, "id"> {
    readonly group: string;
}

/** A group of options, labelled by the ItemGroupLabel with its `id` as `group`. */
const ItemGroup: (props: SelectItemGroupProps) => ReactNode = field.ItemGroup;

/** A group's label. */
const ItemGroupLabel: (props: SelectItemGroupLabelProps) => ReactNode =
    field.ItemGroupLabel;

/** An option, drawn as a menu item; the highlighted one shows the hover state. */
const Item: (props: SelectItemProps) => ReactNode = field.Item;

/** A chosen option's check, in the option's leading place: unseen while the option isn't chosen,
 *  so the labels line up. Hidden from assistive technology (the option says `aria-selected`). */
function ItemLeading({ unstyled, ...props }: SelectPartProps): ReactNode {
    const { menu, api } = context.use("ItemLeading");
    const { item } = itemContext.use("ItemLeading");
    const chosen = api.getItemState({ item: item as never }).selected;
    const custom = isPresent(props.children);
    return menu.render("itemLeading", {
        element: "span",
        machine: { "aria-hidden": "true" },
        unstyled,
        props: {
            ...props,
            // Always drawn, so the labels line up; unseen until the option is chosen.
            style: {
                visibility: custom || chosen ? undefined : "hidden",
                ...props.style,
            },
            children: custom ? props.children : <SelectCheckIcon />,
        },
    });
}

/** An option's content (its label and supporting text). */
const ItemContent: (props: SelectPartProps) => ReactNode = field.ItemContent;

/** An option's label. */
const ItemLabel: (props: SelectPartProps) => ReactNode = field.ItemLabel;

/** An option's supporting text. */
const ItemSupportingText: (props: SelectPartProps) => ReactNode =
    field.ItemSupportingText;

/** An option's trailing icon or control. */
const ItemTrailing: (props: SelectIconProps) => ReactNode = field.ItemTrailing;

/** An option's trailing text. */
const ItemTrailingText: (props: SelectPartProps) => ReactNode =
    field.ItemTrailingText;

/** The ready-made select's props: Root's, with `className`, `style`, and `slotProps` keyed by the
 *  field's parts, and the label, supporting text, and icons as content. `aria-label`,
 *  `aria-labelledby`, and `aria-describedby` go on the combobox. */
export type SelectProps = Omit<
    RootBaseProps,
    | keyof SlotKeyedProps<Anatomy>
    | "children"
    | "leadingIcon"
    | "prefixText"
    | "suffixText"
> &
    SlotKeyedProps<Anatomy> &
    SelectContentProps<ReactNode> &
    SelectValueProps &
    WebPortalProps;

// Inside Root, so it can read whether an error shows and the options.
function ReadyMadeContent({ own }: { readonly own: SelectProps }): ReactNode {
    const multiple = own.multiple === true;
    const groupId = useId();
    const { entries, items, supportingTextId, errorText } = context.use("Root");
    const slot = useSlotProps(own);
    const menuSlot = useSlotProps<
        MenuAnatomy,
        never,
        MenuScopeInstances<SelectItem<ReactNode>>
    >(own.menuProps ?? NO_MENU_PROPS);
    const each =
        menuSlot.each("item") ||
        menuSlot.each("itemLeading") ||
        menuSlot.each("itemContent") ||
        menuSlot.each("itemLabel") ||
        menuSlot.each("itemSupportingText") ||
        menuSlot.each("itemTrailing") ||
        menuSlot.each("itemTrailingText");
    let drawn = 0;
    const showsSupporting =
        isPresent(own.supportingText) || errorText !== undefined;
    const segments = segmentEntries(entries);
    const hasGroups = hasEntryGroups(entries);
    const renderOption = (
        item: SelectItem<ReactNode>,
        groupDisabled?: boolean,
    ) => {
        const effective =
            groupDisabled && !item.disabled
                ? { ...item, disabled: true }
                : item;
        // oxlint-disable-next-line react/immutability -- counts the options drawn in this render, to index them in order
        const index = drawn++;
        const copy = each ? { index, item: effective } : undefined;
        const hasSupporting = isPresent(effective.supportingText);
        return (
            <Item
                key={effective.value}
                item={effective}
                {...menuSlot("item", copy)}
            >
                {multiple ? (
                    <ItemLeading {...menuSlot("itemLeading", copy)} />
                ) : null}
                {isPresent(effective.leading) ? (
                    <ItemLeading {...menuSlot("itemLeading", copy)}>
                        {effective.leading}
                    </ItemLeading>
                ) : null}
                {hasSupporting ? (
                    <ItemContent {...menuSlot("itemContent", copy)}>
                        <ItemLabel {...menuSlot("itemLabel", copy)}>
                            {effective.label}
                        </ItemLabel>
                        <ItemSupportingText
                            {...menuSlot("itemSupportingText", copy)}
                        >
                            {effective.supportingText}
                        </ItemSupportingText>
                    </ItemContent>
                ) : (
                    <ItemLabel {...menuSlot("itemLabel", copy)}>
                        {effective.label}
                    </ItemLabel>
                )}
                {isPresent(effective.trailing) ? (
                    <ItemTrailing {...menuSlot("itemTrailing", copy)}>
                        {effective.trailing}
                    </ItemTrailing>
                ) : null}
                {isPresent(effective.trailingText) ? (
                    <ItemTrailingText {...menuSlot("itemTrailingText", copy)}>
                        {effective.trailingText}
                    </ItemTrailingText>
                ) : null}
            </Item>
        );
    };
    return (
        <>
            <Container {...slot("container")}>
                {isPresent(own.leadingIcon) ? (
                    <LeadingIcon {...slot("leadingIcon")}>
                        {own.leadingIcon}
                    </LeadingIcon>
                ) : null}
                {isPresent(own.prefixText) ? (
                    <PrefixText {...slot("prefixText")}>
                        {own.prefixText}
                    </PrefixText>
                ) : null}
                <Input
                    aria-label={own["aria-label"]}
                    aria-labelledby={own["aria-labelledby"]}
                    aria-describedby={
                        own["aria-describedby"] ??
                        (showsSupporting ? supportingTextId : undefined)
                    }
                    {...slot("input")}
                />
                {isPresent(own.suffixText) ? (
                    <SuffixText {...slot("suffixText")}>
                        {own.suffixText}
                    </SuffixText>
                ) : null}
                <Label {...slot("label")}>{own.label}</Label>
                <TrailingIcon {...slot("trailingIcon")}>
                    {isPresent(own.trailingIcon) ? (
                        own.trailingIcon
                    ) : (
                        <SelectIndicatorIcon />
                    )}
                </TrailingIcon>
            </Container>
            {showsSupporting ? (
                <SupportingText {...slot("supportingText")}>
                    {own.supportingText}
                </SupportingText>
            ) : null}
            <HiddenSelect {...slot("hiddenSelect")} />
            <Portal
                disabled={own.portalled === false}
                container={own.portalContainer}
            >
                <Positioner {...menuSlot("positioner")}>
                    <Content {...menuSlot("root")}>
                        {items.length === 0 && isPresent(own.empty)
                            ? own.empty
                            : segments.map((seg, segIndex) => {
                                  if (seg.kind === "separator") {
                                      return (
                                          <Separator
                                              key={`sep-${segIndex}`}
                                              inset="middle"
                                          />
                                      );
                                  }
                                  const options = seg.items.map((item) =>
                                      renderOption(item, seg.disabled),
                                  );
                                  if (!hasGroups && seg.anonymous) {
                                      return (
                                          <Fragment key={`anon-${segIndex}`}>
                                              {options}
                                          </Fragment>
                                      );
                                  }
                                  const id = `${groupId}-${seg.id || segIndex}`;
                                  const labelled =
                                      !seg.anonymous && isPresent(seg.label);
                                  return (
                                      <ItemGroup
                                          key={id}
                                          {...menuSlot("itemGroup")}
                                          id={id}
                                          labelled={labelled}
                                      >
                                          {labelled ? (
                                              <ItemGroupLabel
                                                  group={id}
                                                  {...menuSlot(
                                                      "itemGroupLabel",
                                                  )}
                                              >
                                                  {seg.label}
                                              </ItemGroupLabel>
                                          ) : null}
                                          {options}
                                      </ItemGroup>
                                  );
                              })}
                    </Content>
                </Positioner>
            </Portal>
        </>
    );
}

/** The ready-made select: the field in the preset's structure (the leading icon and supporting
 *  text only when given, or while an error shows), the hidden select, and the list, its options
 *  under their group labels. */
function ReadyMade(props: SelectProps): ReactNode {
    const slot = useSlotProps(props);
    const {
        className: _className,
        style: _style,
        slotProps: _slotProps,
        "aria-label": _ariaLabel,
        "aria-labelledby": _ariaLabelledBy,
        "aria-describedby": _ariaDescribedBy,
        label: _label,
        supportingText: _supportingText,
        leadingIcon,
        trailingIcon: _trailingIcon,
        prefixText,
        suffixText,
        empty: _empty,
        portalled: _portalled,
        portalContainer: _portalContainer,
        ...rootProps
    } = props;
    return (
        <Root
            {...rootProps}
            leadingIcon={isPresent(leadingIcon) || undefined}
            prefixText={isPresent(prefixText) || undefined}
            suffixText={isPresent(suffixText) || undefined}
            // The root's slot props are an element's, whose `defaultValue` takes more types.
            {...(slot("root") as object)}
        >
            <ReadyMadeContent own={props} />
        </Root>
    );
}

/** Material's select. Use it ready-made, `<Select label="Size" name="size" items={[{ value: "s",
 *  label: "Small" }, …]} />`, or compose its parts under `Select.Root`: `Container` holding
 *  `LeadingIcon`, `PrefixText`, `Input`, `SuffixText`, `Label`, and `TrailingIcon`, then
 *  `SupportingText`, `HiddenSelect`, and `Positioner` holding `Content`, with an `Item` (holding an
 *  `ItemLabel`) per option; an `ItemGroup` holds an `ItemGroupLabel` and its options. */
export const Select = Object.assign(ReadyMade, {
    Root,
    Container,
    LeadingIcon,
    PrefixText,
    Input,
    SuffixText,
    Label,
    TrailingIcon,
    SupportingText,
    HiddenSelect,
    Positioner,
    Content,
    ItemGroup,
    ItemGroupLabel,
    Item,
    ItemLeading,
    ItemContent,
    ItemLabel,
    ItemSupportingText,
    ItemTrailing,
    ItemTrailingText,
});
