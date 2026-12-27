// The shared floating button and the panel it opens: a modal side sheet with the settings that
// restyle the whole page and an app selector. It lives in the root layout, outside every app's
// own layout, so it stays put while the apps navigate.

import { css } from "$css";
import { PureformProvider } from "@pureform/solid-web";
import { Avatar } from "@pureform/solid-web/avatar";
import { Button } from "@pureform/solid-web/button";
import { ChipSet } from "@pureform/solid-web/chip-set";
import { ColorPicker } from "@pureform/solid-web/color-picker";
import { Fab } from "@pureform/solid-web/fab";
import { IconButton } from "@pureform/solid-web/icon-button";
import { List } from "@pureform/solid-web/list";
import { SideSheet } from "@pureform/solid-web/side-sheet";
import { Tabs } from "@pureform/solid-web/tabs";
import { Text } from "@pureform/solid-web/text";
import type { JSX } from "@solidjs/web";
import { useLocation } from "@tanstack/solid-router";
import {
    createEffect,
    createMemo,
    createSignal,
    createUniqueId,
    For,
    Show,
    untrack,
} from "solid-js";

import { APPS, appAt } from "../apps";
import {
    COLORS,
    DENSITIES,
    DIRECTIONS,
    FONTS,
    INDICATIONS,
    isHexColor,
    MOTIONS,
    SCHEMES,
    SHAPES,
} from "../lib/settings";
import type { Settings } from "../lib/settings";
import { Glyph } from "../ui/icons";
import { useSettings } from "./settings";
import { swatchTheme } from "./theme";

// The button sits at the bottom of the inline end, centered over the column an app's own FAB
// takes (a 56dp FAB, 16dp from the edge), and above it and an app's navigation bar (80dp, on
// compact screens) when the page has them: an app marks its FAB `data-app-fab` and its bar
// `data-bottom-bar`.
const FAB_HEIGHT = "token(spacing.12) + token(spacing.2)";
const NAVIGATION_BAR_HEIGHT = "token(spacing.16) + token(spacing.4)";
const fab = css({
    position: "fixed",
    zIndex: "raised",
    insetInlineEnd: "calc(token(spacing.4) + token(spacing.2))",
    bottom: "4",
    "html:has([data-app-fab]) &": {
        bottom: `calc(${FAB_HEIGHT} + token(spacing.4) * 2)`,
    },
    mdDown: {
        "html:has([data-bottom-bar]) &": {
            bottom: `calc(${NAVIGATION_BAR_HEIGHT} + token(spacing.4))`,
        },
        "html:has([data-bottom-bar]):has([data-app-fab]) &": {
            bottom: `calc(${NAVIGATION_BAR_HEIGHT} + ${FAB_HEIGHT} + token(spacing.4) * 2)`,
        },
    },
});

const sheetBody = css({
    display: "flex",
    flexDirection: "column",
    paddingInline: "0",
    overflow: "hidden",
});

const tabs = css({
    display: "flex",
    flexDirection: "column",
    flex: "1",
    minHeight: "0",
});

const panel = css({
    flex: "1",
    minHeight: "0",
    overflowY: "auto",
    paddingInline: "6",
    paddingBlock: "4",
});

const sections = css({ display: "grid", gap: "6" });

const section = css({ display: "grid", gap: "3" });

const swatches = css({ display: "flex", flexWrap: "wrap", gap: "2" });

const sheetActions = css({ justifyContent: "flex-end" });

type Option<V extends string> = { readonly value: V; readonly label: string };

/** One setting as a row of filter chips, one of them selected. */
function ChipSetting<K extends keyof Settings>(props: {
    label: string;
    setting: K;
    options: readonly Option<Settings[K] & string>[];
}): JSX.Element {
    const { settings, update } = useSettings();
    const id = createUniqueId();
    return (
        <section class={section}>
            <Text textStyle="titleSmall" as="h3" id={id}>
                {props.label}
            </Text>
            <ChipSet
                selectable="single"
                aria-labelledby={id}
                value={[settings()[props.setting] as string]}
                onValueChange={(details) => {
                    const next = details.value[0];
                    if (next)
                        update({
                            [props.setting]: next,
                        } as Partial<Settings>);
                }}
                items={props.options.map((option) => ({
                    value: option.value,
                    label: option.label,
                    icon:
                        settings()[props.setting] === option.value ? (
                            <Glyph name="check" />
                        ) : undefined,
                }))}
            />
        </section>
    );
}

/** The color setting: a swatch per palette, each drawn by the theme it would apply (a nested
 *  provider), and a color picker for any seed. */
