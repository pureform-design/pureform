# @pureform/solid

pureform's bindings for Solid 2: the provider, the style registry's hooks, the helpers
components build their parts from, and the components themselves (button, checkbox, switch, radio
group, chip, icon button, FAB, text inputs, overlays, tabs, navigation, and lists so far),
running pureform's zero-DOM state machines through `@pureform/fsm-solid-web`. Each component wires
its anatomy to a machine to the registry, and comes ready-made and as compound parts.

## Where it sits

```
@pureform/styling   anatomy   machines   binding-core, binding-web   (framework-free)
        │              │          │            │
        └──────────────┴────┬─────┴────────────┘
                            │
                    @pureform/solid  ──► @pureform/fsm-solid-web, @pureform/fsm-web, @pureform/fsm-core
                            │
          solid-js 2, @solidjs/web     (peers, pinned to the tested release candidate)
```

Anything that works without Solid lives in `@pureform/binding-core` (shared with
`@pureform/react`, and `@pureform/react-native` for what isn't the web's) or, when it is specific
to the web, in `@pureform/binding-web` (shared with `@pureform/react`: slot customization, runtime themes as CSS, drags and
swipes, the indication host, and web-only props such as dialogs' `initialFocusEl`, the ripple's
`getSurfaceEl` and the file upload's `File`); this package adds context, memos, effects, and
rendering. `@pureform/styling` and `@pureform/styling-web` are peers, so the app's generated
registry and the binding share one copy. The provider takes a web registry
(`AnyWebRegistry`, from `createWebRegistry`). See the [design doc](../../docs/design/component-architecture.md), §3, §5, §8, and §9.

## Architecture

| Module                                                                                                                                       | What it holds                                                                                                                                                                                                                  |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `provider.tsx`                                                                                                                               | `PureformProvider`, `usePureform`, `useRegistry`, `useDirection`, `useMotion`                                                                                                                                                  |
| `classes.ts`                                                                                                                                 | `useClasses`, `useClassFactory`, `useLazyClassFactory`                                                                                                                                                                         |
| `parts.tsx`                                                                                                                                  | `useComponent` (a component's classes and parts), `useUnstyledComponent` (parts the registry doesn't style), `createSlotProps`, `optionalPart`, `slotPartProps` (ready-made components)                                        |
| `props.ts`                                                                                                                                   | Solid's rules for merging a part's props: class arrays, style objects, `[handler, data]`                                                                                                                                       |
| `controllable.ts`                                                                                                                            | `useControllable`: controlled and uncontrolled props mapped onto a Zag machine                                                                                                                                                 |
| `form.ts`                                                                                                                                    | `useFormReset`, `useFieldsetDisabled`                                                                                                                                                                                          |
| `motion.ts`                                                                                                                                  | `useReducedMotion`                                                                                                                                                                                                             |
| `presence.ts`                                                                                                                                | `usePresence`: an overlay shown while open and while its exit animation runs                                                                                                                                                   |
| `icon-style.ts`                                                                                                                              | `useIconStyle`, and the context icon parts provide                                                                                                                                                                             |
| `provided-tokens.tsx`                                                                                                                        | `ProvidedTokens` and `useProvidedTokens`: token values handed to nested components (component-architecture.md §5.5); `useComponent` merges a component's share under its own tokens                                            |
| `part-context.ts`                                                                                                                            | `createPartContext`: the context Root shares with its parts, and the error outside Root                                                                                                                                        |
| `button/`                                                                                                                                    | `@pureform/solid/button`: `button.tsx` (the component), `index.ts`, `button.component.spec.tsx`                                                                                                                                |
| `checkbox/`                                                                                                                                  | `@pureform/solid/checkbox`: the same layout                                                                                                                                                                                    |
| `switch/`, `radio-group/`, `chip/`, `icon-button/`, `fab/`                                                                                   | The other components, in the same layout                                                                                                                                                                                       |
| `text-field/`, `text-area/`, `select/`, `tags-input/`, `autocomplete/`, `search-view/`, `date-picker/`, `docked-date-picker/`, `date-input/` | The text inputs, in the same layout                                                                                                                                                                                            |
| `tabs/`, `navigation-bar/`, `navigation-rail/`                                                                                               | Navigation, in the same layout                                                                                                                                                                                                 |
| `list/`, `list-item/`                                                                                                                        | The list and list item, in the same layout                                                                                                                                                                                     |
| `linear-progress/`, `circular-progress/`, `loading-indicator/`, `slider/`, `card/`, `search-bar/`, `app-bar/`, `ripple/`                     | Display components, in the same layout                                                                                                                                                                                         |
| `fade-through/`                                                                                                                              | The fade through, in the same layout                                                                                                                                                                                           |
| `avatar/`, `media/`, `separator/`, `scrim/`, `supporting-text/`, `text/`, `icon/`, `touch-target/`                                           | Single-part components: the export is Root itself                                                                                                                                                                              |
| `field/`, and `label/`, `input/`, `textarea/`, `description/`, `error-text/`                                                                 | Field in `field/field.tsx`, its context (`FieldContext`, `useField`) in `field/context.ts`, Input and Textarea's text in `field/plain-text.ts`; each piece in its own folder (`label/label.tsx`, …), which its subpath exports |
| `single-part.tsx`                                                                                                                            | `createSinglePart` (internal): a single-part component's Root                                                                                                                                                                  |
| `navigation.tsx`                                                                                                                             | `createNavigation` (internal): the navigation bar's and rail's parts and ready-made component                                                                                                                                  |
| `text-input.tsx`                                                                                                                             | `createTextInput` (internal): the text field's and text area's parts and ready-made component                                                                                                                                  |
| `interaction.ts`                                                                                                                             | `useOwnInteractionSource`, `itemInteractionSources`, `useInteractionHandlers` (internal): each component's source (the app's, or its own; one per item for composites), and the handlers a surface with no machine emits with  |
| `indication.tsx`                                                                                                                             | `createInteractionSource`, `useInteractionState`, `useIndication`; and (internal) how `useComponent` resolves the indication and wires each part the anatomy's indication entry names                                          |
| `pressable.ts`                                                                                                                               | `usePressable` (internal): the button machine for Root, shared by the chip, icon button, and FAB                                                                                                                               |
| `internal/zag/`                                                                                                                              | The Zag port (below)                                                                                                                                                                                                           |

```
Root ── useComponent(anatomy, { selection, testId, unstyled }) ──► useClasses ──► registry entry
  │          │
  │          └─ scope.render(part, { element, as, machine, states, props })
  │                 merges: machine props → data-scope/data-pf-part/data-testid → data-pf-* states
  │                         → registry class + token style → provider slotProps (owned keys
  │                         dropped) → user props → the machine's positioning style
  └─ context { scope, api } ──► Label, Icon, … call scope.render with their part
```

## Public API

### Binding repeated parts

`createSlotProps` resolves each requested part through the web customization resolver in
`@pureform/binding-web`, using a live `merge` for dynamic entries. Capture a part's props during
setup, then spread the result. A repeated part always supplies its instance accessor:

```tsx
const slots = createSlotProps(props);
const cell = slots("cell", () => ({
    value: props.value,
    selected: selected(),
}));
return <Cell {...cell} />;
```

The accessor is only read when customization needs an instance. `slots.each()` has been removed:
do not use reactive customization metadata to decide which accessors to install during setup.
Slots can change from plain values to per-instance functions and back without remounting parts.
Only provably static primitive entries bypass the live merge; getters and object-valued entries
keep the reactive path.

### Components

One subpath per component, so an app's bundle keeps only what it imports. Each export is the
ready-made component, with its compound parts as properties.

```tsx
import { Button } from "@pureform/solid/button";
import { Checkbox } from "@pureform/solid/checkbox";
import { Dialog } from "@pureform/solid/dialog";
import { Menu } from "@pureform/solid/menu";
import { Snackbar } from "@pureform/solid/snackbar";
import { Tabs } from "@pureform/solid/tabs";
import { NavigationBar } from "@pureform/solid/navigation-bar";
import { List } from "@pureform/solid/list";
import { ListItem } from "@pureform/solid/list-item";
import { Tooltip } from "@pureform/solid/tooltip";
import { Popover } from "@pureform/solid/popover";
import { RichTooltip } from "@pureform/solid/rich-tooltip";

<Button label="Save" icon={<SaveIcon />} variant="tonal" type="submit" />
<Button
    label="Bold"
    defaultSelected={false} // a toggle: aria-pressed, onSelectedChange({ selected })
    class={{ root: ["wide", { busy: saving() }], label: "caps" }}
    style={{ root: { "margin-top": "8px" } }}
    testId="bold" // bold-root, bold-label, …
    slotProps={{ icon: { title: "B" } }}
    unstyled={{ label: true }}
/>
<Button.Root variant="text" onClick={save}>
    <Button.TouchTarget />
    <Button.Icon mirror><ArrowIcon /></Button.Icon>
    <Button.Label>Next</Button.Label>
</Button.Root>

<Checkbox name="terms" aria-label="Accept the terms" defaultChecked />
<Checkbox checked={agreed()} onCheckedChange={(d) => setAgreed(d.checked === true)} />
<Switch name="wifi" aria-label="Wi-Fi" icon={<CheckIcon />} />
<RadioGroup
    name="size"
    aria-label="Size"
    defaultValue="m"
    items={[{ value: "s", label: "Small" }, { value: "m", label: "Medium" }]}
/>
<Chip label="Vegan" defaultSelected={false} /> // a filter chip
<IconButton icon={<StarIcon />} aria-label="Favorite" defaultSelected={false} variant="filled" />
<Fab icon={<EditIcon />} label="Compose" /> // extended, since it has a label
<TextField label="Email" name="email" type="email" supportingText="We won't share it" />
<TextField label="Name" value={name} onValueChange={(d) => setName(d.value)} error={taken ? "Taken" : undefined} />
<TextArea label="Bio" name="bio" rows={3} autoGrow />
<Select
    label="Size"
    name="size"
    defaultValue="m"
    items={[{ value: "s", label: "Small" }, { value: "m", label: "Medium" }]}
/>
<Menu
    trigger="Edit" // drawn as a Button
    items={[{ value: "cut", label: "Cut", leadingIcon: <CutIcon />, trailingText: "⌘X" }]}
    onSelect={(d) => run(d.value)}
/>
<Tooltip trigger="Save" supportingText="Save to drafts" />
<Popover trigger="Filters" heading="Filters" body="Show only the items that match." actions={<Button label="Apply" variant="text" />} caret />
<RichTooltip trigger="Drafts" subhead="Drafts" supportingText="Stay on this device." actions={<Button label="Learn more" variant="text" />} />
<Dialog
    trigger="Discard"
    headline="Discard draft?"
    body="Your changes won't be saved."
    actions={<Button label="Cancel" variant="text" />}
/>
<Snackbar open={saved()} onOpenChange={(d) => setSaved(d.open)} supportingText="Saved" action="Undo" closeLabel="Dismiss" />
<Tabs
    aria-label="Trips" // on the tab list
    items={[{ value: "flights", label: "Flights", icon: <PlaneIcon />, content: <Flights /> }]}
    onValueChange={(d) => setTab(d.value)}
/>
<NavigationBar
    aria-label="Main"
    value={route()}
    items={[{ value: "home", label: "Home", icon: <HomeIcon />, href: "/" }]} // links; without href, buttons
/>
<List items={[{ headline: "Inbox", supportingText: "3 new", leading: <InboxIcon />, href: "/inbox", selected: true }]} />
<ListItem as="button" headline="Archive" onClick={archive} />
<Menu.Root onSelect={(d) => run(d.value)}>
    <Menu.Trigger as={IconButton} icon={<MoreIcon />} aria-label="More" />
    <Menu.Positioner>
        <Menu.Content>
            <Menu.Item value="share"><Menu.ItemLabel>Share</Menu.ItemLabel></Menu.Item>
        </Menu.Content>
    </Menu.Positioner>
</Menu.Root>
<Menu contextTrigger={<Canvas />} items={[{ value: "paste", label: "Paste" }]} /> // opens at a right-click, a long press, or the context menu key / Shift+F10
// (or compose `Menu.ContextTrigger` around any content). Zag holds a long press 700ms and doesn't let it change; React Native's is 500ms.

<Checkbox.Root ids={{ input: "terms" }} color="error" invalid>
    <Checkbox.TouchTarget />
    <Checkbox.Input />
    <Checkbox.Box>
        <Checkbox.CheckIcon />
        <Checkbox.IndeterminateIcon />
    </Checkbox.Box>
</Checkbox.Root>
```

