// The radio group: Root on `@pureform/machines/radio-group` (an unstyled element around the
// radios), each radio as the preset draws it (Item, a `<label>` around a native radio laid over
// its ring and dot), and the ready-made RadioGroup over them. The binding owns the form reset and
// the fieldset rule.

import { radioAnatomy, radioGroupAnatomy } from "@pureform/anatomy";
import {
    RADIO_GROUP_ROOT_PROPS,
    RADIO_PROPS,
    radioSelection,
} from "@pureform/binding-core";
import type {
    RadioGroupContentProps,
    RadioGroupItem,
    RadioGroupRootOwnProps,
    RadioGroupVariantProps,
    RadioOwnProps,
} from "@pureform/binding-core";
import {
    connectRadioGroupWeb,
    overDefaults,
    radioGroupMachineProps,
    radioGroupResetValue,
    radioGroupRootProps,
    radioInputProps,
    radioInputs,
    radioItemProps,
    radioRingProps,
    setRadioDefaults,
    syncRadioInputs,
} from "@pureform/binding-web";
import type { RadioGroupWebApi } from "@pureform/binding-web";
import type { Indication } from "@pureform/binding-web/indication";
import { normalizeReactProps, useMachine } from "@pureform/fsm-react-web";
import * as radioGroup from "@pureform/machines/radio-group";
import {
    type ElementType,
    type ReactNode,
    useCallback,
    useId,
    useLayoutEffect,
    useRef,
    useState,
} from "react";

import { useControllable } from "../controllable";
import { useFieldsetDisabled, useFormReset } from "../form";
import { useItemInteractionSources } from "../interaction";
import type { ItemInteractionSources } from "../interaction";
import { createPartContext } from "../part-context";
import { useComponent, useSlotProps } from "../parts";
import type { ComponentScope, InnerPropsOf, SlotKeyedProps } from "../parts";
import { combinePartProps, omitProps } from "../props";
import type { PartProps } from "../props";
import { useDirection, useComponentState } from "../provider";

/** What Root shares with its radios. */
interface RadioGroupContextValue {
    readonly scope: ComponentScope<typeof radioGroupAnatomy>;
    readonly api: RadioGroupWebApi;
    /** The group's variants, every radio's defaults. */
    readonly variants: RadioGroupVariantProps;
    /** Puts the radios back to the controlled value after a click; see `ItemInput`. Stable. */
    readonly restoreInputs: () => void;
    readonly sources: ItemInteractionSources;
    /** The group's indication, every radio's. */
    readonly indication: Indication | undefined;
}

/** What a radio shares with its parts. */
interface RadioContextValue {
    readonly scope: ComponentScope<typeof radioAnatomy>;
    readonly item: radioGroup.ItemProps;
}

const groupContext = createPartContext<RadioGroupContextValue>("RadioGroup");
const itemContext = createPartContext<RadioContextValue>("RadioGroup", "Item");

/** Root's props: the radios' variants, the machine's props (`value`, `name`,
 *  `disabled`, …), `testId`, `as`, and the element's own props. Name the group with `aria-label`
 *  or `aria-labelledby`. */
export interface RadioGroupRootProps
    extends
        Omit<PartProps, keyof RadioGroupRootOwnProps>,
        RadioGroupRootOwnProps {
    /** Another element or component to render instead of `<div>`. */
    readonly as?: ElementType | undefined;
}

/** A radio's props: its value, variants over the group's, `testId` and `unstyled` for its parts,
 *  `as`, and the element's own props. */
export interface RadioGroupItemProps
    extends Omit<PartProps, keyof RadioOwnProps>, RadioOwnProps {
    /** Another element or component to render instead of `<label>`. */
    readonly as?: ElementType | undefined;
}

/** A radio part's props: the element's own, and the part's `unstyled`. */
export interface RadioGroupPartProps extends PartProps {
    readonly unstyled?: boolean | undefined;
}

/** The group's root: an element with `role="radiogroup"` that runs the machine and shares it with
 *  its radios. The preset styles its orientation independently of the radios. */
