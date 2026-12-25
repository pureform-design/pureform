// Runtime icon provider types and helpers shared across React, Solid, and React Native bindings.

import type {
    ComponentName,
    IconName,
    IconRoleOf,
    ResolvedIcon,
} from "@pureform/styling";

/** Props passed to function-form runtime icon overrides. */
export interface IconRenderProps {
    readonly filled?: boolean | undefined;
    readonly size?: number | undefined;
    readonly color?: string | undefined;
    readonly className?: string | undefined;
}

/** Composite components composed from primitives that expose icon roles outside `CoreConfig.components`. */
export interface CompositeComponentIcons {
    readonly copyButton: "copy" | "copied";
}

/** Component names accepted by `useIcon` and `<PureformProvider icons={{ components }}>`,
 *  including both registered spec components and built-in composite components. */
export type IconComponentName = ComponentName | keyof CompositeComponentIcons;

/** Valid icon role names for a registered or composite component. */
export type IconRoleFor<C extends IconComponentName> =
    C extends keyof CompositeComponentIcons
        ? CompositeComponentIcons[C]
        : C extends ComponentName
          ? IconRoleOf<C>
          : never;

/** Per-component icon overrides keyed by component name and icon role. */
export type ComponentIconOverrides<TEntry> = {
    readonly [C in IconComponentName]?: {
        readonly [R in IconRoleFor<C>]?: TEntry;
    };
};

/** Runtime icon overrides accepted by `<PureformProvider icons={...}>`.
 *  Top-level keys override semantic icons; `components` overrides specific component roles. */
export type ProviderIcons<TEntry> = string extends IconName
    ? {
          readonly [name: string]:
              | TEntry
              | ComponentIconOverrides<TEntry>
              | undefined;
          readonly components?: ComponentIconOverrides<TEntry> | undefined;
      }
    : { readonly [K in IconName]?: TEntry } & {
          readonly components?: ComponentIconOverrides<TEntry> | undefined;
      };

/** Empty icon map used when no provider supplies icon overrides. */
export const EMPTY_PROVIDER_ICONS: ProviderIcons<never> = Object.freeze(
    {},
) as ProviderIcons<never>;

/** Shallow-merges nested provider icon maps: top-level semantic keys merge with inner winning,
 *  and `components` merges one level per component name. */
export const mergeProviderIcons = <TEntry>(
    outer: ProviderIcons<TEntry>,
    inner: ProviderIcons<TEntry> | undefined,
): ProviderIcons<TEntry> => {
    if (!inner) return outer;
    const outerRecord = outer as Readonly<Record<string, unknown>>;
    const innerRecord = inner as Readonly<Record<string, unknown>>;
    const merged: Record<string, unknown> = { ...outerRecord, ...innerRecord };
    const outerComponents = outerRecord.components as
        | Readonly<Record<string, Readonly<Record<string, unknown>>>>
        | undefined;
    const innerComponents = innerRecord.components as
        | Readonly<Record<string, Readonly<Record<string, unknown>>>>
        | undefined;
    if (outerComponents || innerComponents) {
        const nextComponents: Record<string, Record<string, unknown>> = {};
        if (outerComponents) {
            for (const [cmp, roles] of Object.entries(outerComponents)) {
                nextComponents[cmp] = { ...roles };
            }
        }
        if (innerComponents) {
            for (const [cmp, roles] of Object.entries(innerComponents)) {
                nextComponents[cmp] = { ...nextComponents[cmp], ...roles };
            }
        }
        merged.components = nextComponents;
    }
    return merged as ProviderIcons<TEntry>;
};

/** Looks up a runtime provider override for a component role, falling back to its semantic name. */
export const lookupProviderIcon = <TEntry>(
    icons: ProviderIcons<TEntry>,
    component: string,
    role: string,
    semantic: string = role,
): TEntry | undefined => {
    const record = icons as Readonly<Record<string, unknown>>;
    const components = Object.hasOwn(record, "components")
        ? (record.components as
              | Readonly<Record<string, Readonly<Record<string, TEntry>>>>
              | undefined)
        : undefined;
    const compRoles =
        components && Object.hasOwn(components, component)
            ? components[component]
            : undefined;
    const componentOverride =
        compRoles && Object.hasOwn(compRoles, role)
            ? compRoles[role]
            : undefined;
    if (componentOverride !== undefined) return componentOverride;
    if (semantic === "components" || !Object.hasOwn(record, semantic)) {
        return undefined;
    }
    return record[semantic] as TEntry | undefined;
};

/** Type guard for portable `ResolvedIcon` data passed as a runtime override. */
export const isResolvedIcon = (value: unknown): value is ResolvedIcon =>
    typeof value === "object" &&
    value !== null &&
    "paths" in value &&
    "viewBox" in value &&
    Array.isArray((value as ResolvedIcon).paths) &&
    typeof (value as ResolvedIcon).viewBox === "string";
