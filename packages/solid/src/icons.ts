// Platform-agnostic runtime icon context and override types for Solid 2.

import { EMPTY_PROVIDER_ICONS } from "@pureform/binding-core";
import type { IconRenderProps, ProviderIcons } from "@pureform/binding-core";
import type { ResolvedIcon } from "@pureform/styling";
import {
    type Accessor,
    createContext,
    type Element as SolidElement,
} from "solid-js";

/** A runtime icon override in Solid: a component or render function receiving `IconRenderProps`,
 *  or portable `ResolvedIcon` data. Solid elements are single-instance host nodes, so provider
 *  overrides use functions (`() => <MyIcon />`) to give each consumer its own reactive instance. */
export type SolidIconOverride =
    | ((props: IconRenderProps) => SolidElement)
    | ResolvedIcon;

/** Runtime icon map accepted by `<PureformProvider icons={...}>` in Solid. */
export type SolidProviderIcons = ProviderIcons<SolidIconOverride>;

export const IconContext = createContext<Accessor<SolidProviderIcons>>(
    () => EMPTY_PROVIDER_ICONS as SolidProviderIcons,
);
