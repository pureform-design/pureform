// The chip set: Root, a row of chips (`chipSetAnatomy`) that wraps or scrolls on one line, on
// `@pureform/machines/button-group` when selectable; its Chip, a chip in the set's variants and
// selection; and the ready-made ChipSet over them.

import { chipSetAnatomy } from "@pureform/anatomy";
import type { chipAnatomy } from "@pureform/anatomy";
import {
    CHIP_SET_CONTENT_PROPS,
    CHIP_SET_ROOT_PROPS,
    chipSetChipVariants,
    chipSetSelection,
} from "@pureform/binding-core";
import type {
    ChipSetContentProps,
    ChipSetItem,
    ChipSetRootOwnProps,
} from "@pureform/binding-core";
import {
    buttonGroupRootProps,
    chipSetMachineProps,
    connectButtonGroupWeb,
    overDefaults,
    toggleGroupItemProps,
} from "@pureform/binding-web";
import type { ButtonGroupWebApi } from "@pureform/binding-web";
import { normalizeSolidProps, useMachine } from "@pureform/fsm-solid-web";
import * as toggleGroup from "@pureform/machines/button-group";
import type { JSX, ValidComponent } from "@solidjs/web";
import {
    type Accessor,
    createMemo,
    createUniqueId,
    For,
    merge,
    omit,
    untrack,
} from "solid-js";

import { Chip } from "../chip/chip";
import type { ChipProps } from "../chip/chip";
import { useControllable } from "../controllable";
import { createPartContext } from "../part-context";
import { createSlotProps, useComponent } from "../parts";
import type { InnerPropsOf, SlotKeyedProps } from "../parts";
import { callEventHandler, isEventHandler } from "../props";
import type { PartProps } from "../props";
import { useDirection } from "../provider";

/** What Root shares with its chips. */
interface ChipSetContextValue {
    readonly api: Accessor<ButtonGroupWebApi>;
    readonly props: ChipSetRootProps;
}

const context = createPartContext<ChipSetContextValue>("ChipSet");

/** Root's props: the set's `singleLine` and own `tokens`, the chips' variants, the selection
 *  (`selectable`, `value`, …), `testId`, `as`, and the element's own props. Name the set with
 *  `aria-label` or `aria-labelledby`. */
export interface ChipSetRootProps
    extends Omit<PartProps, keyof ChipSetRootOwnProps>, ChipSetRootOwnProps {
    /** Another element or component to render instead of `<div>`. */
    readonly as?: ValidComponent | undefined;
}

/** A chip in the set: a chip's props, and its value in a selectable set. */
export type ChipSetChipProps = ChipProps & {
    readonly value?: string | undefined;
};

/** The set's root, a `<div role="group">` that runs the toggle group when selectable. */
function Root(props: ChipSetRootProps): JSX.Element {
    const id = createUniqueId();
    const dir = useDirection();
    const value = useControllable("ChipSet", "value", props);
    const service = useMachine(toggleGroup.machine, () => ({
        id: props.id ?? id,
        dir: dir(),
        ...chipSetMachineProps(props),
        ...value.machineProps(),
    }));
    const api = createMemo(() =>
        connectButtonGroupWeb(service, normalizeSolidProps),
    );
    const scope = useComponent(chipSetAnatomy, {
        selection: () => chipSetSelection(props),
        testId: () => props.testId,
        unstyled: () => props.unstyled,
    });
    const rest = omit(props, "as", ...CHIP_SET_ROOT_PROPS);
    return (
        <context.Provider value={{ api, props }}>
            {scope.render("root", {
                element: "div",
                as: () => props.as,
                machine: () =>
                    props.selectable
                        ? buttonGroupRootProps(api().getRootProps())
                        : { role: "group" },
                props: rest,
            })}
        </context.Provider>
    );
}

/** A chip in the set, in its variants and, given a `value` in a selectable set, a filter chip
 *  on the set's selection. */
function SetChip(props: ChipSetChipProps): JSX.Element {
    const { api, props: set } = context.use("Chip");
    const item = () =>
        props.value === undefined
            ? undefined
            : { value: props.value, disabled: props.disabled };
    const variants = () => chipSetChipVariants(set, props);
    const selection = () => {
        const one = item();
        if (!set.selectable || !one) return {};
        const itemProps = toggleGroupItemProps(api(), one);
        const ownClick = (props as { onClick?: unknown }).onClick;
        const toggleClick = (itemProps as { onClick?: unknown }).onClick;
        return {
            ...itemProps,
            ...(isEventHandler(ownClick) && isEventHandler(toggleClick)
                ? {
                      onClick: (event: unknown) => {
                          callEventHandler(toggleClick, event);
                          callEventHandler(ownClick, event);
                      },
                  }
                : {}),
        };
    };
    const merged = merge(
        omit(props, "value"),
        {
            get variant() {
                return variants().variant;
            },
            get corner() {
                return variants().corner;
            },
            get selectedColor() {
                return variants().selectedColor;
            },
            get density() {
                return variants().density;
            },
            get disabled() {
                return props.disabled || set.disabled;
            },
            get indication() {
                return props.indication ?? set.indication;
            },
        },
        selection,
    );
    return <Chip {...(merged as unknown as ChipProps)} />;
}

