// The switch: Root on `@pureform/machines/switch`, its parts as the preset draws them (a native
// checkbox with `role="switch"` laid over the track, the state layer and handle inside the track,
// and an optional icon in the handle), and the ready-made Switch over them. The binding owns the
// form reset and the fieldset rule.

import { switchControlAnatomy } from "@pureform/anatomy";
import {
    SWITCH_CONTENT_PROPS,
    SWITCH_INPUT_LABEL_PROPS,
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
import { normalizeSolidProps, useMachine } from "@pureform/fsm-solid-web";
import * as switchControl from "@pureform/machines/switch";
import type { JSX, ValidComponent } from "@solidjs/web";
import {
    type Accessor,
    createEffect,
    createMemo,
    createSignal,
    createUniqueId,
    flush,
    omit,
    untrack,
} from "solid-js";

import { useControllable } from "../controllable";
import { useFieldsetDisabled, useFormReset } from "../form";
import { useOwnInteractionSource } from "../interaction";
import { createPartContext } from "../part-context";
import { createSlotProps, Present, useComponent } from "../parts";
import type { ComponentScope, SlotKeyedProps } from "../parts";
import { combinePartProps } from "../props";
import type { PartProps } from "../props";
import { useDirection } from "../provider";

type Anatomy = typeof switchControlAnatomy;

/** What Root shares with its parts. */
interface SwitchContextValue {
    readonly scope: ComponentScope<Anatomy>;
    readonly api: Accessor<SwitchWebApi>;
    readonly readOnly: Accessor<boolean | undefined>;
    readonly setInput: (input: HTMLInputElement) => void;
}

const context = createPartContext<SwitchContextValue>("Switch");

/** Root's props: the variants and tokens, the machine's props (`checked`, `disabled`, `name`,
 *  …), `testId` and `unstyled` for every part, `as`, and the element's own props. */
export interface SwitchRootProps
    extends Omit<PartProps, keyof SwitchRootOwnProps>, SwitchRootOwnProps {
    /** Another element or component to render instead of `<label>`. */
    readonly as?: ValidComponent | undefined;
}

/** A part's props: the element's own, and the part's `unstyled`. */
export interface SwitchPartProps extends PartProps {
    readonly unstyled?: boolean | undefined;
}

/** The switch's root: a `<label>` around the native input, so its touch target toggles it. */
function Root(props: SwitchRootProps): JSX.Element {
    const id = createUniqueId();
    const dir = useDirection();
    const checked = useControllable("Switch", "checked", props);
    const [input, setInput] = createSignal<HTMLInputElement | undefined>(
        undefined,
        { ownedWrite: true },
    );
    const fieldsetDisabled = useFieldsetDisabled(input);
    const source = useOwnInteractionSource(() => props.interactionSource);
    const service = useMachine(switchControl.machine, () => ({
        id,
        interactionSource: source(),
        dir: dir(),
        ...switchMachineProps(props, fieldsetDisabled()),
        ...checked.machineProps(),
    }));
    const api = createMemo(() =>
        connectSwitchWeb(service, normalizeSolidProps),
    );
    createEffect(
        () => [input(), api().checked] as const,
        ([el, state]) => {
            if (el) syncCheckedInput(el, state);
        },
    );
    useFormReset(input, {
        resetsTo: () => switchNativeDefault(checked.resetsTo()),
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
    const scope = useComponent(switchControlAnatomy, {
        selection: () => switchSelection(props),
        testId: () => props.testId,
        unstyled: () => props.unstyled,
        indication: () => props.indication,
        interactionSource: source,
    });
    const rest = omit(props, "as", ...SWITCH_ROOT_PROPS);
    return (
        <context.Provider
            value={{
                scope,
                api,
                readOnly: () => props.readOnly,
                setInput,
            }}
        >
            {scope.render("root", {
                element: "label",
                as: () => props.as,
                machine: () => api().getRootProps(),
                states: () => ({
                    pressed: api().pressed,
                }),
                props: rest,
            })}
        </context.Provider>
    );
}

/** The 48px touch target around the control. Empty. */
function TouchTarget(props: SwitchPartProps): JSX.Element {
    const { scope } = context.use("TouchTarget");
    const rest = omit(props, "unstyled");
    return scope.render("touchTarget", {
        element: "span",
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The native checkbox with `role="switch"`, invisible over the track: it takes every
 *  interaction, submits with the form, and is what assistive technology reads, so name it here
 *  (`aria-label`). */
function Input(props: SwitchPartProps): JSX.Element {
    const { scope, api, readOnly, setInput } = context.use("Input");
    // The browser toggles the input on a click before the machine hears of it. Once the machine
    // has sent the change and the owner's update has applied, the input is put back to the
    // machine's state, so a controlled switch the owner didn't change doesn't move.
    const onClick = (event: MouseEvent) => {
        const input = event.currentTarget as HTMLInputElement;
        queueMicrotask(() => {
            flush();
            syncCheckedInput(
                input,
                untrack(() => api().checked),
            );
        });
    };
    const rest = omit(props, "unstyled");
    return scope.render("input", {
        element: "input",
        machine: () =>
            combinePartProps([
                switchInputProps(api().getHiddenInputProps(), readOnly()),
                { onClick },
            ]),
        ref: (element) => setInput(element as HTMLInputElement),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The track, which holds the state layer and the handle, hidden from assistive technology. */
function Track(props: SwitchPartProps): JSX.Element {
    const { scope, api } = context.use("Track");
    const rest = omit(props, "unstyled");
    return scope.render("track", {
        element: "span",
        machine: () => api().getControlProps(),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The circle behind the handle that shows hover, focus, and press. Empty. */
function StateLayer(props: SwitchPartProps): JSX.Element {
    const { scope } = context.use("StateLayer");
    const rest = omit(props, "unstyled");
    return scope.render("stateLayer", {
        element: "span",
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The handle, which slides along the track and grows when on. */
function Handle(props: SwitchPartProps): JSX.Element {
    const { scope, api } = context.use("Handle");
    const rest = omit(props, "unstyled");
    return scope.render("handle", {
        element: "span",
        machine: () => api().getThumbProps(),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The handle's icon, shown while the switch is on. Render it only when there's an icon. */
function Icon(props: SwitchPartProps): JSX.Element {
    const { scope } = context.use("Icon");
    const rest = omit(props, "unstyled");
    return scope.render("icon", {
        element: "span",
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The ready-made switch's props: Root's, with `class`, `style`, and `slotProps` keyed by part,
 *  and the handle's icon. `aria-label`, `aria-labelledby`, and `aria-describedby` go on the
 *  input. */
export interface SwitchProps
    extends
        Omit<SwitchRootProps, keyof SlotKeyedProps<Anatomy> | "children">,
        SlotKeyedProps<Anatomy>,
        SwitchContentProps<JSX.Element> {}

const READY_MADE_PROPS = [
    "class",
    "style",
    "slotProps",
    ...SWITCH_INPUT_LABEL_PROPS,
    ...SWITCH_CONTENT_PROPS,
] as const;

/** The ready-made switch: every part, in the preset's structure; the icon only when given. */
function ReadyMade(props: SwitchProps): JSX.Element {
    const slots = createSlotProps(props);
    const own = omit(props, ...READY_MADE_PROPS) as SwitchRootProps;
    // The root's slot props are an element's, whose `id` also takes `false`.
    const root = slots("root") as object;
    const touchTarget = slots("touchTarget");
    const input = slots("input");
    const track = slots("track");
    const stateLayer = slots("stateLayer");
    const handle = slots("handle");
    const icon = slots("icon");
    return (
        <Root {...own} {...root}>
            <TouchTarget {...touchTarget} />
            <Input
                aria-label={props["aria-label"]}
                aria-labelledby={props["aria-labelledby"]}
                aria-describedby={props["aria-describedby"]}
                {...input}
            />
            <Track {...track}>
                <StateLayer {...stateLayer} />
                <Handle {...handle}>
                    <Present value={props.icon}>
                        {(content) => <Icon {...icon}>{content()}</Icon>}
                    </Present>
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