function ColorSetting(): JSX.Element {
    const { settings, update } = useSettings();
    const id = createUniqueId();
    const current = () =>
        COLORS.find((color) => color.value === settings().color)!;
    return (
        <section class={section}>
            <Text textStyle="titleSmall" as="h3" id={id}>
                Color
            </Text>
            {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a labelled row of toggle buttons: none of the suggested elements (address, details, fieldset, hgroup, optgroup) fit, and a fieldset would bring its default border and padding */}
            <div class={swatches} role="group" aria-labelledby={id}>
                <For each={COLORS}>
                    {(color) => (
                        <PureformProvider
                            theme={swatchTheme(color, settings().customSeed)}
                        >
                            <IconButton
                                variant="filled"
                                aria-label={color.label}
                                aria-pressed={
                                    settings().color === color.value
                                        ? "true"
                                        : "false"
                                }
                                icon={
                                    settings().color === color.value ? (
                                        <Glyph name="check" />
                                    ) : color.value === "custom" ? (
                                        <Glyph name="palette" />
                                    ) : undefined
                                }
                                onClick={() => update({ color: color.value })}
                            />
                        </PureformProvider>
                    )}
                </For>
            </div>
            <Text textStyle="bodySmall">
                {current().value === "baseline"
                    ? "Baseline: the config's own palette, in the stylesheet"
                    : current().value === "teal"
                      ? "Teal: a named theme compiled into the stylesheet"
                      : `${current().label}: generated in the browser from ${
                            current().seed ?? settings().customSeed
                        }`}
            </Text>
            <ColorPicker
                label="Custom seed"
                defaultValue={untrack(() => settings().customSeed)}
                swatches={COLORS.flatMap((color) =>
                    color.seed ? [color.seed.toLowerCase()] : [],
                )}
                eyeDropperLabel="Pick a seed from the screen"
                onValueChangeEnd={(details) => {
                    if (isHexColor(details.value))
                        update({ color: "custom", customSeed: details.value });
                }}
            />
        </section>
    );
}

function SettingsTab(): JSX.Element {
    return (
        <div class={sections}>
            <ChipSetting
                label="Color scheme"
                setting="scheme"
                options={SCHEMES}
            />
            <ColorSetting />
            <ChipSetting label="Shape" setting="shape" options={SHAPES} />
            <ChipSetting
                label="Density"
                setting="density"
                options={DENSITIES}
            />
            <ChipSetting label="Font" setting="font" options={FONTS} />
            <ChipSetting label="Direction" setting="dir" options={DIRECTIONS} />
            <ChipSetting label="Motion" setting="motion" options={MOTIONS} />
            <ChipSetting
                label="Indication"
                setting="indication"
                options={INDICATIONS}
            />
        </div>
    );
}

function AppsTab(): JSX.Element {
    const location = useLocation();
    // A memo, so the items (and their rows) are made again only when the app changes, not on
    // every navigation within it.
    const current = createMemo(() => appAt(location().pathname)?.href ?? "/");
    return (
        <List
            items={[
                {
                    value: "/",
                    headline: "All apps",
                    supportingText: "The launcher",
                    leading: (
                        <Avatar color="secondary">
                            <Glyph name="apps" />
                        </Avatar>
                    ),
                    href: "/",
                    selected: current() === "/",
                },
                ...APPS.map((app) => ({
                    value: app.href,
                    headline: app.name,
                    supportingText: app.description,
                    leading: (
                        <Avatar color={app.color}>
                            <Glyph name={app.icon} />
                        </Avatar>
                    ),
                    href: app.href,
                    selected: current() === app.href,
                })),
            ]}
        />
    );
}

/** The floating button and its panel. */
export function SettingsPanel(): JSX.Element {
    const { reset } = useSettings();
    const location = useLocation();
    const [open, setOpen] = createSignal(false);
    // The panel's tabs mount when it first opens, and stay, so they slide out with the sheet.
    const [opened, setOpened] = createSignal(false);
    const [tab, setTab] = createSignal<string | null>("settings");
    let button: HTMLElement | undefined;

    // Choosing an app navigates; the panel closes behind it.
    createEffect(
        () => location().pathname,
        () => {
            setOpen(false);
        },
    );

    return (
        <>
            <Fab
                ref={(element: HTMLElement) => {
                    button = element;
                }}
                class={{ root: fab }}
                size="small"
                variant="surface"
                icon={<Glyph name="tune" />}
                aria-label="Settings and apps"
                aria-haspopup="dialog"
                aria-expanded={open() ? "true" : "false"}
                onClick={() => {
                    setOpened(true);
                    setOpen(true);
                }}
                data-testid="settings-button"
            />
            <SideSheet
                open={open()}
                onOpenChange={(details) => setOpen(details.open)}
                finalFocusEl={() => button ?? null}
                testId="settings"
                headline="Settings"
                closeIcon={<Glyph name="close" />}
                class={{ body: sheetBody, actions: sheetActions }}
                body={
                    <Show when={opened()}>
                        <Tabs
                            aria-label="Panel"
                            value={tab()}
                            onValueChange={(details) => setTab(details.value)}
                            class={{ root: tabs, content: panel }}
                            items={[
                                {
                                    value: "settings",
                                    label: "Settings",
                                    icon: <Glyph name="palette" />,
                                    content: <SettingsTab />,
                                },
                                {
                                    value: "apps",
                                    label: "Apps",
                                    icon: <Glyph name="apps" />,
                                    content: <AppsTab />,
                                },
                            ]}
                        />
                    </Show>
                }
                actions={
                    <>
                        <Button
                            variant="text"
                            label="Reset"
                            icon={<Glyph name="restart" />}
                            onClick={() => reset()}
                        />
                        <Button label="Done" onClick={() => setOpen(false)} />
                    </>
                }
            />
        </>
    );
}
