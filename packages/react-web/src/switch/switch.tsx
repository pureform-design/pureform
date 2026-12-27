// The switch: Root on `@pureform/machines/switch`, its parts as the preset draws them (a native
// checkbox with `role="switch"` laid over the track, the state layer and handle inside the track,
// and an optional icon in the handle), and the ready-made Switch over them. The binding owns the
// form reset and the fieldset rule.

import { switchControlAnatomy } from "@pureform/anatomy";
import {
    isPresent,
    SWITCH_ROOT_PROPS,
    switchSelection,
} from "@pureform/binding-core";
import type {
    SwitchContentProps,
    SwitchRootOwnProps,
} from "@pureform/binding-core";
import {
    connectSwitchWeb,
    switchInputProps,
    switchMachineProps,
    switchNativeDefault,
    syncCheckedInput,
} from "@pureform/binding-web";
import type { SwitchWebApi } from "@pureform/binding-web";
import { normalizeReactProps, useMachine } from "@pureform/fsm-react-web";
import * as switchControl from "@pureform/machines/switch";
import {
    type ElementType,
    type MouseEvent,
    type ReactNode,
    useCallback,
    useId,
    useLayoutEffect,
    useRef,
    useState,
} from "react";

import { useControllable } from "../controllable";
import { useFieldsetDisabled, useFormReset } from "../form";
import { useOwnInteractionSource } from "../interaction";
import { createPartContext } from "../part-context";
import { useComponent, useSlotProps } from "../parts";
import type { ComponentScope, SlotKeyedProps } from "../parts";
import { combinePartProps, omitProps } from "../props";
import type { PartProps } from "../props";
import { useDirection } from "../provider";

type Anatomy = typeof switchControlAnatomy;

/** What Root shares with its parts. */
interface SwitchContextValue {
    readonly scope: ComponentScope<Anatomy>;
    readonly api: SwitchWebApi;
    readonly readOnly: boolean | undefined;
    readonly setInput: (input: HTMLInputElement | null) => void;
    /** Puts the input back to the controlled value after a click; see `Input`. Stable. */
    readonly restoreInput: (input: HTMLInputElement) => void;
}

const context = createPartContext<SwitchContextValue>("Switch");

/** Root's props: the variants and tokens, the machine's props (`checked`, `disabled`, `name`,
 *  …), `testId` and `unstyled` for every part, `as`, and the element's own props. */
export interface SwitchRootProps
    extends Omit<PartProps, keyof SwitchRootOwnProps>, SwitchRootOwnProps {
    /** Another element or component to render instead of `<label>`. */
    readonly as?: ElementType | undefined;
}

/** A part's props: the element's own, and the part's `unstyled`. */
export interface SwitchPartProps extends PartProps {
    readonly unstyled?: boolean | undefined;
}

/** The switch's root: a `<label>` around the native input, so its touch target toggles it. */
function Root(props: SwitchRootProps): ReactNode {
    const id = useId();
    const dir = useDirection();
    const checked = useControllable<"checked", boolean>(
        "Switch",
        "checked",
        props,
    );
    const [input, setInput] = useState<HTMLInputElement | null>(null);
    const fieldsetDisabled = useFieldsetDisabled(input);
    const source = useOwnInteractionSource(props.interactionSource);
    const service = useMachine(switchControl.machine, {
        id,
        interactionSource: source,
        dir,
        ...switchMachineProps(props, fieldsetDisabled),
        ...checked.machineProps,
    });
    const api = connectSwitchWeb(service, normalizeReactProps);
    useLayoutEffect(() => {
        if (input) syncCheckedInput(input, api.checked);
    }, [input, api.checked]);
    useFormReset(input, {
        resetsTo: switchNativeDefault(checked.resetsTo),
        onBeforeReset: checked.beforeReset,
        onReset: () =>
            checked.reset(() =>
                service.send({
                    type: "CHECKED.SET",
                    checked: checked.defaultValue ?? false,
                    isTrusted: true,
                }),
            ),
    });
    // The controlled value as last committed, read after a click rather than captured by it.
    const control = useRef({
        controlled: checked.controlled,
        value: checked.value,
    });
    useLayoutEffect(() => {
        control.current = {
            controlled: checked.controlled,
            value: checked.value,
        };
    });
    const restoreInput = useCallback((element: HTMLInputElement) => {
        const { controlled, value } = control.current;
        if (controlled && value !== undefined) syncCheckedInput(element, value);
    }, []);
    const scope = useComponent(switchControlAnatomy, {
        selection: switchSelection(props),
        testId: props.testId,
        unstyled: props.unstyled,
        indication: props.indication,
        interactionSource: source,
    });
    const { as, ...rest } = omitProps(props, SWITCH_ROOT_PROPS);
    return (
        <context.Provider
            value={{
                scope,
                api,
                readOnly: props.readOnly,
                setInput,
                restoreInput,
            }}
        >
            {scope.render("root", {
                element: "label",
                as,
                machine: api.getRootProps(),
                states: { pressed: api.pressed },
                props: rest,
            })}
        </context.Provider>
    );
}

