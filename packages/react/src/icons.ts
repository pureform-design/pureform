// Platform-agnostic runtime icon context and override types for React.

import { EMPTY_PROVIDER_ICONS } from "@pureform/binding-core";
import type { IconRenderProps, ProviderIcons } from "@pureform/binding-core";
import type { ResolvedIcon } from "@pureform/styling";
import { type ComponentType, createContext, type ReactNode } from "react";

/** A runtime icon override in React: an element/node, a component or render function receiving
 *  `IconRenderProps`, or portable `ResolvedIcon` data. */
export type ReactIconOverride =
    | ReactNode
    | ComponentType<IconRenderProps>
    | ResolvedIcon;

/** Runtime icon map accepted by `<PureformProvider icons={...}>` in React. */
export type ReactProviderIcons = ProviderIcons<ReactIconOverride>;

export const IconContext = createContext<ReactProviderIcons>(
    EMPTY_PROVIDER_ICONS as ReactProviderIcons,
);