type Keyed = SlotKeyedProps<typeof chipSetAnatomy>;

/** The ready-made set's props: Root's, with `class`, `style` and `slotProps` keyed by the set's
 *  own part (`root`), the chips as data, and `chipProps`, every chip's defaults. */
export interface ChipSetProps
    extends
        Omit<ChipSetRootProps, keyof Keyed | "children">,
        Keyed,
        Omit<ChipSetContentProps<JSX.Element>, "items"> {
    /** The chips, in order: each its data and its own `class`, `style`, `slotProps`, `unstyled`
     *  and `tokens`, over `chipProps`. */
    readonly items?: readonly ChipSetEntry[] | undefined;
    /** Every chip's `class`, `style`, `slotProps`, `unstyled`, `testId` and `tokens`, keyed by
     *  the chip's parts. An item's own `testId` wins. */
    readonly chipProps?: InnerPropsOf<typeof chipAnatomy> | undefined;
}

/** One chip of the ready-made set: its data, and its own customizing props, over `chipProps`. */
export type ChipSetEntry = ChipSetItem<JSX.Element> &
    Omit<InnerPropsOf<typeof chipAnatomy>, "testId">;

const READY_MADE_PROPS = [
    "class",
    "style",
    "slotProps",
    "chipProps",
    ...CHIP_SET_CONTENT_PROPS,
] as const;

const EMPTY_CUSTOM = {} as const;

const hasCustom = (item: ChipSetEntry): boolean =>
    item.class !== undefined ||
    item.style !== undefined ||
    item.slotProps !== undefined ||
    item.unstyled !== undefined ||
    item.tokens !== undefined;

/** The ready-made set: a chip per item, a filter chip in a selectable set. */
function ReadyMade(props: ChipSetProps): JSX.Element {
    // An entry per item, keyed by its value (else its index), so a chip follows its item's
    // changes rather than being made again.
    const entries = createMemo(() =>
        (props.items ?? []).map((item, index) => ({
            key: item.value ?? index,
            item,
        })),
    );
    const root = createSlotProps(props)("root");
    const own = omit(props, ...READY_MADE_PROPS) as ChipSetRootProps;
    return (
        <Root {...own} {...(root as object)}>
            <For each={entries()} keyed={(entry) => entry.key}>
                {(entry, index) => {
                    const item = () => entry().item;
                    const value = createMemo(
                        () =>
                            item().value ??
                            (props.selectable ? String(index()) : undefined),
                    );
                    const hasOnClick = createMemo(
                        () => item().onClick !== undefined,
                    );
                    const onClick = () => {
                        untrack(item).onClick?.();
                    };
                    const custom = createMemo(() => {
                        const current = item();
                        const defaults = props.chipProps;
                        if (!defaults && !hasCustom(current)) {
                            return EMPTY_CUSTOM as InnerPropsOf<
                                typeof chipAnatomy
                            >;
                        }
                        return overDefaults(defaults, {
                            class: current.class,
                            style: current.style,
                            slotProps: current.slotProps,
                            unstyled: current.unstyled,
                            tokens: current.tokens,
                        } as InnerPropsOf<typeof chipAnatomy>);
                    });
                    return (
                        <SetChip
                            class={custom().class}
                            style={custom().style}
                            slotProps={custom().slotProps}
                            unstyled={custom().unstyled}
                            tokens={custom().tokens}
                            testId={item().testId ?? props.chipProps?.testId}
                            value={value()}
                            label={item().label}
                            icon={item().icon}
                            trailingIcon={item().trailingIcon}
                            disabled={item().disabled}
                            onClick={hasOnClick() ? onClick : undefined}
                            interactionSource={item().interactionSource}
                        />
                    );
                }}
            </For>
        </Root>
    );
}

/** A set of Material chips. Use it ready-made, `<ChipSet selectable="multiple"
 *  aria-label="Filters" items={[{ label: "Vegan" }, { label: "Nut free" }]} />`, or compose it:
 *  `ChipSet.Root` holding `ChipSet.Chip`s, each with its `value` in a selectable set. */
export const ChipSet = Object.assign(ReadyMade, { Root, Chip: SetChip });