/** The 48px touch target around the control. Empty. */
function TouchTarget({ unstyled, ...props }: SwitchPartProps): ReactNode {
    const { scope } = context.use("TouchTarget");
    return scope.render("touchTarget", { element: "span", unstyled, props });
}

/** The native checkbox with `role="switch"`, invisible over the track: it takes every
 *  interaction, submits with the form, and is what assistive technology reads, so name it here
 *  (`aria-label`). */
function Input({ unstyled, ...props }: SwitchPartProps): ReactNode {
    const { scope, api, readOnly, setInput, restoreInput } =
        context.use("Input");
    // The browser toggles the input on a click before the machine hears of it. Once the machine
    // has sent the change and told the owner, a controlled input is put back to the value last
    // committed; the owner's update, if any, then moves it with the machine.
    const onClick = (event: MouseEvent<HTMLInputElement>) => {
        const element = event.currentTarget;
        queueMicrotask(() => restoreInput(element));
    };
    return scope.render("input", {
        element: "input",
        machine: combinePartProps([
            switchInputProps(api.getHiddenInputProps(), readOnly),
            { onClick },
        ]),
        ref: setInput as (element: HTMLElement | null) => void,
        unstyled,
        props,
    });
}

/** The track, which holds the state layer and the handle, hidden from assistive technology. */
function Track({ unstyled, ...props }: SwitchPartProps): ReactNode {
    const { scope, api } = context.use("Track");
    return scope.render("track", {
        element: "span",
        machine: api.getControlProps(),
        unstyled,
        props,
    });
}

/** The circle behind the handle that shows hover, focus, and press. Empty. */
function StateLayer({ unstyled, ...props }: SwitchPartProps): ReactNode {
    const { scope } = context.use("StateLayer");
    return scope.render("stateLayer", { element: "span", unstyled, props });
}

/** The handle, which slides along the track and grows when on. */
function Handle({ unstyled, ...props }: SwitchPartProps): ReactNode {
    const { scope, api } = context.use("Handle");
    return scope.render("handle", {
        element: "span",
        machine: api.getThumbProps(),
        unstyled,
        props,
    });
}

/** The handle's icon, shown while the switch is on. Render it only when there's an icon. */
function Icon({ unstyled, ...props }: SwitchPartProps): ReactNode {
    const { scope } = context.use("Icon");
    return scope.render("icon", { element: "span", unstyled, props });
}

/** The ready-made switch's props: Root's, with `className`, `style`, and `slotProps` keyed by
 *  part, and the handle's icon. `aria-label`, `aria-labelledby`, and `aria-describedby` go on the
 *  input. */
export interface SwitchProps
    extends
        Omit<SwitchRootProps, keyof SlotKeyedProps<Anatomy> | "children">,
        SlotKeyedProps<Anatomy>,
        SwitchContentProps<ReactNode> {}

/** The ready-made switch: every part, in the preset's structure; the icon only when given. */
function ReadyMade(props: SwitchProps): ReactNode {
    const slot = useSlotProps(props);
    const {
        className: _className,
        style: _style,
        slotProps: _slotProps,
        "aria-label": ariaLabel,
        "aria-labelledby": ariaLabelledBy,
        "aria-describedby": ariaDescribedBy,
        icon,
        ...rootProps
    } = props;
    return (
        <Root {...rootProps} {...slot("root")}>
            <TouchTarget {...slot("touchTarget")} />
            <Input
                aria-label={ariaLabel}
                aria-labelledby={ariaLabelledBy}
                aria-describedby={ariaDescribedBy}
                {...slot("input")}
            />
            <Track {...slot("track")}>
                <StateLayer {...slot("stateLayer")} />
                <Handle {...slot("handle")}>
                    {isPresent(icon) ? (
                        <Icon {...slot("icon")}>{icon}</Icon>
                    ) : null}
                </Handle>
            </Track>
        </Root>
    );
}

/** Material's switch. Use it ready-made, `<Switch name="wifi" aria-label="Wi-Fi" />`, or compose
 *  its parts under `Switch.Root`: `TouchTarget`, `Input`, and `Track` holding `StateLayer` and
 *  `Handle` (with an optional `Icon`). */
export const Switch = Object.assign(ReadyMade, {
    Root,
    TouchTarget,
    Input,
    Track,
    StateLayer,
    Handle,
    Icon,
});