function Root(props: RadioGroupRootProps): ReactNode {
    const id = useId();
    const dir = useDirection();
    const { defaults } = useComponentState();
    const orientation =
        (props.orientation ?? defaults.radioGroup?.orientation) === "horizontal"
            ? "horizontal"
            : "vertical";
    const value = useControllable<"value", string | null>(
        "RadioGroup",
        "value",
        props,
    );
    const [root, setRoot] = useState<HTMLElement | null>(null);
    const fieldsetDisabled = useFieldsetDisabled(root);
    const sources = useItemInteractionSources();
    const service = useMachine(radioGroup.machine, {
        id,
        ...sources.machineProps,
        dir,
        ...radioGroupMachineProps(props, fieldsetDisabled),
        orientation,
        ...value.machineProps,
    });
    const api = connectRadioGroupWeb(service, normalizeReactProps);
    // The form follows the first radio, which also names a form outside the group's.
    const [firstInput, setFirstInput] = useState<HTMLInputElement | null>(null);
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- follows the first radio after every render; the same element bails out of the update
    useLayoutEffect(() => {
        // oxlint-disable-next-line react/set-state-in-effect -- follows the first radio after every render; the same element bails out of the update
        setFirstInput(radioInputs(root)[0] ?? null);
    });
    useFormReset(firstInput, {
        resetsTo: value.resetsTo ?? null,
        writeDefault: (_, resetsTo) =>
            setRadioDefaults(root, resetsTo as string | null),
        onBeforeReset: value.beforeReset,
        onReset: () =>
            value.reset(() =>
                service.send({
                    type: "SET_VALUE",
                    value: radioGroupResetValue(value.defaultValue),
                    isTrusted: true,
                }),
            ),
    });
    // The controlled value as last committed, read after a click rather than captured by it.
    const control = useRef({
        root,
        controlled: value.controlled,
        value: value.value,
    });
    useLayoutEffect(() => {
        control.current = {
            root,
            controlled: value.controlled,
            value: value.value,
        };
    });
    const restoreInputs = useCallback(() => {
        const { root: element, controlled, value: current } = control.current;
        if (controlled && current !== undefined) {
            syncRadioInputs(element, current);
        }
    }, []);
    const scope = useComponent(radioGroupAnatomy, {
        selection: { orientation: props.orientation },
        testId: props.testId,
        unstyled: props.unstyled,
    });
    const { as, ...rest } = omitProps(props, RADIO_GROUP_ROOT_PROPS);
    return (
        <groupContext.Provider
            value={{
                scope,
                api,
                variants: {
                    color: props.color,
                    density: props.density,
                },
                restoreInputs,
                sources,
                indication: props.indication,
            }}
        >
            {scope.render("root", {
                element: "div",
                as,
                machine: radioGroupRootProps(api.getRootProps()),
                ref: setRoot as (element: HTMLElement | null) => void,
                props: rest,
            })}
        </groupContext.Provider>
    );
}

/** A radio: a `<label>` around its native radio, so its touch target checks it. */
function Item(props: RadioGroupItemProps): ReactNode {
    const { api, variants, sources, indication } = groupContext.use("Item");
    const source = sources.item(props.value, props.interactionSource);
    const item = {
        value: props.value,
        disabled: props.disabled,
        invalid: props.invalid,
    };
    const scope = useComponent(radioAnatomy, {
        selection: radioSelection(variants, props),
        testId: props.testId,
        unstyled: props.unstyled,
        indication,
        interactionSource: source,
    });
    const { as, ...rest } = omitProps(props, RADIO_PROPS);
    return (
        <itemContext.Provider value={{ scope, item }}>
            {scope.render("root", {
                element: "label",
                as,
                machine: radioItemProps(api.getItemProps(item)),
                states: { pressed: api.getItemState(item).active },
                props: rest,
            })}
        </itemContext.Provider>
    );
}

/** The 48px touch target around a radio. Empty. */
function ItemTouchTarget({
    unstyled,
    ...props
}: RadioGroupPartProps): ReactNode {
    const { scope } = itemContext.use("ItemTouchTarget");
    return scope.render("touchTarget", { element: "span", unstyled, props });
}

/** The native radio, invisible over the ring: it takes every interaction, submits with the form,
 *  and is what assistive technology reads, so name it here (`aria-label`). */
function ItemInput({ unstyled, ...props }: RadioGroupPartProps): ReactNode {
    const { api, restoreInputs } = groupContext.use("ItemInput");
    const { scope, item } = itemContext.use("ItemInput");
    // The browser checks the radio on a click before the machine hears of it. Once the machine
    // has sent the change and told the owner, a controlled group's radios are put back to the
    // value last committed; the owner's update, if any, then moves them with the machine.
    const onClick = () => {
        queueMicrotask(restoreInputs);
    };
    return scope.render("input", {
        element: "input",
        machine: combinePartProps([
            radioInputProps(api.getItemHiddenInputProps(item)),
            { onClick },
        ]),
        unstyled,
        props,
    });
}

/** The ring that holds the dot, hidden from assistive technology. */
function ItemRing({ unstyled, ...props }: RadioGroupPartProps): ReactNode {
    const { api } = groupContext.use("ItemRing");
    const { scope, item } = itemContext.use("ItemRing");
    return scope.render("ring", {
        element: "span",
        machine: radioRingProps(api.getItemControlProps(item)),
        unstyled,
        props,
    });
}

/** The dot, which the CSS shows when the radio is checked. Empty. */
function ItemDot({ unstyled, ...props }: RadioGroupPartProps): ReactNode {
    const { scope } = itemContext.use("ItemDot");
    return scope.render("dot", { element: "span", unstyled, props });
}

/** A row `<label>` pairing a radio control with its visible `Label`. */
function Option({ unstyled, ...props }: RadioGroupPartProps): ReactNode {
    const { scope } = groupContext.use("Option");
    return scope.render("item", { element: "label", unstyled, props });
}

