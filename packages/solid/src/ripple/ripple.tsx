// The ripple: Root, the layer the ripples draw in, on pureform's ripple machine. Placed inside a
// positioned surface, it grows a ripple from each press on the surface, classed with the preset's
// `ripple` slot, and draws none while motion is reduced.

import { rippleAnatomy } from "@pureform/anatomy";
import type { PartName } from "@pureform/anatomy";
import { rippleSelection } from "@pureform/binding-core";
import {
    attachRippleWeb,
    connectRippleWeb,
    RIPPLE_DOM_ROOT_PROPS,
    rippleDomMachineProps,
    styleRippleElement,
    syncRippleWeb,
} from "@pureform/binding-web";
import type { RippleDomRootOwnProps } from "@pureform/binding-web";
import {
    normalizeSolidProps,
    partRef,
    useMachine,
} from "@pureform/fsm-solid-web";
import * as ripple from "@pureform/machines/ripple";
import type { JSX, ValidComponent } from "@solidjs/web";
import {
    createEffect,
    createMemo,
    createUniqueId,
    merge,
    omit,
} from "solid-js";

import { useReducedMotion } from "../motion";
import { useComponent } from "../parts";
import { combinePartProps } from "../props";
import type { PartProps } from "../props";

/** The ripple's props: the machine's (`disabled`, `centered`, `effect`, …), the tokens, `testId`
 *  and `unstyled`, `as`, and the element's own props. */
export interface RippleProps
    extends
        Omit<PartProps, keyof RippleDomRootOwnProps>,
        RippleDomRootOwnProps {
    /** Another element or component to render instead of `<span>`. */
    readonly as?: ValidComponent | undefined;
    /** Layer props and decorative ink styling/identifying attributes; the renderer owns ink geometry. */
    /** The ink has no keyed `class` or `style` (those are the layer element's own), so its
     *  `slotProps` take them. */
    readonly slotProps?: {
        readonly [P in PartName<typeof rippleAnatomy>]?: PartProps;
    };
}

/** The ripple's root: an empty layer over its surface, hidden from assistive technology. */
function Root(props: RippleProps): JSX.Element {
    const id = createUniqueId();
    const reducedMotion = useReducedMotion();
    const scope = useComponent(rippleAnatomy, {
        selection: () => rippleSelection(props),
        testId: () => props.testId,
        unstyled: () => props.unstyled,
    });
    const inkCustomization = merge(() => props.slotProps?.ripple ?? {});
    const inkProps = scope.part("ripple", { props: inkCustomization });
    const service = useMachine(ripple.machine, () => {
        const { getSurfaceEl: _getSurfaceEl, ...machineProps } =
            rippleDomMachineProps(props);
        return {
            id,
            reducedMotion: reducedMotion(),
            ...machineProps,
        };
    });
    const layerRef = partRef(service, "layer");
    let getSurfaceEl: ((layer: HTMLElement) => HTMLElement | null) | undefined;
    createEffect(
        () => props.getSurfaceEl,
        (fn) => {
            getSurfaceEl = fn;
            syncRippleWeb(service);
        },
    );
    createEffect(
        () => service,
        (s) =>
            attachRippleWeb(s, {
                decorateElement: (element) =>
                    styleRippleElement(element, inkProps),
                getSurfaceEl: (layer) =>
                    getSurfaceEl ? getSurfaceEl(layer) : null,
            }),
    );
    const api = createMemo(() =>
        connectRippleWeb(service, normalizeSolidProps),
    );
    const rest = omit(props, "as", "slotProps", ...RIPPLE_DOM_ROOT_PROPS);
    const rootProps = merge(() =>
        combinePartProps([props.slotProps?.root, rest]),
    );
    return scope.render("root", {
        element: "span",
        as: () => props.as,
        machine: () => api().getLayerProps(),
        ref: layerRef,
        props: rootProps,
    });
}

/** Material's press ripple: put `<Ripple />` inside a positioned surface (`position: relative`),
 *  and each press on the surface ripples. The ripple's color is the surface's text color. */
export const Ripple = Object.assign(Root, { Root });