| Component                         | Parts (element)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Machine                                                                       |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `Button`                          | `Root` (`button`), `TouchTarget`, `Icon`, `SecondaryIcon`, `Label` (`span`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `@pureform/machines/button`                                                   |
| `Checkbox`                        | `Root` (`label`), `TouchTarget` (`span`), `Input` (`input`), `Box`, `CheckIcon`, `IndeterminateIcon`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Zag's checkbox, through `internal/zag`                                        |
| `Switch`                          | `Root` (`label`), `TouchTarget`, `Input` (`input`, `role="switch"`), `Track`, `StateLayer`, `Handle`, `Icon`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Zag's switch (`@pureform/machines/switch`)                                    |
| `RadioGroup`                      | `Root` (`div`, unstyled), and per radio `Item` (`label`), `ItemTouchTarget`, `ItemInput` (`input`), `ItemRing`, `ItemDot`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Zag's radio group (`@pureform/machines/radio-group`)                          |
| `Chip`                            | `Root` (`button`), `TouchTarget`, `Icon`, `Label`, `TrailingIcon` (`span`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `@pureform/machines/button`                                                   |
| `IconButton`                      | `Root` (`button`), `TouchTarget`, `Container`, `Icon`, `Outline` (`span`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `@pureform/machines/button`                                                   |
| `Fab`                             | `Root` (`button`), `TouchTarget`, `Container`, `Icon`, `Label` (`span`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `@pureform/machines/button` (never a toggle)                                  |
| `TextField`, `TextArea`           | `Root` (`div`), `Container` (`div`), `LeadingIcon`, `PrefixText`\*, `Input` (`input` or `textarea`), `SuffixText`\*, `Label` (`label`), `TrailingIcon` (a `button` when `secure`\*), `SupportingText` (`span`), `Counter` (`span`, under `counterMax`); \* text field only (`SupportingRow` removed: the root wraps)                                                                                                                                                                                                                                                                                           | `@pureform/machines/text-field`                                               |
| `SplitButton`                     | `Root` (`div`, inside the menu's unstyled `Root`), `LeadingButton`, `TrailingButton` (`button`, the menu's trigger), `TrailingIcon` (`span`), `Menu` (the menu's `Positioner` and `Content`; put `Menu.Item`s in it)                                                                                                                                                                                                                                                                                                                                                                                           | Zag's menu (`@pureform/machines/menu`)                                        |
| `FabMenu`                         | `Root` (`div`), `List` (`div`, the menu's content), per item `Item` (`div`), `ItemIcon`, `ItemLabel` (`span`), `CloseTrigger` (`button`, the FAB and the menu's trigger)                                                                                                                                                                                                                                                                                                                                                                                                                                       | Zag's menu (`@pureform/machines/menu`)                                        |
| `Select`                          | the field's (`Input` is a read-only `input`), `HiddenSelect` (`select`, unstyled), `Positioner` (`div`, unstyled), `Content` (`div`), `ItemGroup`, `ItemGroupLabel` (`div`), and per option `Item` (`div`), `ItemLabel` (`span`)                                                                                                                                                                                                                                                                                                                                                                               | Zag's select (`@pureform/machines/select`)                                    |
| `TagsInput`                       | the field's `Root`, `Container`, `LeadingIcon`, `Input`, `Label`, `TrailingIcon`, `SupportingText`, a hidden `input`; per value `Chip` (`div`, the input chip, inside an unstyled Zag item), `ChipTouchTarget`, `ChipAvatar`, `ChipIcon`, `ChipLabel` (`span`), `ChipRemove` (`button`)                                                                                                                                                                                                                                                                                                                        | Zag's tags input (`@pureform/machines/tags-input`)                            |
| `NumberField`                     | the field's (`Root`, `Container`, `LeadingIcon`, `PrefixText`, `Input` (a `spinbutton` `input`), `SuffixText`, `Label`, `SupportingText`), `Control` (`div`, a group), `DecrementTrigger`, `IncrementTrigger` (`button`; holding one repeats)                                                                                                                                                                                                                                                                                                                                                                  | Zag's number input (`@pureform/machines/number-input`)                        |
| `CodeField`                       | `Root` (`div`), `Label` (`label`), `Control` (`div`), an `Input` (`input`) per cell by `index`, `SupportingText` (`span`); a hidden `input` submits the code                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Zag's pin input (`@pureform/machines/pin-input`)                              |
| `FileUpload`                      | the machine's `Root` (`div`, with the hidden file `input`), `Label`, `Dropzone` (`div`, a drop target, not a button), `Icon`, `Headline`, `SupportingText`, `Trigger` (a `Button`, which opens the file dialog), `ItemGroup` (`ul`), per file `Item` (`li`, a `ListItem` with a remove `IconButton` and an optional `LinearProgress`) and `Error`. A rejected file's `errors` replace its size. The files are `value` (Zag's `acceptedFiles`), with `defaultValue` and `onValueChange` (`{ value, rejectedFiles }`); the app reports `progress(file)`                                                          |
| `CopyButton`                      | the ready-made icon button only (`IconButton`'s props, but `value`, `timeout`, `onCopy`, `onCopyError`, `label`, `copiedLabel`, `icon`, `copiedIcon`); the root has `data-copied` once the write went through, and a hidden polite live region after it announces `copiedLabel`; a denied write calls `onCopyError` and shows nothing                                                                                                                                                                                                                                                                          | Zag's clipboard (`@pureform/machines/clipboard`) with the button machine      |
| `Rating`                          | `Root`, `Label` (`label`), `Control` (`div`, `radiogroup`), `Item` (`index`, a `radio`), `Icon`, `Fill`, `HalfFill` (`span`); a hidden `input` submits the value                                                                                                                                                                                                                                                                                                                                                                                                                                               | Zag's rating group (`@pureform/machines/rating-group`)                        |
| `NativeSelect`                    | `Root` (`span`, the box and its state layer), `Select` (the native `<select>`, which takes `value`, `defaultValue`, `onValueChange`, `name`, `required`, `invalid`, `disabled`, `id`, and the select's own attributes), `Icon` (`span`, the chevron), `Group` (`<optgroup>`, `label`), `Option` (`<option>`, `value`); the ready-made one takes `items` (`{ value, label, group?, disabled? }`), `placeholder` (an option with no value) and `icon`; `multiple` makes the value an array of strings; inside a `Field` it takes the field's id, states and descriptions; a form reset reports `reason: "reset"` |
| `Autocomplete`                    | the select's field parts with an editable `Input` and the arrow `TrailingIcon` (Zag's trigger); `Positioner`, `Content`, `ItemGroup`, `ItemGroupLabel`, `Item`, `ItemLabel` (the menu's)                                                                                                                                                                                                                                                                                                                                                                                                                       | Zag's combobox (`@pureform/machines/combobox`)                                |
| `DatePicker`                      | `Root` (`div`, unstyled), `Trigger` (`button`, or `as`), `Backdrop` (the scrim), `Positioner` (`div`, unstyled), `Content` (the dialog, the picker's `root` slot), `Header`, `Headline` (`h2`), `SelectedDate`, `ModeToggle` (`button`, or `as`), `Divider` (`hr`), `Controls`, `ViewTrigger`, `Prev`, `Next` (`button`), `Weekdays`, `Weekday`, `Grid`, `Week`, `YearList`, `Cell` (a `calendarCell`), `Actions`, `CancelTrigger`, `ConfirmTrigger`                                                                                                                                                           | Zag's dialog, and Zag's date picker inline (`@pureform/machines/date-picker`) |
| `DockedDatePicker`                | the field's parts (`Input` an `input`, `TrailingIcon` the calendar `button`), `Positioner` (`div`, unstyled), `Content` (the popup), `Controls`, `Prev`, `MonthButton`, `Next`, `YearButton`, `Weekdays`, `Weekday`, `Grid`, `Week`, `MonthList`, `YearList`, `Cell` (a `calendarCell`), `Actions`                                                                                                                                                                                                                                                                                                             | Zag's date picker (`@pureform/machines/date-picker`)                          |
| `DateInput`                       | `Root` (`div`, the surface), `Header`, `Headline`, `SelectedDate`, `ModeToggle`, `Divider` (`hr`), `Field`, the field's parts (`Input` the segment group, a `Segment` (`span`) per segment), `Actions`, `CancelTrigger`, `ConfirmTrigger`, a hidden `input`                                                                                                                                                                                                                                                                                                                                                    | Zag's date input (`@pureform/machines/date-input`)                            |
| `SearchView`                      | `Root` (positioned `div`), `Trigger` (around a `SearchBar`), `Positioner`, `Surface` (the dialog), `Header`, `Leading`, `Input`, `Trailing`, `Divider`, `Content`, and per suggestion `Item`, `ItemLeading`, `ItemContent`, `ItemLabel`, `ItemSupportingText`, `ItemTrailing`                                                                                                                                                                                                                                                                                                                                  | Zag's dialog and combobox                                                     |
| `Menu`                            | `Root` (`div`, unstyled), `Trigger` (`button`, or `as`), `Positioner` (`div`, unstyled), `Content` (`div`, the menu's `root` slot), `ItemGroup` (the content marks its first and last groups itself, and a group's `first`/`last` override that), `ItemGroupLabel` (`div`), per item `Item` (`div`), `ItemLeading`, `ItemContent`, `ItemLabel`, `ItemSupportingText`, `ItemTrailing`, `ItemTrailingText` (`span`); a `Submenu` (`div`, unstyled) holding its `TriggerItem` (`div`, the parent's item), `Positioner` and `Content`                                                                              | Zag's menu (`@pureform/machines/menu`)                                        |
| `Tooltip`                         | `Root` (`div`, unstyled), `Trigger` (`button`, or `as`), `Positioner` (`div`, unstyled), `Content` (`div`, the tooltip's `root` slot), `SupportingText` (`span`), `Caret` (`div`, with Zag's arrow tip inside)                                                                                                                                                                                                                                                                                                                                                                                                 | Zag's tooltip (`@pureform/machines/tooltip`)                                  |
| `RichTooltip`                     | `Root` (`div`, unstyled), `Trigger` (`button`, or `as`), `Positioner` (`div`, unstyled), `Content` (`div`, the rich tooltip's `root` slot), `Subhead`, `SupportingText` (`span`), `Actions` (`div`), `Caret`                                                                                                                                                                                                                                                                                                                                                                                                   | Zag's tooltip (`@pureform/machines/tooltip`)                                  |
| `Popover`                         | `Root` (`div`, unstyled), `Trigger` (`button`, or `as`), `Positioner` (`div`, unstyled), `Content` (`div`, the popover's `root` slot), `Title` (`h2`), `Body`, `Actions`, `CloseTrigger` (`button`, or `as`, unstyled), `Caret`; ready-made props `trigger`, `heading`, `body`, `actions`, `caret`; opens at `bottom-start` and draws no scrim, even `modal` (`modal`, `autoFocus`, `closeOnInteractOutside`, `closeOnEscape`, `restoreFocus`, `initialFocusEl`, `finalFocusEl`, `positioning`, `open`)                                                                                                        |
| `Dialog`                          | `Root` (`div`, unstyled), `Trigger` (`button`, or `as`), `Backdrop` (`div`, the scrim), `Positioner` (`div`, unstyled), `Content` (`div`, the dialog's `root` slot), `Icon` (`span`), `Headline` (`h2`), `Body`, `Actions` (`div`), `CloseTrigger` (`button`, unstyled, or `as`)                                                                                                                                                                                                                                                                                                                               | Zag's dialog (`@pureform/machines/dialog`)                                    |
| `FullscreenDialog`                | `Root` (`div`, unstyled), `Trigger` (`button`, or `as`), `Positioner` (`div`, unstyled), `Content` (`div`, the dialog's `root` slot), `Header`, `Body` (`div`), `CloseTrigger` (`button`, or `as`), `Headline` (`h2`), `ConfirmAction` (`button`, or `as={Button}`)                                                                                                                                                                                                                                                                                                                                            | Zag's dialog (`@pureform/machines/dialog`)                                    |
| `BottomSheet`                     | `Root` (`div`, unstyled), `Trigger` (`button`, or `as`), `Backdrop` (`div`, the scrim, modal only), `Positioner` (`div`, unstyled), `Content` (`div`, the sheet's `root` slot), `DragHandle` (the `DragHandle` component, or `as`), `Body` (`div`, the `content` slot)                                                                                                                                                                                                                                                                                                                                         | Zag's dialog (`@pureform/machines/dialog`)                                    |
| `SideSheet`                       | `Root` (`div`, unstyled), `Trigger` (`button`, or `as`), `Backdrop` (`div`, the scrim, modal only), `Positioner` (`div`, unstyled), `Content` (`div`, the sheet's `root` slot), `Header`, `Body` (the `content` slot), `Actions` (`div`), `BackButton`, `CloseTrigger` (`button`, or `as`), `Headline` (`h2`)                                                                                                                                                                                                                                                                                                  | Zag's dialog (`@pureform/machines/dialog`)                                    |
| `DragHandle`                      | `button` holding the `handle` `span`; `orientation`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | none                                                                          |
| `ColorPicker`                     | `Root` (`div`), `Label` (`label`), `Content`, `Area` (holding `areaBackground` and `areaThumb`), `ChannelSlider` (`channel`), `Control`, `ValueSwatch` (`div`), `HexField` (the text field), `EyeDropperTrigger` (the icon button), `SwatchGroup`, `SwatchTrigger` (`button`, `value`)                                                                                                                                                                                                                                                                                                                         | Zag's color picker (`@pureform/machines/color-picker`)                        |
| `Splitter`                        | `Root` (`div`), `Panel` (`div`, `id`), `ResizeTrigger` (`div`, `role="separator"`, `id` `"a:b"`, `label`) holding the `resizeTriggerIndicator` `div`                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Zag's splitter (`@pureform/machines/splitter`)                                |
| `Snackbar`                        | `Root` (`div`, `role="status"`), `SupportingText` (`span`), `Actions` (`span`, wraps the buttons), `Action`, `Close` (`button`); `layout`: `oneLine`, `twoLine`, `longAction`                                                                                                                                                                                                                                                                                                                                                                                                                                  | `@pureform/machines/snackbar`                                                 |
| `Toast`                           | `Group` (`div`, the region; children render each toast), `Root` (`div`, `role="status"`), `Icon` (`span`), `Title`, `Description` (`div`), `ActionTrigger`, `CloseTrigger` (`button`); `Toaster` is the ready-made                                                                                                                                                                                                                                                                                                                                                                                             | Zag's toast (`@pureform/machines/toast`)                                      |
| `Toolbar`                         | `Root` (`div`, `role="toolbar"`); the ready-made renders `IconButton`s, `Button`s and a `Menu` for its overflow                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | none (arrow keys move focus)                                                  |
| `TimePicker`, `TimeInput`         | `Root` (`div`, `role="group"`), `Headline`, `Body`, `HourSelector`/`MinuteSelector` (toggle buttons, spin buttons in `mode="scroll"`) or `HourField`/`MinuteField` (`label` around an `input`), `Separator`, `PeriodSelector` with a `Period` each, `Dial` (a slider), `Actions`                                                                                                                                                                                                                                                                                                                               | own (`@pureform/machines/time-picker`)                                        |
| `Paginator`                       | `Root` (`div`, `role="group"`), `PageSize` with `PageSizeLabel` and `PageSizeSelect`, `RangeLabel`, `Actions`, and `FirstTrigger`/`PrevTrigger`/`NextTrigger`/`LastTrigger` (buttons; `as={IconButton}`)                                                                                                                                                                                                                                                                                                                                                                                                       | Zag's pagination (`@pureform/machines/paginator`)                             |
| `Carousel`                        | `Root` (`div`, the region; takes `slideCount`), `ItemGroup` (the row), `Item` (`index`, `aspectRatio`), `Mask` (focusable, pressable), `Content`; the ready-made takes `items`                                                                                                                                                                                                                                                                                                                                                                                                                                 | Zag's carousel (`@pureform/machines/carousel`)                                |
| `Accordion`                       | `Root` (`div`, a column of items), per item `Item` (`div`, `value`), `Trigger` (`button`, the header), `Leading` (`span`), `Text` around `Title` and `Description` (`span`), `Indicator` (`span`, a chevron by default), `Content` (`div`); the ready-made takes `items`                                                                                                                                                                                                                                                                                                                                       | Zag's accordion (`@pureform/machines/accordion`)                              |
| `Tree`                            | `Root` (`div`, takes `items`), `Label` (`span`), `Tree` (`div`, `role="tree"`), per branch `Branch` (`div`, `node`, `indexPath`; its `treeitem`, taking focus and keys, named from its row's text) around `BranchControl` (`div`, its plain row) and `Group` (`div`, holding the children's treeitems), per leaf `Item` (`div`, its row and `treeitem`), `Leading`, `Text`, `Indicator` (`span`); the ready-made takes `items` and `label`                                                                                                                                                                     | Zag's tree view (`@pureform/machines/tree-view`)                              |
| `Stepper`                         | `Root` (`div`; takes `count`), `List`, `Item` (`index`), `Trigger` (`button`: `error`, `editable`, `disabled`), `Indicator`, `Label`, `Caption`, `Separator`, `Content` (`index` in a row), `NextTrigger`, `PrevTrigger`; the ready-made takes `items`                                                                                                                                                                                                                                                                                                                                                         |
| `GridList`                        | `Root` (`div`, `role="list"`; `columns`, `gutter`, `aspect`), `Tile` (`div`, `role="listitem"`; `as="li"` in a `ul`), `Content`, `Media` (`img`), `Header`, `Footer`, `Headline`, `Subhead`; compound only                                                                                                                                                                                                                                                                                                                                                                                                     |
| `Tabs`                            | `Root` (`div`, unstyled), `List` (`div`, the tabs' `root` slot), per tab `Tab` (`button`, around its content, a `span` it renders), `Icon`, `Label`, `Indicator` (`span`), per panel `Content` (`div`, unstyled)                                                                                                                                                                                                                                                                                                                                                                                               | Zag's tabs (`@pureform/machines/tabs`)                                        |
| `NavigationBar`, `NavigationRail` | `Root` (`nav`), the rail's `Header` and `SectionLabel` (`div`), per destination `Item` (`a` with an `href`, else `button`), `Indicator`, `ActiveIndicator`, `Icon`, `Label` (`span`)                                                                                                                                                                                                                                                                                                                                                                                                                           | `@pureform/machines/navigation`                                               |
| `ListItem`                        | `Root` (`div`, `a` with an `href`, or `as`), `Leading` (`span`), `Content` (`div`), `Overline`, `Headline`, `SupportingText`, `Trailing`, `TrailingText`, `Indicator` (`span`); an `Expandable` (no element) around `Root` (a `button`) and its `Region` (`div`)                                                                                                                                                                                                                                                                                                                                               | none                                                                          |
| `List`                            | `Root` (`ul`), per item `Item` (`li`) holding a `ListItem`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | none                                                                          |
| `ButtonGroup`                     | `Root` (`div`, `role="group"`), and per button `Button` or `IconButton` (the button and icon button, in the group's variants, `position` and selection)                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Zag's toggle group (`@pureform/machines/button-group`) when `selectable`      |
| Component                         | Parts (element)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Machine                                                                       |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------                                                                                                                                                | ----------------------------------------------------------------------------- |
| `Button`                          | `Root` (`button`), `TouchTarget`, `Icon`, `SecondaryIcon`, `Label` (`span`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `@pureform/machines/button`                                                   |
| `Checkbox`                        | `Root` (`label`), `TouchTarget` (`span`), `Input` (`input`), `Box`, `CheckIcon`, `IndeterminateIcon`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Zag's checkbox, through `internal/zag`                                        |
| `Switch`                          | `Root` (`label`), `TouchTarget`, `Input` (`input`, `role="switch"`), `Track`, `StateLayer`, `Handle`, `Icon`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Zag's switch (`@pureform/machines/switch`)                                    |
| `RadioGroup`                      | `Root` (`div`, unstyled), and per radio `Item` (`label`), `ItemTouchTarget`, `ItemInput` (`input`), `ItemRing`, `ItemDot`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Zag's radio group (`@pureform/machines/radio-group`)                          |
| `Chip`                            | `Root` (`button`), `TouchTarget`, `Icon`, `Label`, `TrailingIcon` (`span`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `@pureform/machines/button`                                                   |
| `IconButton`                      | `Root` (`button`), `TouchTarget`, `Container`, `Icon`, `Outline` (`span`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `@pureform/machines/button`                                                   |
| `Fab`                             | `Root` (`button`), `TouchTarget`, `Container`, `Icon`, `Label` (`span`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `@pureform/machines/button` (never a toggle)                                  |
| `TextField`, `TextArea`           | `Root` (`div`), `Container` (`div`), `LeadingIcon`, `PrefixText`\*, `Input` (`input` or `textarea`), `SuffixText`\*, `Label` (`label`), `TrailingIcon` (a `button` when `secure`\*), `SupportingText` (`span`), `Counter` (`span`, under `counterMax`); \* text field only (`SupportingRow` removed: the root wraps)                                                                                                                                                                                                                                                                                           | `@pureform/machines/text-field`                                               |
| `SplitButton`                     | `Root` (`div`, inside the menu's unstyled `Root`), `LeadingButton`, `TrailingButton` (`button`, the menu's trigger), `TrailingIcon` (`span`), `Menu` (the menu's `Positioner` and `Content`; put `Menu.Item`s in it)                                                                                                                                                                                                                                                                                                                                                                                           | Zag's menu (`@pureform/machines/menu`)                                        |
| `FabMenu`                         | `Root` (`div`), `List` (`div`, the menu's content), per item `Item` (`div`), `ItemIcon`, `ItemLabel` (`span`), `CloseTrigger` (`button`, the FAB and the menu's trigger)                                                                                                                                                                                                                                                                                                                                                                                                                                       | Zag's menu (`@pureform/machines/menu`)                                        |
| `Select`                          | the field's (`Input` is a read-only `input`), `HiddenSelect` (`select`, unstyled), `Positioner` (`div`, unstyled), `Content` (`div`), `ItemGroup`, `ItemGroupLabel` (`div`), and per option `Item` (`div`), `ItemLabel` (`span`)                                                                                                                                                                                                                                                                                                                                                                               | Zag's select (`@pureform/machines/select`)                                    |
| `TagsInput`                       | the field's `Root`, `Container`, `LeadingIcon`, `Input`, `Label`, `TrailingIcon`, `SupportingText`, a hidden `input`; per value `Chip` (`div`, the input chip, inside an unstyled Zag item), `ChipTouchTarget`, `ChipAvatar`, `ChipIcon`, `ChipLabel` (`span`), `ChipRemove` (`button`)                                                                                                                                                                                                                                                                                                                        | Zag's tags input (`@pureform/machines/tags-input`)                            |
| `NumberField`                     | the field's (`Root`, `Container`, `LeadingIcon`, `PrefixText`, `Input` (a `spinbutton` `input`), `SuffixText`, `Label`, `SupportingText`), `Control` (`div`, a group), `DecrementTrigger`, `IncrementTrigger` (`button`; holding one repeats)                                                                                                                                                                                                                                                                                                                                                                  | Zag's number input (`@pureform/machines/number-input`)                        |
| `CodeField`                       | `Root` (`div`), `Label` (`label`), `Control` (`div`), an `Input` (`input`) per cell by `index`, `SupportingText` (`span`); a hidden `input` submits the code                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Zag's pin input (`@pureform/machines/pin-input`)                              |
| `FileUpload`                      | the machine's `Root` (`div`, with the hidden file `input`), `Label`, `Dropzone` (`div`, a drop target, not a button), `Icon`, `Headline`, `SupportingText`, `Trigger` (a `Button`, which opens the file dialog), `ItemGroup` (`ul`), per file `Item` (`li`, a `ListItem` with a remove `IconButton` and an optional `LinearProgress`) and `Error`. A rejected file's `errors` replace its size. The files are `value` (Zag's `acceptedFiles`), with `defaultValue` and `onValueChange` (`{ value, rejectedFiles }`); the app reports `progress(file)`                                                          |
| `CopyButton`                      | the ready-made icon button only (`IconButton`'s props, but `value`, `timeout`, `onCopy`, `onCopyError`, `label`, `copiedLabel`, `icon`, `copiedIcon`); the root has `data-copied` once the write went through, and a hidden polite live region after it announces `copiedLabel`; a denied write calls `onCopyError` and shows nothing                                                                                                                                                                                                                                                                          | Zag's clipboard (`@pureform/machines/clipboard`) with the button machine      |
| `Rating`                          | `Root`, `Label` (`label`), `Control` (`div`, `radiogroup`), `Item` (`index`, a `radio`), `Icon`, `Fill`, `HalfFill` (`span`); a hidden `input` submits the value                                                                                                                                                                                                                                                                                                                                                                                                                                               | Zag's rating group (`@pureform/machines/rating-group`)                        |
| `NativeSelect`                    | `Root` (`span`, the box and its state layer), `Select` (the native `<select>`, which takes `value`, `defaultValue`, `onValueChange`, `name`, `required`, `invalid`, `disabled`, `id`, and the select's own attributes), `Icon` (`span`, the chevron), `Group` (`<optgroup>`, `label`), `Option` (`<option>`, `value`); the ready-made one takes `items` (`{ value, label, group?, disabled? }`), `placeholder` (an option with no value) and `icon`; `multiple` makes the value an array of strings; inside a `Field` it takes the field's id, states and descriptions; a form reset reports `reason: "reset"` |
| `Autocomplete`                    | the select's field parts with an editable `Input` and the arrow `TrailingIcon` (Zag's trigger); `Positioner`, `Content`, `ItemGroup`, `ItemGroupLabel`, `Item`, `ItemLabel` (the menu's)                                                                                                                                                                                                                                                                                                                                                                                                                       | Zag's combobox (`@pureform/machines/combobox`)                                |
| `DatePicker`                      | `Root` (`div`, unstyled), `Trigger` (`button`, or `as`), `Backdrop` (the scrim), `Positioner` (`div`, unstyled), `Content` (the dialog, the picker's `root` slot), `Header`, `Headline` (`h2`), `SelectedDate`, `ModeToggle` (`button`, or `as`), `Divider` (`hr`), `Controls`, `ViewTrigger`, `Prev`, `Next` (`button`), `Weekdays`, `Weekday`, `Grid`, `Week`, `YearList`, `Cell` (a `calendarCell`), `Actions`, `CancelTrigger`, `ConfirmTrigger`                                                                                                                                                           | Zag's dialog, and Zag's date picker inline (`@pureform/machines/date-picker`) |
| `DockedDatePicker`                | the field's parts (`Input` an `input`, `TrailingIcon` the calendar `button`), `Positioner` (`div`, unstyled), `Content` (the popup), `Controls`, `Prev`, `MonthButton`, `Next`, `YearButton`, `Weekdays`, `Weekday`, `Grid`, `Week`, `MonthList`, `YearList`, `Cell` (a `calendarCell`), `Actions`                                                                                                                                                                                                                                                                                                             | Zag's date picker (`@pureform/machines/date-picker`)                          |
| `DateInput`                       | `Root` (`div`, the surface), `Header`, `Headline`, `SelectedDate`, `ModeToggle`, `Divider` (`hr`), `Field`, the field's parts (`Input` the segment group, a `Segment` (`span`) per segment), `Actions`, `CancelTrigger`, `ConfirmTrigger`, a hidden `input`                                                                                                                                                                                                                                                                                                                                                    | Zag's date input (`@pureform/machines/date-input`)                            |
| `SearchView`                      | `Root` (positioned `div`), `Trigger` (around a `SearchBar`), `Positioner`, `Surface` (the dialog), `Header`, `Leading`, `Input`, `Trailing`, `Divider`, `Content`, and per suggestion `Item`, `ItemLeading`, `ItemContent`, `ItemLabel`, `ItemSupportingText`, `ItemTrailing`                                                                                                                                                                                                                                                                                                                                  | Zag's dialog and combobox                                                     |
| `Menu`                            | `Root` (`div`, unstyled), `Trigger` (`button`, or `as`), `Positioner` (`div`, unstyled), `Content` (`div`, the menu's `root` slot), `ItemGroup` (the content marks its first and last groups itself, and a group's `first`/`last` override that), `ItemGroupLabel` (`div`), per item `Item` (`div`), `ItemLeading`, `ItemContent`, `ItemLabel`, `ItemSupportingText`, `ItemTrailing`, `ItemTrailingText` (`span`); a `Submenu` (`div`, unstyled) holding its `TriggerItem` (`div`, the parent's item), `Positioner` and `Content`                                                                              | Zag's menu (`@pureform/machines/menu`)                                        |
| `Tooltip`                         | `Root` (`div`, unstyled), `Trigger` (`button`, or `as`), `Positioner` (`div`, unstyled), `Content` (`div`, the tooltip's `root` slot), `SupportingText` (`span`), `Caret` (`div`, with Zag's arrow tip inside)                                                                                                                                                                                                                                                                                                                                                                                                 | Zag's tooltip (`@pureform/machines/tooltip`)                                  |
| `RichTooltip`                     | `Root` (`div`, unstyled), `Trigger` (`button`, or `as`), `Positioner` (`div`, unstyled), `Content` (`div`, the rich tooltip's `root` slot), `Subhead`, `SupportingText` (`span`), `Actions` (`div`), `Caret`                                                                                                                                                                                                                                                                                                                                                                                                   | Zag's tooltip (`@pureform/machines/tooltip`)                                  |
| `Popover`                         | `Root` (`div`, unstyled), `Trigger` (`button`, or `as`), `Positioner` (`div`, unstyled), `Content` (`div`, the popover's `root` slot), `Title` (`h2`), `Body`, `Actions`, `CloseTrigger` (`button`, or `as`, unstyled), `Caret`; ready-made props `trigger`, `heading`, `body`, `actions`, `caret`; opens at `bottom-start` and draws no scrim, even `modal` (`modal`, `autoFocus`, `closeOnInteractOutside`, `closeOnEscape`, `restoreFocus`, `initialFocusEl`, `finalFocusEl`, `positioning`, `open`)                                                                                                        |
| `Dialog`                          | `Root` (`div`, unstyled), `Trigger` (`button`, or `as`), `Backdrop` (`div`, the scrim), `Positioner` (`div`, unstyled), `Content` (`div`, the dialog's `root` slot), `Icon` (`span`), `Headline` (`h2`), `Body`, `Actions` (`div`), `CloseTrigger` (`button`, unstyled, or `as`)                                                                                                                                                                                                                                                                                                                               | Zag's dialog (`@pureform/machines/dialog`)                                    |
| `FullscreenDialog`                | `Root` (`div`, unstyled), `Trigger` (`button`, or `as`), `Positioner` (`div`, unstyled), `Content` (`div`, the dialog's `root` slot), `Header`, `Body` (`div`), `CloseTrigger` (`button`, or `as`), `Headline` (`h2`), `ConfirmAction` (`button`, or `as={Button}`)                                                                                                                                                                                                                                                                                                                                            | Zag's dialog (`@pureform/machines/dialog`)                                    |
| `BottomSheet`                     | `Root` (`div`, unstyled), `Trigger` (`button`, or `as`), `Backdrop` (`div`, the scrim, modal only), `Positioner` (`div`, unstyled), `Content` (`div`, the sheet's `root` slot), `DragHandle` (the `DragHandle` component, or `as`), `Body` (`div`, the `content` slot)                                                                                                                                                                                                                                                                                                                                         | Zag's dialog (`@pureform/machines/dialog`)                                    |
| `SideSheet`                       | `Root` (`div`, unstyled), `Trigger` (`button`, or `as`), `Backdrop` (`div`, the scrim, modal only), `Positioner` (`div`, unstyled), `Content` (`div`, the sheet's `root` slot), `Header`, `Body` (the `content` slot), `Actions` (`div`), `BackButton`, `CloseTrigger` (`button`, or `as`), `Headline` (`h2`)                                                                                                                                                                                                                                                                                                  | Zag's dialog (`@pureform/machines/dialog`)                                    |
| `DragHandle`                      | `button` holding the `handle` `span`; `orientation`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | none                                                                          |
| `Splitter`                        | `Root` (`div`), `Panel` (`div`, `id`), `ResizeTrigger` (`div`, `role="separator"`, `id` `"a:b"`, `label`) holding the `resizeTriggerIndicator` `div`                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Zag's splitter (`@pureform/machines/splitter`)                                |
| `Snackbar`                        | `Root` (`div`, `role="status"`), `SupportingText` (`span`), `Actions` (`span`, wraps the buttons), `Action`, `Close` (`button`); `layout`: `oneLine`, `twoLine`, `longAction`                                                                                                                                                                                                                                                                                                                                                                                                                                  | `@pureform/machines/snackbar`                                                 |
| `Toast`                           | `Group` (`div`, the region; children render each toast), `Root` (`div`, `role="status"`), `Icon` (`span`), `Title`, `Description` (`div`), `ActionTrigger`, `CloseTrigger` (`button`); `Toaster` is the ready-made                                                                                                                                                                                                                                                                                                                                                                                             | Zag's toast (`@pureform/machines/toast`)                                      |
| `Toolbar`                         | `Root` (`div`, `role="toolbar"`); the ready-made renders `IconButton`s, `Button`s and a `Menu` for its overflow                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | none (arrow keys move focus)                                                  |
| `TimePicker`, `TimeInput`         | `Root` (`div`, `role="group"`), `Headline`, `Body`, `HourSelector`/`MinuteSelector` (toggle buttons, spin buttons in `mode="scroll"`) or `HourField`/`MinuteField` (`label` around an `input`), `Separator`, `PeriodSelector` with a `Period` each, `Dial` (a slider), `Actions`                                                                                                                                                                                                                                                                                                                               | own (`@pureform/machines/time-picker`)                                        |
| `Table`                           | `Root` (`table`, `role="table"`), `Header`/`Body`/`Footer` (`thead`/`tbody`/`tfoot`), `HeaderRow`, `Row` (`value`, `index`; `alternateRow` every other one when `striped`), `FooterRow` (`tr`), `HeaderCell` (`th`, `column`, `sortable`: `aria-sort`), `Cell`, `FooterCell` (`td`), `SelectionCell` (a checkbox, or select-all in the header row), `SortHeader` (`button`, with its label and arrow); the ready-made takes `columns` and `rows` and sorts them                                                                                                                                                | own (`@pureform/machines/table`)                                              |
| `Carousel`                        | `Root` (`div`, the region; takes `slideCount`), `ItemGroup` (the row), `Item` (`index`, `aspectRatio`), `Mask` (focusable, pressable), `Content`; the ready-made takes `items`                                                                                                                                                                                                                                                                                                                                                                                                                                 | Zag's carousel (`@pureform/machines/carousel`)                                |
| `Tabs`                            | `Root` (`div`, unstyled), `List` (`div`, the tabs' `root` slot), per tab `Tab` (`button`, around its content, a `span` it renders), `Icon`, `Label`, `Indicator` (`span`), per panel `Content` (`div`, unstyled)                                                                                                                                                                                                                                                                                                                                                                                               | Zag's tabs (`@pureform/machines/tabs`)                                        |
| `NavigationBar`, `NavigationRail` | `Root` (`nav`), the rail's `Header` and `SectionLabel` (`div`), per destination `Item` (`a` with an `href`, else `button`), `Indicator`, `ActiveIndicator`, `Icon`, `Label` (`span`)                                                                                                                                                                                                                                                                                                                                                                                                                           | `@pureform/machines/navigation`                                               |
| `ListItem`                        | `Root` (`div`, `a` with an `href`, or `as`), `Leading` (`span`), `Content` (`div`), `Overline`, `Headline`, `SupportingText`, `Trailing`, `TrailingText`, `Indicator` (`span`); an `Expandable` (no element) around `Root` (a `button`) and its `Region` (`div`)                                                                                                                                                                                                                                                                                                                                               | none                                                                          |
| `List`                            | `Root` (`ul`), per item `Item` (`li`) holding a `ListItem`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | none                                                                          |
| `ButtonGroup`                     | `Root` (`div`, `role="group"`), and per button `Button` or `IconButton` (the button and icon button, in the group's variants, `position` and selection)                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Zag's toggle group (`@pureform/machines/button-group`) when `selectable`      |

- **Root's props** are the variant groups (`color`, `variant`, …, typed from the app's registry),
  `tokens`, the machine's props (`disabled`, `type`, `name`, `value`, `form`, and the controllable
  `selected` or `checked`), `id` and `ids` (the machine finds its elements by id, so set them
  here rather than on a part), `testId`, `unstyled`, `as`, and the element's own props. The lists
  live in `@pureform/binding-core` (`BUTTON_ROOT_PROPS`, `CHECKBOX_ROOT_PROPS`), shared with React.
- **Parts** take the element's props and their own `unstyled`; `Button.Icon` takes `mirror`.
  A part outside its Root throws, naming both.
- **The ready-made** component takes Root's props, with `class`, `style`, and `slotProps` keyed by
  part. `Button` takes `label`, `icon` (the icon part renders only when given), and `mirrorIcon`.
  `Checkbox` puts `aria-label`, `aria-labelledby`, and `aria-describedby` on its input.
- **Components a ready-made draws** take one `<component>Props` each (that component's
  `class`, `style`, `slotProps`, `unstyled`, `testId` and `tokens`, keyed by its own parts),
  passed straight through: `Select`, `Autocomplete`, `SearchView`, `SplitButton` and `Toolbar`
  take `menuProps` (the toolbar's overflow menu; its `trigger` key is the overflow button);
  `SearchView` also `searchBarProps`, `backButtonProps` and `clearButtonProps`; `AppBar`
  `searchBarProps` (which also turns the search bar on); `DatePicker` and `DateInput`
  `cancelButtonProps` and `confirmButtonProps`; `Paginator` `selectProps` (with its own
  `menuProps`); `Table` `checkboxProps`; `FileUpload` `buttonProps`, `listItemProps`,
  `iconButtonProps` and `linearProgressProps`; `ColorPicker` `textFieldProps` and
  `iconButtonProps`; `Field` `labelProps`, `inputProps`, `descriptionProps` and `errorTextProps`
  (the pieces' whole props). A part drawn as a component (`as={Button}`: dialog and sheet
  triggers, close buttons, picker and paginator arrows) keeps its part key: its `class` and
  `style` go to the button's root.
- **The switch is a `<label>` too**, around a native checkbox with `role="switch"`; its ready-made
  takes `icon` (shown in the handle while on) and puts the ARIA naming props on the input.
- **The button group** (`@pureform/solid/button-group`) is a `div` with `role="group"`
  (`buttonGroupAnatomy`, test id `pf-button-group-root`) holding buttons and icon buttons in its
  `size` and the buttons' `color`, `variant`, `corner` and `density`. Its ready-made takes `items`
  (a button per item with a `label`, an icon button per icon-only one, named by `aria-label`) and
  gives each its `position`: `single` in a standard group, where a button widens while pressed,
  and `first`, `middle` or `last` with `connected`, which squares the inner corners. Composed,
  give `ButtonGroup.Button` and `ButtonGroup.IconButton` their `position` (`buttonGroupPosition`).
  `selectable="single"` or `"multiple"` makes them toggle buttons on Zag's toggle group (arrow keys
  move between them; each reports `aria-pressed`), with `value`, `defaultValue` and
  `onValueChange` on the group and a `value` per button. It replaces the deprecated segmented
  button. `tokens` are the group's own; the ready-made takes `class`/`style`/`slotProps` keyed by
  its `root`, `buttonProps` and `iconButtonProps` for the buttons it draws, and `indication`
  reaches them.
- **The chip set** (`@pureform/solid/chip-set`) is a `div` with `role="group"` (`chipSetAnatomy`)
  holding chips in its variants (`variant`, `corner`, `color`, `density` under each chip's own);
  `singleLine` keeps them on one scrolling line. `tokens` are the set's own; the ready-made's
  `chipProps` gives every chip its `class`, `style`, `slotProps`, `unstyled`, `testId` and
  `tokens`. With `selectable` (`single` or
  `multiple`) it runs Zag's toggle group, as the button group does, and its chips are filter
  chips (`aria-pressed`). `ChipSet.Root` and `ChipSet.Chip` compose it.
- **The selection list** (`@pureform/solid/selection-list`) is a `List` that is Zag's listbox:
  each option is a `ListItem` with `role="option"` and `aria-selected` (the list item's selected
  colors), in an `li` with `role="presentation"`. `selectionMode` is `single` by default, as
  M3 lists mostly select one; `multiple` selects any number, as Angular's selection list. The list takes focus; the arrow keys and typeahead move a highlight,
  shown as hover, and Enter, Space or a press select.
- **The horizontal shared axis** (`HorizontalSharedAxis`, `@pureform/solid/horizontal-shared-axis`)
  moves between spatially related pages as Compose's `MaterialTransitions.HorizontalSharedAxis`:
  give it the page's `index` and the page as children (or a function from an index to its page, so a leaving page keeps its own). A higher `index` slides forward (the new
  page from the end, the old one toward the start, a fifth of the width, on the `spatialDefault`
  spring, fading linearly over 90ms after 50ms); a lower one backward; right to left mirrors the
  slide and reduced motion keeps the fades. The old page stays, `inert` and `aria-hidden`, until
  its animations end; `scrim` (off by default: Compose draws it only behind predictive back, which
  pureform leaves out) veils the page underneath in the theme's scrim color (20% over a light
  surface, 80% over a dark one). The ready-made `Tabs` and a row `Stepper` take
  `transition="sharedAxis"` (and `transitionScrim`) to move their panels so, or
  `transition="fadeThrough"` for pages that aren't spatially related; a panel leaving stays drawn
  (`useTransitionPage()`, from either entry, says where the page around a part is). Both
  transitions keep their pages with binding-core's `page-transition` model.
- **Scrollable tabs** (`scrollable`) scroll the newly selected tab into view
  (`revealInRow` from `@pureform/binding-web`).
- **The radio group** is an unstyled `div` (`radioGroupAnatomy`, `data-scope="radio-group"`, test
  id `pf-radio-group-root`) holding a preset `radio` per item. Name the group with `aria-label` or
  `aria-labelledby`, and each radio on its `ItemInput` (the ready-made uses each item's `label`).
  Variants on the group (`color`, `density`) are every radio's defaults; an `Item`'s own
  win. The group has no tokens of its own. The ready-made takes `items` (`{ value, label,
  disabled?, invalid?, testId? }`), `class`/`style`/`slotProps` keyed by the group's `root`, and
  `radioProps`, every radio's `class`, `style`, `slotProps`, `unstyled`, `testId` and `tokens`,
  keyed by the radio's parts (an item's own `testId` wins). Arrow keys move and check, by direction, natively.
- **The chip and icon button toggle** when given `selected` or `defaultSelected` (`aria-pressed`);
  a toggle icon button also selects the preset's `toggle` variant. **The FAB** never toggles; its
  ready-made is extended (`extended` variant) when it has a `label`. Icon-only components (icon
  button, FAB without a label) need `aria-label` or `aria-labelledby` in their types, and warn in
  development without one.
- **The text field and text area** float their label over a native `<input>` or `<textarea>`
  (its placeholder is one space by default, so the CSS sees when it holds a value; the container
  also gets `data-pf-filled`). The ready-made takes `label`, `supportingText`, `leadingIcon`,
  `trailingIcon` (each icon part renders only when given, and turns on Root's `leadingIcon` or
  `trailingIcon` variant), `mirrorLeadingIcon`, `mirrorTrailingIcon`, and the input's attributes
  (`type`, `autocomplete`, `maxlength`, `rows`, `aria-label`, …), which go on the input. `error`
  marks the field invalid, shows in place of the supporting text, and blocks submitting (custom
  validity); `validate="native"` shows the browser's message once the user commits a change or
  the form is checked; `invalid` only marks it. A controlled field the owner doesn't update puts
  the typed text back.
- **The date pickers** take and give ISO dates (`"2026-08-17"`): `value` and `defaultValue` are
  `readonly string[]` (one date, or two with `selectionMode="range"`), `onValueChange({ value })`.
  The locale (`locale`, else the platform's) sets the weekday labels and the week's first day
  (`firstDayOfWeek` overrides it), so every target lays out the same weeks. Each day, month or
  year is a `calendarCell` component of its own (variants `view`, `selection`, `today`,
  `outside`). The modal `DatePicker` runs Zag's date picker inline in a dialog over a draft: it
  starts from `value` each time the dialog opens, `ConfirmTrigger` (OK) commits it and closes,
  `CancelTrigger` drops it; the view trigger switches between the days and the years. The
  `DockedDatePicker` is a text field (the date typed in the locale's format, read once the field
  loses focus, which its placeholder shows once focused) with a calendar popup under it; choosing a date sets `value` and closes it. The
  `DateInput` takes the date as segments (Zag's date input), always marked filled (ready-made, it
  takes its icons and affixes as content, and `mirrorLeadingIcon` and `mirrorTrailingIcon`), and calls
  `onConfirm(value)` and `onCancel` from its actions. `Prev` and `Next` flip their chevrons under
  `rtl` (`mirror`, on by default).
- **The select** is the text field's look over Zag's select: the `Input` part is a read-only
  combobox `<input>` showing the chosen option's label, the arrow is the trailing icon (a
  drop-down arrow unless given), and the list opens in a `Positioner` (placed by Zag under the
  field, as wide as it) holding `Content`, drawn with the menu's registry entry
  (`selectMenuAnatomy`: test ids `pf-select-content`, `pf-select-item`, …; the highlighted option
  shows the hover state). A hidden native `<select>` with an option per item submits, resets, and
  validates. The combobox's own default (its `defaultValue`) follows the label it shows, so a form
  reset doesn't blank it when the value stays (a controlled select whose owner ignores the reset).
  `value` is one string or `null`; `open` is controllable too. Enter, Space, and the
  arrow keys up and down open the list, and typing opens it on the first option starting with
  what's typed (WAI-ARIA APG's select-only combobox; nothing is chosen by typing); the sideways arrow keys choose the option before or after,
  by direction. Root takes `items` (`{ value, label, disabled?, group? }`); the ready-made renders
  every part. Options with a `group` sit together, in the order each group first appears, in an
  `ItemGroup` (`role="group"`, `pf-select-item-group`) named by its `ItemGroupLabel`
  (`pf-select-item-group-label`); options without one render as before. Composing, list the
  options in `selectGroupedItems(items)`' order (`selectItemGroups(items)` gives the runs) so the
  arrow keys follow the eye. One value only: no `multiple` yet.
- **The number field** parses and formats in `locale`, else the browser's language
  (`navigator.language`), else the platform's `Intl` locale, else `en-US`. **When server
  rendering, pass `locale`**: the server's language can differ from the browser's, and the text it
  rendered (`1,234.5` against `1.234,5`) would be re-formatted on hydration.
- **Overlays render in place.** The menu, tooltip, and dialog have an unstyled `Root` element
  (test id `pf-<name>-root`) around their trigger and a `Positioner`, and draw the preset's surface
  as `Content` (`data-pf-part="content"`, `pf-<name>-content`; the registry's `root` slot styles
  it). Nothing is portaled: the provider's theme, `dir`, and registry reach the overlay as any part,
  and server rendering and hydration see one tree. An overlay rendered inside a dialog or a sheet
  (in its body, say) is inside the host's stacking context, so it draws over the host, whole; one
  rendered outside a modal host stacks at its own layer, beneath it. A clipping or stacking ancestor can cut a menu or
  tooltip off; `positioning={{ strategy: "fixed" }}` escapes most. Each surface stacks at its
  layer of the theme's stacking scale (the positioner takes the surface's `z-index`) and animates
  on `data-state`; `usePresence` (Zag's presence machine on the surface) keeps the positioner and
  surface showing while the exit animation runs, then `hidden`, at once when none runs. `Trigger` is a `<button>`, or any component with `as` (`as={Button}`,
  `as={IconButton}`), which takes the rest of its props; the ready-mades draw it as a `Button`
  labeled with `trigger`, and render none without it (open them with `open`). `open`,
  `defaultOpen`, and `onOpenChange` are controllable on all three.
- **The menu**'s ready-made takes `items` as data: `value`, `label`, and optionally `valueText`,
  `disabled`, `closeOnSelect`, `supportingText` (a line under the label), `leadingIcon`,
  `trailingIcon`, `trailingText`, and the icons' `mirror*` flags. An item with `type`
  (`"checkbox"` or `"radio"`) toggles: it's a `menuitemcheckbox` or `menuitemradio` with
  `aria-checked` from `checked`, calls `onCheckedChange(checked)`, and fills while checked.
  `groups` (`{ id, label?, items }[]`) render after `items`, each an `ItemGroup` (`role="group"`)
  named by its `ItemGroupLabel` when it has a label. Every item's label sits in `ItemContent`,
  with its `ItemSupportingText`. Root takes `vibrant` (the tertiary container's colors) and
  `grouped` (each group its own tile; the ready-made sets it when given `groups`, unless given),
  `onSelect({ value })`, `closeOnSelect`, `loopFocus`, `typeahead`, and `positioning`
  (`bottom-start` by default). Open, the surface holds focus and the highlighted item shows the
  hover state (`data-pf-hover`).
  An item with `items` opens a submenu, as the ready-made's `submenu` says: `cascade` (a
  `Submenu` beside the item), `drill` (the menu shows the submenu's items in its place under a row
  that goes back, headed by the item's label; `onSelect` hears only the leaves), or `auto`, the
  default, decided as each submenu opens (before it's painted): it cascades when the submenu, at
  its own measured width and height, fits beside the open menu on either side and down from its
  item or up from it, within the window, any ancestor of the trigger that clips its overflow (a
  narrow side panel drills), and the nearest CSS container (`container-type`), or the one the
  ready-made's `container` names (`container-name`). Else the menu drills into it when a press or
  a key opened it; when the pointer resting on the item did, the item drills at the next press.
  A server's render cascades. `menuSubmenuRoom(menu, row, submenu, anchor, container)` and
  `menuSubmenuBoundary` (`@pureform/binding-web`) replace `watchMenuSubmenuRoom` and the
  old two-argument `menuSubmenuRoom`. Composed menus cascade.
- **The tooltip** opens on hover after `openDelay` (400 ms), on keyboard focus, and on a touch held
  on the trigger (500 ms, as React Native's long press; a plain one goes 1.5 s after), and points the
  trigger's `aria-describedby` at itself. The ready-made renders `supportingText` in its part, and
  a `Caret` with `caret`. `RichTooltip` is the rich one (it replaces `variant="rich"`): `subhead`,
  `supportingText`, and `actions` in their parts, `interactive` unless told otherwise. Unless it's
  `interactive`, the whole tooltip, positioner and all, lets the pointer through: Zag lays the
  positioner out at the corner of its containing block as it opens, before placing it, where it
  would otherwise take the pointer from a trigger there and close the tooltip. `disabled` stops
  the tooltip, not the trigger.
- **The dialog** is fixed over the viewport and centered (inline layout styles on the
  positioner), with the scrim's registry entry drawing the `Backdrop` (`pf-dialog-backdrop`; Root's
  `testId` and `unstyled` take a `backdrop` key). While a modal dialog is open, Zag keeps focus in
  it, hides the rest of the page from assistive technology, and stops the page scrolling. The
  `Headline` (an `<h2>`) names it and the `Body` describes it. The ready-made takes `icon` (turning
  on the `icon` variant), `mirrorIcon`, `headline`, `body`, and `actions`; `Dialog.CloseTrigger`
  closes it (`as={Button}`).
- **The full-screen dialog** runs on the same Zag machine, in a positioner that fills the viewport
  (no padding, no backdrop). Its `Header` holds the `CloseTrigger` (the ready-made draws an icon
  button named by `closeLabel`, "Close" by default, with `closeIcon` or a cross), the `Headline`
  and the `ConfirmAction` (a text button); the `Body` scrolls. Zag focuses the first focusable
  element, the close trigger. The ready-made takes `trigger`, `closeLabel`, `closeIcon`,
  `headline`, `confirmAction` and `body`. Import it from `@pureform/solid/fullscreen-dialog`.
- **The side sheet drags to dismiss** (fix-layout), as MDC-Android's `SideSheetBehavior`: a touch or
  a pen dragging `Content` sideways toward its edge moves it; let go at least halfway out or on a
  flick (`SIDE_SHEET_VELOCITY_THRESHOLD`, 500px/s) it closes, asking `onClose` first, else it settles
  back on its spring. Vertical moves stay the content's native scroll (`touch-action: pan-y`); a
  mouse selects text as ever; a coplanar sheet drags too, its positioner giving its room in the layout up as it moves (so the content beside it widens). The bottom sheet's `dragHandle={false}`
  (now a Root prop too) gives its body the top padding the handle gave it.
- **`onClose` on the dialog, the full-screen dialog and the side sheet.** Root's `onClose` is asked,
  as the bottom sheet's, before any close of their own: Escape, a press on the scrim (the dialog and
  the side sheet; an `alertdialog` or `closeOnInteractOutside={false}` doesn't close on one), and
  their `CloseTrigger`s, through binding-core's `closeAsker`. `true` closes, `false` keeps it open, a
  promise keeps it open until it settles (a rejection keeps it open). Closing it through a controlled
  `open` doesn't ask, by design. A `BackButton` and the full-screen dialog's `ConfirmAction` don't close
  by themselves, so they don't ask. An app's own Cancel button asks `onClose` by being a
  `CloseTrigger` (`<Dialog.CloseTrigger as={Button}>Cancel</Dialog.CloseTrigger>`); a button that
  sets `open` itself closes without asking. Every overlay takes binding-core's one
  `OverlayCloseProps`.
- **The sheets** run on the same Zag machine. `BottomSheet` sits at the bottom of the viewport and
  `SideSheet` against its end edge. Both are modal by default (a backdrop, focus kept inside and
  given back to the trigger, a click outside closes it); `modal={false}` is a standard sheet that
  leaves the page usable, with no backdrop. A coplanar side sheet (`modal={false} coplanar`)
  stays in the page's layout. The bottom sheet's `DragHandle` closes it on a press, and on a drag
  down. With the default `partiallyExpandable`, a sheet taller than half the screen
  opens partly (its top at half the screen, Compose's `PartiallyExpanded`; `partiallyExpandable={false}`
  opens it fully, as Compose's `skipPartiallyExpanded`), and a drag or a press on the handle moves it
  between partly and fully open (`expanded` controlled, `defaultExpanded`, `onExpandedChange`, which hears only those drags and presses, not an opening at a rest); a
  drag down from partly open closes it. Where a drag goes is Compose's rule: 56px past where it
  rested, or a flick at 125dp/s. A partly open sheet is placed again when it or the window resizes,
  and the body is in the tab order only while it overflows. A settle after a drag starts at the release's
  speed. Without `aria-label`, the handle is named for what a press does. Root's `onClose` is asked before any close of its own:
  Escape, the scrim, a press on the handle, or a drag. `true` closes, `false` keeps it open (a
  dragged sheet settles back), and a promise keeps it open (a dragged sheet holding where it was
  let go) until it settles (resolved `true` leaves). Closing it through a controlled `open` (the app's own `setOpen(false)`) doesn't ask: by design, as in Radix and MUI, the app already decided. The side sheet's ready-made draws a back icon
  button when given `onBack`, and always a close icon button. Import them from
  `@pureform/solid/bottom-sheet` and `@pureform/solid/side-sheet`; the drag handle alone from
  `@pureform/solid/drag-handle`.
- **The color picker** runs Zag's color picker, inline: `ColorPicker.Root` takes `value`/
  `defaultValue`/`onValueChange` (any CSS color in; hex out, `#rrggbb` or `#rrggbbaa` when not
  opaque; the default is `#6750a4`), `onValueChangeEnd`, `disabled`, `readOnly` and `name` (its
  hidden input submits the hex). Inside it, `Label` and `Content` hold the `Area` (saturation and
  brightness, HSB), a `ChannelSlider` per `channel` (`hue`, `alpha` over a transparency grid),
  `Control` with the `ValueSwatch`, the `HexField` (an outlined text field: Enter or leaving it
  sets the color, other text marks it invalid until left) and the `EyeDropperTrigger` (an icon
  button, rendered once mounted where the browser has `EyeDropper`), and the `SwatchGroup` of
  `SwatchTrigger`s (`value`; `aria-pressed` while it's the value). The ready-made takes `label`,
  `area` (default on), `alpha`, `swatches`, `inputLabel`, `eyeDropper` and `eyeDropperLabel`.
  Import it from `@pureform/solid/color-picker`.
- **The splitter** runs Zag's splitter: `Splitter.Root` takes the `panels` (`id`, `minSize`,
  `maxSize`, in percent or `"240px"`), `size`/`defaultSize`/`onSizeChange` (percent, the default
  read once; without either the panes share the room from the first render), `anchors`,
  `keyboardResizeBy` and `orientation`; each `Panel` takes its `id`, and a `ResizeTrigger`
  (`id` `"list:detail"`, `label`, default "Resize panes") sits between two, holding Material's
  drag handle pill (Compose's `VerticalDragHandle`, which grows while pressed or dragged). A drag
  or the arrow keys resize the panes (Shift moves 10%, Home and End to the limits). When a drag
  lets go, the divider snaps to the nearest anchor, or the next one the way it was flung past
  200px/s, as Compose's pane expansion: `SPLITTER_ANCHORS` (either edge, 240px from either edge,
  half) by default, `anchors={[]}` to rest where it's let go. The snap runs on Compose's spring
  (`SPLITTER_SETTLE`) from the release's speed, as an inline `transition` on the two panes'
  `flex-grow`: while it runs, a pane's own `transition` (from its `style` or a class) gives way
  to it, and an inline one is put back once the snap ends. Put a pane's transitions on an element
  inside it to keep them running during a snap. A pane's content scrolls natively.
  The ready-made takes `panes` (each with its `content`) and `resizeLabel`. Import it from
  `@pureform/solid/splitter`.
- **The snackbar** is its `Root`: a `role="status"` region, hidden once closed and its exit
  animation over, that closes itself after `duration` (5000 ms; `null` to stay) unless the pointer or focus is in it. `onOpenChange`
  gets `{ open, reason }` (`timeout`, `action`, `close`, `escape`, `open`); `onAction` runs before
  the action asks to close. The ready-made takes `supportingText`, `action` (the button renders
  only when given), `closeLabel` (the close button's name; it renders only when given), and
  `closeIcon` (a cross unless given). Placing it is the app's. `class`, `style`, and `slotProps` are
  keyed by part on every ready-made.
- **The snackbar queue:** `createSnackbarQueue()` gives `show(options)` (an id) and `dismiss(id?)`;
  `<SnackbarHost queue={queue} offset="80px" />` shows its snackbars one at a time, centered at
  the bottom above `offset` (a navigation bar's or a FAB's room). Each takes the ready-made's props
  (`layout` too) and `duration`, `onAction`, `onOpenChange`; the next shows once the one before has
  faded out (`Snackbar.Root`'s `onExitComplete`). Import them from `@pureform/solid/snackbar`.
- **The toast** (outside Material 3): `const toaster = createToaster({ placement: "bottom-end" })`
  is Zag's toast store; `<Toaster toaster={toaster} closeLabel="Dismiss" />` shows its toasts, and
  `toaster.success({ title, description, action: { label, onClick } })` (`info`, `warning`,
  `error`, `loading`, `create`, `promise`, `dismiss`) adds one. Each shows its type's icon in the
  type's color (the theme's `success`, `warning`, `error` and `info` groups), its title and
  description, an action, and a close button unless `closable: false`. Swiping one sideways past
  half its width (or flicking it) dismisses it, unless `closable: false`. Zag times, pauses (hover,
  focus) and stacks them; the region sits at the theme's snackbar layer. Compose with
  `Toast.Group` (children: `(toast, index) => …`) and `Toast.Root` and its parts. Import from
  `@pureform/solid/toast`.
- **The table** (`@pureform/solid/table`) holds the sort (`sort`, `defaultSort`, `onSortChange`;
  a sortable column starts at `sortStart`, turns, then clears unless `sortClearable` is false)
  and, with a `selectionMode`, the chosen rows (`selection`, `defaultSelection`,
  `onSelectionChange`) behind a checkbox column. A sort header is a button, so Tab reaches it and
  Enter or Space sorts, the header cell saying so in `aria-sort` (WAI-ARIA's sortable table). The
  ready-made `Table` takes `columns` (`id`, `header`, `footer`, `sortable`, `cell`, `value`) and
  `rows` and sorts them; `striped`, `stickyHeader` and `density` style it.
- **The time picker and time input** (`@pureform/solid/time-picker`, `@pureform/solid/time-input`)
  hold the time as `HH:mm` (`value`, `defaultValue`, `onValueChange`), on a 12 or 24-hour clock
  (`hourCycle`, else the `locale`'s). The picker's selectors choose what the dial sets; the dial is
  a slider (arrows, Page Up/Down, Home/End; Enter moves to the minutes) and a pointer drags it,
  letting go of an hour moving to the minutes. `mode="scroll"` shows spin buttons instead. The
  input's fields take typed numbers once they read as an hour or minute. With `name`, a hidden
  input submits the time. Put the picker in a `Dialog` for Material's modal picker; `actions` takes
  its buttons.
- **The paginator** (`@pureform/solid/paginator`) takes the item `count` and a controllable `page` and
  `pageSize` (`defaultPage`, `onPageChange`, …) on Zag's pagination. The ready-made shows a page-size
  select (`pageSizeOptions`, default 10, 25, 50 and 100; `hidePageSize` removes it), a range label
  ("1 – 10 of 95", a polite live region) and previous and next buttons, with first and last under
  `showFirstLastButtons`. Changing the page size keeps the first item of the page shown. `translations`
  words the labels; `disabled` disables every control. Compose with `Paginator.Root` and its parts;
  the triggers take `as={IconButton}`. The numbered pages Zag offers aren't drawn.
- **The toolbar** (`@pureform/solid/toolbar`) renders its `items` as an icon button per element
  with an icon (named by its label) and a text button per element without; `selected` makes an element a toggle. `class`/`style`/`slotProps` are keyed by its `root`, and
  `iconButtonProps` and `buttonProps` reach the buttons it draws. `placement` (`floating`, `docked`),
  `orientation` and `color` (`standard`, `vibrant`) pick the bar. With `overflow`, it measures
  its elements and the room its parent gives it, and moves those that don't fit, from the end,
  into the menu behind an overflow button (`overflowLabel`, "More options"; `overflowIcon`); the
  server renders them all, and the browser hides the rest once mounted. The arrow keys along the
  bar (mirrored under `rtl`), Home and End move focus among its elements. `Toolbar.Root` is the
  bar alone, for your own buttons (no overflow then).
- **The tabs** are an unstyled `Root` (Zag's root, `pf-tabs-root`) around the tab list (`List`,
  `data-pf-part="list"`, drawn by the tabs' `root` slot) and the panels (`Content`, unstyled, one
  per tab, `hidden` while its tab isn't selected). Only the selected tab takes focus from Tab; the
  arrow keys left and right select the tab before or after, by direction, and Home and End the
  first and last (`activationMode="manual"` waits for Enter or Space). `value` is controllable
  (`string | null`). The ready-made takes `items` (`{ value, label?, "aria-label"?, icon?,
  mirrorIcon?, disabled?, content? }`; a tab without a label shows only its icon, named by its
  `aria-label`), puts `aria-label` and `aria-labelledby` on the tab list, turns on the `icon`
  variant when any tab has an icon (`inlineIcon` sets a primary tab's icon beside its label),
  selects the first enabled tab unless given a value, and renders a panel per item with `content`.
  Tabs without panels switch something else and name no panel (`Tab`'s `controls={false}` in
  compound use). Each `Tab` wraps its children in its content (`tabContent`,
  `data-pf-part="tab-content"`), as Material's tabs do, so compound tabs written with `Icon`,
  `Label`, and `Indicator` in a `Tab` get it too: a primary tab's indicator spans the content (at
  least 24px), a secondary one the tab. The ready-made addresses it by slot (`class`, `style`,
  `slotProps`, `testId`), and `Tab` takes its props as `tabContentProps`. Each tab draws its own
  indicator; Zag's moving indicator isn't used. When the value changes (a click, a key, a
  controlled `value`), Root slides the new tab's `Indicator` in from where the old one is drawn
  (`slideIndicator`, design doc §9.10), over the `transform` transition its style declares, moving and resizing it between tabs
  whose content differs in width: not on mount or hydration, not under reduced motion, and from
  where a running slide has got to.
- **The navigation bar and rail** share their parts and behavior: a `<nav>` (name it with
  The bar's `itemLayout="horizontal"` and the rail's `expanded` put labels beside icons. The rail
  takes a `header` (a `Header` part: menu button, FAB) and `modal`: it then renders in Zag's
  dialog over the scrim, along the viewport's start edge, open while `open` (controllable; Escape
  and a click on the scrim close it). `modal` is read once, when Root mounts.
  The page content they switch isn't theirs: wrap it in a `FadeThrough` given the same `value`
  for Material's transition between destinations.
  `aria-label`) of destinations, each a link when it has an `href` and a button otherwise, reached
  in turn with Tab (arrow keys do nothing). `value` (the current destination, controllable) marks
  its item with `aria-current` (`"page"` on a link, `"true"` on a button), which draws its pill and
  fills its icon. A click asks to move; with links, the app's router follows the `href` as usual.
  `disabled` on Root or an item disables buttons and marks links `aria-disabled` (their click is
  stopped). The ready-made takes `items` (`{ value, label, icon?, mirrorIcon?, href?, disabled?
  }`).
- **The list item** has no machine. Root is a `<div>` row, a link with `href`, or any element with
  `as` (`as="button"` gets `type="button"`); a link or a button is `interactive` (state layer, focus
  ring) unless told otherwise. `selected` sets `aria-current`, `disabled` a button's `disabled` or
  `aria-disabled`. The ready-made takes `headline`, `overline`, `supportingText`, `leading`,
  `trailing`, `trailingText`, `mirrorLeading`, `mirrorTrailing`, and sets `lines` from them (one,
  two with an overline or supporting text, three with both) unless given. `Leading` and `Trailing`
  are `aria-hidden` (give `aria-hidden={false}` to one that says something), except a
  trailing control: `trailingControl` (the `Trailing` part's `control`) leaves a button or a switch
  there reachable. `leadingType` sizes
  the leading part for an icon, avatar, thumbnail, or video, and `position` places a segmented
  list's tile. `swipeAction` puts the item in a `frame` with its `action`
  (composed: `ListItem.Frame` around `ListItem.Root` and `ListItem.Action`): the action sits
  under the row (after it in the DOM, so Tab reaches the row first; the row is stacked over it), beside it rather than in it, and dragging the row toward the inline start (or
  the arrow keys on the focused row; Escape closes) slides it over the action, which is `inert`
  until revealed. `revealed`, `defaultRevealed`, `onRevealedChange` and `swipeWidth` (px, 80;
  the preset's `actionWidth` token) control it, on the ready-made item or on `Frame`;
  `actionColor="error"` colours a destructive action with the error container. Since the action
  isn't inside the row, a link, a button, or an expandable item (with a `region`) swipes too.
  `Root` no longer takes `swipeable` or the swipe props: `Frame` replaces them.
- **The list** is a `<ul>` (`listAnatomy`, `pf-list-root`) with each list item in an `<li>`
  (`List.Item`, `pf-list-item`). `variant="segmented"` sets the items apart as tiles, and
  `tokens` are the list's own. Its `density`, `color` and `leadingType` (`icon`, `avatar`,
  `thumbnail`, or `video`) are every item's defaults. In a segmented list, each item
  takes its `position` (`first`, `middle`, `last`, or `single`), which shapes its corners: the
  ready-made sets it from the item's index, an item's own winning; composing, set it on each
  `ListItem` with `listItemPosition(index, count, true)` from `@pureform/binding-core`. The ready-made takes `items` (a list item's content and props, with an optional
  `value` as its key: a row stays while its value, else its index, does, and follows its item's
  props, so a list made again from data keeps its rows), `class`/`style`/`slotProps` keyed by the
  list's own parts (`root`, `item` for each `<li>`), and `listItemProps`, every item's `class`,
  `style`, `slotProps`, `unstyled`, `testId` and `tokens` under the item's own (the selection
  list takes the same). A `ListItem` alone isn't in a list; put it in `List.Item`, or give it `as="li"` in
  your own `<ul>`.
- **Progress indicators** (`LinearProgress`: `Track` (holding `TrackBefore` and `TrackAfter`, the indeterminate track's rounded parts either side of the sliding indicator and its gaps), `Indicator`, `StopIndicator`; `CircularProgress`: `Track` with its two halves and arcs and its rounded ends `TrackTailCap` and `TrackHeadCap`, then the indicator's halves and arcs, then its rounded ends `TailCap` and `HeadCap`) have no machine: Root is a
  `role="progressbar"` with `aria-valuemin`, `aria-valuemax`, and `aria-valuenow`, and `value`
  (from `min` to `max`, 0 to 100 by default) sets the preset's `value` token as a percentage.
  Without a value (or with `indeterminate`) it's indeterminate: no `aria-valuenow`, and the preset
  animates it. Name it with `aria-label`. `<LinearProgress value={40} aria-label="Uploading" />`.
  `shape="wavy"` draws the indicator as a wave (M3 Expressive). The ready-made ones draw the track
  in every case (flat or wavy, with or without a value); `track={false}` leaves it out, with the
  linear one's stop dot (the indicator stays). Composed, leave out `Track` and `StopIndicator`.
  Every arc and bar ends rounded, the circular one's through its cap parts (a wavy circular
  indicator's ends follow its wave).
- **The loading indicator** (`LoadingIndicator`: `Root`, `Container` holding `Indicator`) has no
  machine: Root is a `role="progressbar"` with no value, and the preset turns and morphs the
  indicator (a turn only under reduced motion). `variant="contained"` puts it on a round
  container. Name it with `aria-label`. Import it from `@pureform/solid/loading-indicator`.
- **The slider** runs Zag's slider machine (`@pureform/machines/slider`). Each thumb's handle has
  the `slider` role and takes focus and the keys (arrows by `dir`, Home, End, Page Up and Down);
  the root takes the pointer. `value` is controllable as a number, or a range's numbers
  (`defaultValue={[20, 60]}`), and reported in the shape given. `centered`, `stops` (`true` or
  values), `valueIndicator`, and `orientation` add M3's configurations. Each thumb submits
  through a hidden input (`name`, or `name[]` for a range). The ready-made puts `aria-label` (one
  per thumb for a range), `aria-labelledby`, `aria-describedby`, and `aria-valuetext` on the
  handles. Compose with `StartTrack`, `Track`, `ActiveTrack`, `MarkerGroup`/`Marker`, and per
  thumb `Handle` (holding `StateLayer`), `ValueIndicator`, `Input`; `insetIcon` (or `InsetIcon`
  between `ActiveTrack` and the handles) draws an icon in the active track from size `medium` up; where
  the active track is too short for it, it's marked `data-pf-overflowing` and sits at the start of
  the inactive track, in its content colour.
  Removed: the native
  `<input type="range">` (the handle replaces it).
- **The card** has no machine. Root is a `<div>` surface, a link with `href`, or any element with
  `as`; a link or a button is `interactive` (state layer, hover lift, touch target) unless told
  otherwise, and `disabled` disables a button or sets `aria-disabled`. The ready-made takes its
  content as children and renders `TouchTarget` first while interactive. Material's sections are
  parts too (`Media`, `Header`, `Avatar`, `HeaderText`, `Headline`, `Subhead`, `HeaderAction`,
  `Content`, `SupportingText`, `Actions`, `Footer`; Root's `padded={false}` lets them pad
  themselves), and `ActionArea` is the card's own action beside other controls: a link with
  `href`, else a `<button>`, emitting to the card's source, `disabled` with Root unless given. The
  ready-made takes the sections as content props (`headline`, `media`, `actions`, …) and, when it
  acts beside `actions` or a `headerAction`, moves its action and Root's element props to the
  action area (design doc §9.9). `useComponent` takes `entryActive`, which of the anatomy's
  indication entries shows now, and a part an entry names as its `layer` holds the layer.
- **The search bar** runs the text field machine: Root is a `<label>` around `Leading`
  (`aria-hidden`), the `<input type="search">`, and `Trailing` (not hidden: it can hold actions).
  `value` is controllable; `placeholder`, `name`, `form`, `required`, `disabled`, `readOnly` go to
  the input, and so do the ready-made's `aria-label`, `aria-labelledby`, `aria-describedby`,
  `list`, and autocomplete ARIA. Content: `leading`, `trailing`, `mirrorLeading`, `mirrorTrailing`.
- **The fade through** (`@pureform/solid/fade-through`, m3a) is Material's transition between content
  that isn't spatially related: `<FadeThrough value={destination}>…</FadeThrough>` around the page
  content, with the navigation bar's or rail's `value`. A new `value` fades the shown page out (it
  grows to 105%), then the new one in as it grows from 80% on the theme's `spatialDefault` spring;
  the fades are linear, `short2` out and `short4` in after `short2`, as Compose's 90 and 210ms.
  Reduced motion keeps the fades only. The first page doesn't animate; the leaving page
  (`data-state="closed"`) leaves the flow, is `aria-hidden` and `inert`, and goes once its
  animations end (at once unstyled); meanwhile the root is `data-transitioning` and clips, so a
  taller old page doesn't spill. The entering page drops `data-state` once its animations end. Children are the content or a function of the value,
  `{(value) => <Page of={value} />}`. Each page keeps the content it was given when its value came in; content that reads
  the signal setting `value` takes the function form, so the leaving page keeps its own. Props: `value`, `testId`, `unstyled`, `as`, and the element's own.
- **The ripple** is the layer a press ripple draws in: put `<Ripple />` inside a positioned
  surface. It runs pureform's ripple machine with `useReducedMotion()` (no ripples while motion is
  reduced) and the `ripple` slot's class for each ripple. Props: `disabled`, `effect`
  (`"ink-well"` or `"ink-sparkle"`), `centered`, `allowPropagation`, `getSurfaceEl`.
  `slotProps.root` customizes the layer; `slotProps.ripple` customizes the decorative ink's
  `class`, `style` and identifying attributes, merged after registry and provider styling.
  The renderer retains ownership of the ink's dimensions and animation. `testId` names both parts.
- **Single-part components** (`Avatar`, `Badge`, `Media`, `Separator`, `Scrim`, `SupportingText`, `Text`,
  `Icon`, `TouchTarget`) are Root alone (`Avatar.Root` is the same component): their variants,
  `tokens`, `testId`, `unstyled`, `as`, and the element's own props, `class` and `style` included.
  The badge is a `<span>` of its children (`<Badge>3</Badge>`), or a dot with `size="small"`, with
  `placement="anchored"` on the corner of its positioned parent; `label` names it (`role="img"`),
  and a dot without one is `aria-hidden`.
  The avatar is a `<span>` (`role="img"` named by `label`, or hidden without one) holding, with a
  `src`, an `Image` (decorative, `hidden` until it has loaded; Zag's avatar machine) and a `Fallback`
  (its children, shown until then and if the picture fails; `onStatusChange` reports it), else its
  children alone. Compose with `Avatar.Root`, `Avatar.Image`, `Avatar.Fallback`. Media is an `<img>` (`as="video"` for a
  video). The separator is an `<hr>` (another element gets `role="separator"`). The scrim and touch
  target are `aria-hidden`. Text takes the preset's `style` group as `textStyle`, since `style` is
  the element's. The icon is hidden unless given a `label` (then `role="img"`), flips under `rtl`
  with `mirror`, and provides `useIconStyle()` to what it holds.
- **The checkbox is a `<label>`** around the native input, as Zag expects, so a click on its touch
  target toggles it. Name it with `aria-label`, or point a `<label for>` at `ids.input`; don't
  wrap it in another label. The input carries every native state the CSS reads (`:checked`,
  `:indeterminate`, `:disabled`, `aria-invalid`), and the form reset and fieldset rule are the
  binding's (below).

#### Plain form primitives

`@pureform/solid/field` has `Field`, `Label`, `Input`, `Textarea`, `Description` and `ErrorText`
(each also at its own subpath, `@pureform/solid/input`): for a form in the theme without
Material's floating label. `Field` connects the pieces inside it: the label's `for`, the
control's `aria-describedby` (the description and error it holds), and its `disabled`,
`invalid` and `required`, which a piece's own prop overrides. Without children it renders
them from `label`, `description` and `error` (an `error` marks it invalid, and so does a
mounted `ErrorText` unless `invalid` is given). `Input` and `Textarea` are the native elements,
with their own props (`name`, `type`, `onInput`, which still run); their text is pureform's
controllable `value`, `defaultValue` and `onValueChange({ value })`: uncontrolled, it changes on
its own; controlled, each edit asks once and the element goes back to `value` unless the owner
moves it. A form reset puts an uncontrolled one back to its default and reports
`reason: "reset"`; a controlled one reports the default and waits for the owner. The server
renders the value. The date and time types keep the browser's pickers (use `DatePicker` and
`TimePicker` for Material's). A `NativeSelect` inside a `Field` takes its id (so the label's `for`
names it), states and descriptions, its own props winning.

```tsx
<Field required>
    <Label>Email</Label>
    <Input type="email" name="email" />
    <Description>We won't share it</Description>
    {taken && <ErrorText>Taken</ErrorText>}
</Field>
<Field label="Bio" description="A line or two" />
<Input value={name()} onValueChange={(d) => setName(d.value)} aria-label="Name" />
<Field>
    <Label>Colors</Label>
    <NativeSelect multiple name="colors" items={colors} defaultValue={["red"]} />
</Field>
```

### Provider

```tsx
<PureformProvider
    registry={registry} // from .pureform, or a fake one in tests
    dir="rtl" // written on its element, passed to machines; "ltr" at the root
    motion="reduce" // "system" | "reduce" | "full"; writes data-pf-motion when supplied
    defaults={{ button: { variant: "tonal" } }}
    slotProps={{ button: { label: { class: "caps" } } }}
    theme="teal" // a named theme, or a runtime one: seedTheme({ seed: "#006A60" })
    overrides={{ "colors.primary": "#006a60" }} // token vars in its element's style
    hydrate="reuse" // or "regenerate": how the client gets a server-rendered runtime theme
>
    <App />
</PureformProvider>
```

It renders a `div` with `display: contents` holding `dir`, `data-pf-motion`, and its theme's
attributes, so the CSS (which reads them from an ancestor) and the browser agree with what
components read. Other props (`class`, `style`, `data-*`) go on that element. Nested providers
inherit what they leave out.

**Themes at run time.** `overrides` (token paths, as React Native takes them) become CSS vars in
the element's `style`, named by the registry's `vars`, on the server too. A runtime theme (a
`RuntimeTheme` such as `seedTheme` from `@pureform/material/runtime-theme`) puts the theme
attribute on the element with its scope, `pf-<hash>` of its input, and both schemes' vars in one
`<style data-pf-theme="pf-…">` block in the head, through `useHead` from `@solidjs/web` keyed by
the scope (providers with the same theme share it). On the server the generator must be loaded:
`await preloadTheme(theme)` before rendering (it warns once in development otherwise). With
`hydrate: "reuse"` (the default) the client adopts the server's block and loads nothing; with
`"regenerate"`, or without a server block, it generates (loading the generator after mount the
first time). `useThemeVars()` gives the generated vars. A server render with `renderToString`
and no `</head>` hands the head tags to its `onHead` option.

| Hook             | Returns                                                                            |
| ---------------- | ---------------------------------------------------------------------------------- |
| `usePureform()`  | `Accessor<PureformState>`: the resolved provider state, the root's with none       |
| `useRegistry()`  | `Accessor<AnyRegistry>`; reading it throws when no provider has a registry         |
| `useDirection()` | `Accessor<"ltr" \| "rtl">`: pass it to every machine as `dir`                      |
| `useThemeVars()` | the nearest runtime theme's generated vars, `undefined` while reusing the server's |
| `useMotion()`    | `Accessor<MotionSetting>`: the nearest supplied setting, `"system"` with none      |

The state `usePureform()` gives is one object for the provider's life, with a memo behind each
field: a component depends on the fields it reads (`state().dir`), and only a field whose value
changed updates its readers (`defaults`, `slotProps`, and `overrides` compare their entries).
Every component reads the provider, so with the whole state as one value, a change to any
setting ran most of a page again (Solid's diagnostics reported `HUGE_FAN_OUT`). Read a field
untracked as `untrack(() => state().dir)`; `untrack(state).dir` reads the field's memo outside
`untrack`.

The fields components read (the registry, `dir`, `motion`, `defaults`, `slotProps`, and the
indication) resolve over the parent's same fields alone, apart from the theme, `overrides`, and
`hydrate`, which reach components as CSS only. So changing those runs the provider and what reads
them through `usePureform()`, not the components under it, even where nested providers both set
`defaults` or `slotProps` for a component, whose merged entries would otherwise be built again
(200 buttons under two such providers: 4.7 ms to 0.1 ms per switch). The provider's own options
compare by identity, as React's do.

### Indication

How interactive components show hover, focus, and press (design doc §9.8): the state layer and
the focus indicator are the preset's CSS, and the indication picks their tokens; the ripple
draws in a layer element inside each surface.

```tsx
import {
    defineIndication,
    materialIndication,
    noIndication,
} from "@pureform/solid";

<PureformProvider registry={registry} indication={noIndication}>
    {" "}
    {/* every component under it */}
    <Button
        label="Save"
        indication={materialIndication({ ripple: "ink-sparkle" })}
    />
</PureformProvider>;

// An app's own: a softer hover, a thicker focus ring, and a press that scales the surface.
const soft = defineIndication({
    name: "app:soft",
    tokens: { stateHoverOpacity: 0.04, focusIndicatorThickness: 4 },
    web(target, source) {
        return source.subscribe((_, state) => {
            target.surface.style.scale = state.pressed ? "0.98" : "";
        });
    },
});
```

- **The default** is `materialIndication()` (the ink-well ripple). The provider's `indication`
  is inherited and overridable by a nested provider; a component's `indication` prop overrides
  it for that component. The provider writes its indication's tokens as theme-level vars on its
  element (`--opacity-state-hover`, `--sizes-focus-indicator-thickness`); a component's prop
  writes them as instance tokens on its root, so they don't reach a nested component. A
  provider's `focusIndicatorColor` has no theme-level token, so it reaches each component's
  root as an instance token. An indication that sets `focusIndicatorThickness` to 0 warns once
  in development.
- **The layer** is an empty `<span aria-hidden="true" data-ripple-layer>` with the ripple's
  `root` class, rendered first inside the anatomy's surface while the indication has
  `layer: true`, on the server too. The card and the list item show indication only while
  interactive (a link, a button, or `interactive`).
- **The effect** (`web`) runs after mount with the trigger, the surface, the layer, the source,
  and `{ centered, reducedMotion(), dir(), registry }`. The binding doesn't track the layer
  element: the target's `layer` finds it in the surface when the ripple draws.
- **Sources.** Every interactive component takes `interactionSource` (on Root and the
  ready-made component; a composite's items take one each: `Tabs.Tab`, `Menu.Item`,
  `RadioGroup.Item`, a navigation `Item`, or `interactionSource` in an item's data; the
  snackbar's `Action` and `Close`). Components sharing a source show each other's hover and
  press: the binding marks a hover or press from another origin with `data-pf-hover` or
  `data-pf-active` on the element the preset matches it on (the trigger, or the root around a
  native input), after mount only. Focus is never forwarded.

| Hook                                  | Returns                                                                                                                                                  |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createInteractionSource()`           | a stable `MutableInteractionSource`                                                                                                                      |
| `useInteractionState(source)`         | `Accessor<InteractionState>`: hovered, focused, focusVisible, pressed, dragged; idle on the server                                                       |
| `useIndication(source, { centered })` | `{ surface, layer }`: props for an app's own surface (ref, handlers that emit to `source`, forwarded attributes) and the layer to render first inside it |

```tsx
function Tile() {
    const source = createInteractionSource();
    const indication = useIndication(source, { centered: false });
    return (
        <div class="tile" {...indication.surface}>
            {indication.layer}
            Open
        </div>
    );
}
```

### Registry hooks

```ts
useClasses(name, () => selection): Accessor<ClassSlots<N>>   // over the provider's defaults
useClassFactory(name: StaticComponentName): ClassFactory<N>  // throws for a lazy entry
useLazyClassFactory(name: LazyComponentName): Accessor<ClassFactory<N>>
```

A static entry gives a plain memo. A lazy entry gives an async memo resolving to classes, which
suspends to the nearest `<Loading>` and serializes for hydration. `useLazyClassFactory` memoizes
with `ssrSource: "client"` and warns in development when it runs on the server.

### Building a component

```tsx
const ButtonContext = createContext<{ scope: ComponentScope<typeof buttonAnatomy>; api: … }>();

export function Root(props: RootProps) {
    const id = createUniqueId();
    const dir = useDirection();
    const selected = useControllable("Button", "selected", props);
    const service = useMachine(button.machine, () => ({
        id, dir: dir(), disabled: props.disabled, ...selected.machineProps(),
    }));
    const api = createMemo(() => connectButtonWeb(service, normalizeSolidProps));
    const scope = useComponent(buttonAnatomy, {
        selection: () => ({ variant: props.variant, tokens: props.tokens }),
        testId: () => props.testId,
        unstyled: () => props.unstyled,
    });
    return (
        <ButtonContext value={{ scope, api }}>
            {scope.render("root", {
                element: "button",
                as: () => props.as,
                machine: () => api().getRootProps(),
                ref: partRef(service, "root"),
                states: () => ({ pressed: api().pressed }),
                props: omit(props, ...ROOT_PROPS),
            })}
        </ButtonContext>
    );
}

export function Icon(props: PartProps & { mirror?: boolean }) {
    const { scope, api } = useContext(ButtonContext);
    return scope.render("icon", {
        element: "span",
        machine: () => api().getIconProps(),
        states: () => ({ mirrored: props.mirror }),
        props: omit(props, "mirror"),
    });
}
```

The full example, with a ready-made `Button` over `slotPartProps`, is
`src/__fixtures__/button.tsx`.

- `scope.part(part, options)` returns the merged props as a live view to spread yourself;
  `scope.render` also renders the element (`as` overrides it), passes the user's `ref` and
  `children`, and for an icon part (`mirror: true` in the anatomy) provides its element to
  `useIconStyle()`.
- **State attributes:** `states` sets only `STATE_ATTRIBUTES` (`data-pf-hover`, `data-pf-active`,
  `data-pf-dragging`, `data-pf-filled`, `data-pf-mirror`), `""` when on and absent when off.
  Everything else (`aria-checked`, `aria-pressed`, `:disabled`, …) comes from the machine's
  props or the native element.
- **Test ids:** `pf-<scope>-<part>` by default; Root's `testId` is a prefix (`save` →
  `save-root`) or ids by part.
- `unstyled` (Root's, `true` or per part, or a part's own) drops the registry's class and token
  style for that part. Parts outside the AST's slots never get registry classes.
- Ready-made components take `class`, `style`, and `slotProps` keyed by part; `testId` and
  `unstyled` go to Root whole. `createSlotProps(props)` computes every part's props from them
  together, once: `slots("label")` is the label's, to spread from a variable (`const label =
  slots("label")`, then `{...label}`; a call inside a spread makes a memo of its own). When the
  three are literals the compiler passed as is (or absent), each part's props are a plain object;
  otherwise a live view of one memo, so a later change still reaches every part.
  `slotPartProps(props, part)` gives one part's, with a memo of its own.
- **Repeated parts** (a calendar's `cell`, a table's `row` and `cell`, steps, stars, slides, tabs,
  menu and list items, slider thumbs, toasts, files) take a value or a function of the copy
  (`PerInstance<V, I>`) in `class`, `style`, `slotProps` and `unstyled`:
  `<Table class={{ row: (row) => (row.selected ? "picked" : undefined) }} />`. A part's copy is
  passed as an accessor, `slots("row", () => row)`; the function runs in a memo of that copy's,
  again when the copy changes. Plain values keep the plain path.
- `optionalPart(props, key, Part, WhenPresent)` picks the part a ready-made renders for an optional
  content prop: none for an absent literal, `Part` for a present one (no `Show`), else
  `WhenPresent`. An icon slot's `WhenPresent` renders with `optional: true`, which builds the
  content once inside the part's icon context and renders the element only while it's there;
  text slots use `whenPresent(Part)`, a `Show` around the part.

**Per-part cost.** A part is one memo (its merged props, from `merge` over the compute function),
its element's spread and children effects, and, for a part with `as`, `dynamic`'s memos. A part
without `as` renders its element through `dynamic(…, { static: true })`, which makes no
computation, on the server as on the client. Its children are read where the element inserts them,
with no memo of their own. One ready-made interactive list item row (a button with an avatar,
supporting and trailing text) creates 68 reactive nodes, down from 144; `list-item/row-cost.component.spec.tsx`
holds that budget.

### Controllable state and forms

```ts
const checked = useControllable("Checkbox", "checked", props);
// checked.machineProps(): { checked, defaultChecked (read once), onCheckedChange }
useFormReset(inputElement, {
    resetsTo: () => checked.resetsTo() === true, // controlled value, else the default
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
const fieldsetDisabled = useFieldsetDisabled(inputElement); // OR it into the machine's disabled
```

- A defined value prop controls the state; switching between defined and `undefined` warns once
  per instance in development.
- A form reset calls the callback with `reason: "reset"`. Zag's own reset (during the `reset`
  event, to the value at creation) is reported when uncontrolled and dropped when controlled; the
  binding then sends the real default.

### Motion and icons

- `useReducedMotion(): Accessor<boolean>`: the nearest supplied `"reduce"` (true), `"full"` (false),
  or `"system"` (the OS preference), `false` for system until mounted. Omission inherits; explicit
  `system` resets outer overrides. Provider-aware CSS and `_motionSafe` work before hydration
  and require Chrome 111+, Safari 18+, Firefox 151+
  ([implementation](../css-lowering/README.md#reduced-motion)).
- `usePresence(open, onShow?): { present: Accessor<boolean>; ref }`: an overlay's presence on
  Zag's presence machine: `present` while open and while the surface given to `ref` runs its exit
  animation, `false` once it ends (at once when none runs). `onShow` gets the surface each time it
  shows, and may return what undoes it (the dialog stacks its positioner there, in the next
  frame).
- `useIconStyle(): Accessor<IconStyle>`: inside an icon part, its measured `{ size, color,
  filled }`, following the component's state; elsewhere `{ size: undefined, color:
  "currentColor", filled: false }`.

### `@pureform/solid/internal/zag`

Zag.js machines run as Solid 2 services. Zag's own Solid adapter (`@zag-js/solid`) still
targets Solid 1, so this is a port of its version 1.46.0, with the same exports:

| Export                       | What it does                                                                                              |
| ---------------------------- | --------------------------------------------------------------------------------------------------------- |
| `useMachine(machine, props)` | Runs a Zag machine. `props` can be an object or an accessor; any prop may be `undefined`.                 |
| `normalizeProps`             | Turns Zag's React-shaped part props into Solid 2's: event names, lowercase attributes, hyphenated styles. |
| `mergeProps(...sources)`     | Merges part props lazily: classes, styles, and handlers combine; other keys take the last value.          |
| `useSyncExternalStore`       | An external store's snapshot as a signal.                                                                 |
| `Key`                        | A list keyed by a property or function, built on Solid 2's `<For keyed>`.                                 |

It's internal: components use it, apps shouldn't. When `@zag-js/solid` supports Solid 2, the
port is swapped out by changing imports. What changed from Zag's adapter, and why, is in the
design doc's §8. Beyond Zag's adapter, `normalizeProps` writes ARIA booleans as `"true"` and
`"false"` (Solid 2 writes `true` as an empty attribute), and a machine's watches run untracked,
since they read props and context on purpose (otherwise Solid's development diagnostics warn
`STRICT_READ_UNTRACKED` on every watched change). A machine's context and refs are set up
untracked too: Zag's select reads its props there once (the items of its initial value). The props
a machine's refs read later are untracked as well: refs hold what it reads when an event fires
(the interaction emitters read their source then), which can be during Solid's own updates, as a
focused element removed from the page blurs inside the effect that removes it. And a
machine checks its watches right after its own writes (a sent event, a context write, its start),
in the same batch, with each bindable reading its last write rather than the value Solid shows
before the next flush (`readingLatest` in `bindable.ts`). So what a watch derives (the select's
highlighted item, from its highlighted value) reaches readers in the same flush as what it
follows; as effects only, it came a flush later, and Solid reported `EFFECT_RELAY_TEAR`. Each
watch's effect stays, for what changes from outside, such as a prop. A watch that follows a
controlled prop still writes a flush later, so what readers show must not come from one: the
select's machine (`@pureform/machines/select`) derives its selected items from its value and its
items rather than keeping them in context from a watch, so a controlled select updates in one
flush.

## Build and test

Through the omni MCP (or `omni run`):

- `build`: Vite library build into `dist/`. JSX is left as written (`dist/index.jsx`, and shared
  chunks are `.jsx` too, since an app's Solid plugin reads JSX only in files named so), so the
  app's Solid plugin compiles it for the DOM or the server; the `solid` export condition points
  there, as does `import`. Identifiers aren't minified, so components stay capitalized.
- `test:unit`: the type-level specs (`*.types.spec.ts`), in Node. `test:component`: Vitest in
  browser mode (Chromium; `CHROMIUM_PATH` from `.env.local`), with type checks; the specs are
  `*.component.spec.tsx`, beside each component. The specs use a fake registry (`src/__fixtures__/registry.ts`, button and checkbox
  classes that name the selection, `togglesRegistry()` for the toggles, and `textInputsRegistry()` for the text field, text area, select, and the menu the select draws its list with). Each component's spec covers rendering, keyboard, controlled
  and uncontrolled state, test ids, `unstyled`, slot overrides, and forms; the core helpers'
  specs use a smaller example button (`src/__fixtures__/button.tsx`).

### Adding a component

Copy `src/button/` or `src/checkbox/`: the contract (Root's own props, the selection, the machine
props) goes in `@pureform/binding-core`'s `src/components/<name>.ts`; the component file creates
its part context with `createPartContext`, makes one `useComponent` call in Root, and renders each
part with `scope.render`. Add the entry to `vite.config.ts`'s `lib.entry` and the subpath to
`package.json`'s `exports`. Then add it to the shared suites in `tests/component-suites`, which
check the cross-cutting rules against Solid and React together (see that package's README).

## Worth knowing

- Never spread a Solid props object in a contract helper (`{ ...props }`): it reads every getter,
  `children` included, so children render outside Root's context and the server throws. Read
  named props only.
- In Solid 2, `useContext` throws when there's no provider for a context created with
  `undefined`, so an optional context needs a `null` default.
- The overlays' ready-made triggers import the `Button` (`../button`), so a menu, tooltip, or
  dialog subpath brings the button's part code with it.
- A dialog with no focusable element inside takes focus on its surface (`tabindex="-1"`); after
  the snackbar's action closes it, focus goes back to the page.
- The development warning for a stale generated registry calls `trainVersionMismatch`, which finds
  nothing until it is recorded.
- A registry entry's kind is read once per component instance; swapping the registry for one
  whose entry kind differs isn't followed.
- `useIconStyle` doesn't see a style that changes by a pseudo-class alone (`:hover`) with no
  transition.
- The ready-made `Button`, `Chip`, and `ListItem` build their icon content (`icon`, `leading`,
  `trailing`) once, inside the part's icon context. The other ready-mades' optional icon slots
  (the dialog's, search bar's, text field's, select's, switch's) still read the prop once to test it
  and build it again inside the part.
- A ready-made decides from the props object the compiler made whether a slot-keyed or content prop
  is a literal (`isStatic`); props that come through a `merge` (a spread of a call, the ready-made
  `List`'s items) always take the reactive path, since the server and the client build merges
  differently and must render the same parts.
- Ids from `createUniqueId` and hydration keys follow the owner tree, so they changed when the
  parts dropped memos; the markup around them is the same.
- A controlled checkbox's or switch's native input is put back after a click the owner ignores,
  in a microtask once the machine and the owner have handled it (`syncCheckedInput`); a radio
  group's radios likewise (`syncRadioInputs`).
- `useFormReset` takes `writeDefault` for a control whose native default isn't one input's: the
  radio group writes every radio's (`setRadioDefaults`), tracking the form through its first
  radio.
- `solid-js` and `@solidjs/web` are peers at the exact release candidate the package is tested
  with (design doc §11).