/** The visible label beside a radio inside `Option`. */
function Label({ unstyled, ...props }: RadioGroupPartProps): ReactNode {
    const { scope } = groupContext.use("Label");
    return scope.render("label", { element: "span", unstyled, props });
}

type GroupKeyed = Omit<SlotKeyedProps<typeof radioGroupAnatomy>, "unstyled">;

/** The ready-made radio group's props: Root's, with `className`, `style` and `slotProps` keyed by
 *  the group's own parts (`root`, `item`, `label`), the radios as `items`, and `radioProps`, every
 *  radio's defaults. */
export interface RadioGroupProps
    extends
        Omit<RadioGroupRootProps, keyof GroupKeyed | "children">,
        GroupKeyed,
        Omit<RadioGroupContentProps<ReactNode>, "items"> {
    /** The radios, in order: each its data and its own `className`, `style`, `slotProps`,
     *  `unstyled` and `tokens`, over `radioProps`. */
    readonly items?: readonly RadioGroupEntry[] | undefined;
    /** Every radio's `className`, `style`, `slotProps`, `unstyled`, `testId` and `tokens`, keyed
     *  by the radio's parts: `{ className: { input: "…" }, tokens: { … } }`. An item's own
     *  `testId` wins. */
    readonly radioProps?: InnerPropsOf<typeof radioAnatomy> | undefined;
}

const NO_RADIO_PROPS: InnerPropsOf<typeof radioAnatomy> = {};

/** One radio of the ready-made group: its data, and its own customizing props, over `radioProps`. */
export type RadioGroupEntry = RadioGroupItem<ReactNode> &
    Omit<InnerPropsOf<typeof radioAnatomy>, "testId">;

/** One radio of the ready-made group, drawn with its defaults and its own customizing props. Each
 *  radio is its own component so its props merge before its parts read them. */
function RadioEntry({
    item,
    defaults,
    groupDisabled,
    optionSlot,
    labelSlot,
}: {
    readonly item: RadioGroupEntry;
    readonly defaults: InnerPropsOf<typeof radioAnatomy>;
    readonly groupDisabled: boolean | undefined;
    readonly optionSlot: object;
    readonly labelSlot: object;
}): ReactNode {
    const merged = overDefaults(defaults, {
        className: item.className,
        style: item.style,
        slotProps: item.slotProps,
        unstyled: item.unstyled,
        tokens: item.tokens,
    } as InnerPropsOf<typeof radioAnatomy>);
    const slot = useSlotProps(merged);
    const hasLabel = item.label !== undefined && item.label !== null;
    const control = (
        <Item
            {...slot("root")}
            as={hasLabel ? "span" : undefined}
            value={item.value}
            disabled={item.disabled}
            invalid={item.invalid}
            testId={item.testId ?? defaults.testId}
            tokens={merged.tokens}
            interactionSource={item.interactionSource}
            unstyled={merged.unstyled}
        >
            <ItemTouchTarget {...slot("touchTarget")} />
            <ItemInput aria-label={item["aria-label"]} {...slot("input")} />
            <ItemRing {...slot("ring")}>
                <ItemDot {...slot("dot")} />
            </ItemRing>
        </Item>
    );
    if (!hasLabel) return control;
    return (
        <Option
            data-disabled={item.disabled || groupDisabled ? "" : undefined}
            {...optionSlot}
        >
            {control}
            <Label {...labelSlot}>{item.label}</Label>
        </Option>
    );
}

/** The ready-made radio group: a radio per item, each with every part in the preset's structure,
 *  paired with its visible `label` when given. */
function ReadyMade(props: RadioGroupProps): ReactNode {
    const {
        className: _className,
        style: _style,
        slotProps: _slotProps,
        radioProps = NO_RADIO_PROPS,
        items,
        ...rootProps
    } = props;
    const group = useSlotProps(props);
    const optionSlot = group("item") as object;
    const labelSlot = group("label") as object;
    return (
        <Root {...rootProps} {...(group("root") as object)}>
            {(items ?? []).map((item) => (
                <RadioEntry
                    key={item.value}
                    item={item}
                    defaults={radioProps}
                    groupDisabled={props.disabled}
                    optionSlot={optionSlot}
                    labelSlot={labelSlot}
                />
            ))}
        </Root>
    );
}

/** Material's radio buttons in a group. Use it ready-made, `<RadioGroup name="size"
 *  aria-label="Size" items={[{ value: "s", label: "Small" }, …]} />`, or compose its parts:
 *  `RadioGroup.Root` holding `RadioGroup.Option` (with `Item` and `Label`) or bare `Item` per
 *  radio, each with `ItemTouchTarget`, `ItemInput`, and `ItemRing` holding `ItemDot`. */
export const RadioGroup = Object.assign(ReadyMade, {
    Root,
    Option,
    Label,
    Item,
    ItemTouchTarget,
    ItemInput,
    ItemRing,
    ItemDot,
});
