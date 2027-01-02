## [v0.1.0-rc.21] - 2027-01-02

#### Bug Fixes
- (**web**) clamp overlay viewport dimensions, enable scrolling, and honor sameWidth (#165) - (18ea1bd) - Clarence Delmacio Manuel

## [v0.1.0-rc.20] - 2027-01-01

#### Bug Fixes
- (**solid-web**) avoid eagerly evaluating props.children in Splitter.Root (#161) - (7b1c09c) - Clarence Delmacio Manuel
- (**solid-web**) memoize props.panes once in Splitter ReadyMade (#163) - (61659f2) - Clarence Delmacio Manuel

#### Features
- (**web**) add theme-preserving Portal and portal ready-made overlays by default (#160) - (b16a900) - Clarence Delmacio Manuel

## [v0.1.0-rc.19] - 2027-01-01

## [v0.1.0-rc.18] - 2027-01-01

#### Bug Fixes
- (**solid,preset,rn-adapter**) fix list reactivity, toggle colors, and RN corners (#155) - (627506e) - Clarence Delmacio Manuel
- (**splitter,carousel**) address PR #151 review findings - (21af662) - Clarence Manuel
- (**layout-media**) address CodeRabbit Round 2 review findings - (4523226) - Clarence Manuel

#### Features
- (**bottom-sheet**) allow dragging anywhere on the sheet surface (#143) - (be1f3ee) - Clarence Delmacio Manuel
- (**animate,preset,bindings**) add M3 Expressive GPU container motion and Storybook polish fixes (#144) - (5fef9c6) - Clarence Delmacio Manuel
- Zag parity (1/2) — overlays, selection popups, hover-card, and color-picker popover (#146) - (2fe2189) - Clarence Delmacio Manuel
- Zag parity (2/2) — form controls, slider/tags, navigation/utils, and Storybook showcase (#147) - (e0d09cd) - Clarence Delmacio Manuel
- (**components**) wire Tier 3-4 Zag parity features across renderers (#156) - (4e711ca) - Clarence Delmacio Manuel

## [v0.1.0-rc.17] - 2026-12-30

## [v0.1.0-rc.16] - 2026-12-30

## [v0.1.0-rc.15] - 2026-12-29

## [v0.1.0-rc.14] - 2026-12-29

#### Bug Fixes
- (**solid-web,react-web,icons**) avoid menu drill relay tear and Solid icon mount overhead (#133) - (b7ccbb6) - Clarence Delmacio Manuel

#### Features
- [**breaking**] unify ReadyMade entry unions, item parity, and trigger/actions slots (#134) - (fc6dcf5) - Clarence Delmacio Manuel

## [v0.1.0-rc.13] - 2026-12-28

#### Bug Fixes
- (**fsm-solid**) flush machine watch in propsMemo to prevent EFFECT_RELAY_TEAR (#128) - (38ea177) - Clarence Delmacio Manuel

## [v0.1.0-rc.12] - 2026-12-27

## [v0.1.0-rc.11] - 2026-12-27

#### Features
- [**breaking**] split @pureform/react and @pureform/solid into -web packages (#124) - (7fb7622) - Clarence Delmacio Manuel

## [v0.1.0-rc.10] - 2026-12-26

#### Bug Fixes
- preserve text-field change value, RN layout effect, and unify peer catalog (#122) - (1b66ade) - Clarence Delmacio Manuel

## [v0.1.0-rc.9] - 2026-12-26

#### Bug Fixes
- resolve Storybook icon, field placeholder, carousel, and RN layout bugs (#112) - (31cff44) - Clarence Delmacio Manuel
- resolve DockedDatePicker, DatePicker, DateInput, and FabMenu bugs (#113) - (ca3f909) - Clarence Delmacio Manuel
- align DockedDatePicker invalid input and RN FabMenu Tab focus parity (#114) - (008ef9b) - Clarence Delmacio Manuel
- resolve RTL icon mirroring, RN overlay/select/caret bugs, and rating contrast (#116) - (8f37721) - Clarence Delmacio Manuel

#### Features
- (**fsm**) migrate button, checkbox, and select to FSM architecture (Phase 1 POC) (#95) - (fd89366) - Clarence Delmacio Manuel
- (**fsm**) migrate Phase 2 custom machines off Zag (#97) - (501db4e) - Clarence Delmacio Manuel
- (**fsm**) Phase 3A-1 — migrate switch, radio-group, button-group, avatar, and clipboard (#98) - (28aa0b9) - Clarence Delmacio Manuel
- (**fsm**) Phase 3A-2 — migrate paginator, rating-group, tabs, accordion, stepper (#99) - (46b5fe0) - Clarence Delmacio Manuel
- (**fsm**) migrate presence, dialog, popover, and tooltip off zag (Phase 3B-1) (#100) - (10d5ec4) - Clarence Delmacio Manuel
- (**machines**) migrate Phase 3B-2 components to @pureform/fsm-core (#101) - (9c3abff) - Clarence Delmacio Manuel
- (**machines**) migrate slider, splitter, and carousel to pure FSMs (Phase 4a) (#103) - (dea3f19) - Clarence Delmacio Manuel
- (**machines**) migrate menu and combobox to pure FSMs (Phase 4b) (#104) - (e4fbf21) - Clarence Delmacio Manuel
- (**fsm**) migrate remaining 6 Phase 4 machines to zero-Zag FSMs (#105) - (a9cc1a9) - Clarence Delmacio Manuel
- decommission Zag and harden platform boundaries (Phase 5) (#106) - (2de031d) - Clarence Delmacio Manuel
- (**icons**) add runtime icon provider, useIcon hook, and migrate all 27 components (#109) - (9d7fba7) - Clarence Delmacio Manuel
- (**icons**) emit per-icon cssIcons manifest for build-time icon availability (#111) - (d1eced0) - Clarence Delmacio Manuel
- (**storybook-web**) make story prop controls opt-in via @control (#117) - (7c82f4b) - Clarence Delmacio Manuel
- [**breaking**] rename state-scoped color props (#119) - (2e8d664) - Clarence Delmacio Manuel

## [v0.1.0-rc.8] - 2026-12-23

#### Bug Fixes
- (**solid**) evaluate JSX element props once to prevent Solid 2 SSR hydration misses (#86) - (b2d0768) - Clarence Delmacio Manuel

## [v0.1.0-rc.7] - 2026-12-22

## [v0.1.0-rc.6] - 2026-12-22

#### Bug Fixes
- (**solid**) clear reactivity warnings - (01fa665) - Clarence Manuel
- (**solid**) drop an unused lint suppression from the date pickers - (440f17a) - Clarence Manuel
- (**solid**) keep initial input values in server markup and on replaced inputs - (f574709) - Clarence Manuel
- clear non-React lint warnings - (bc31cad) - Clarence Manuel

## [v0.1.0-rc.5] - 2026-12-22

#### Bug Fixes
- (**skeleton**) address CodeRabbit review feedback - (b044052) - Clarence Manuel

#### Features
- (**skeleton**) add Zag.js Skeleton component across Solid, React, and React Native - (8b81401) - Clarence Manuel

## [v0.1.0-rc.4] - 2026-12-20

#### Features
- (**side-sheet**) add side prop to open from start or end edge (#69) - (d6f1d1f) - Clarence Delmacio Manuel
- (**overlays**) add scrollable prop to dialogs, sheets, and search view (#70) - (66fb850) - Clarence Delmacio Manuel
- (**dropdowns**) make anchored dropdowns mutually exclusive (#71) - (cc3999a) - Clarence Delmacio Manuel
- (**web**) support as prop across all web parts (#73) - (12d61f0) - Clarence Delmacio Manuel

## [v0.1.0-rc.3] - 2026-12-18

## [v0.1.0-rc.2] - 2026-12-16

#### Bug Fixes
- (**packages**) point published package exports directly to dist (#43) - (6a551b1) - Clarence Delmacio Manuel

## [solid-v0.1.0-rc.1] - 2026-12-14

#### Bug Fixes
- (**solid**) write ARIA booleans as strings, and read bindable props once - (df5a63c) - Clarence Manuel
- (**solid**) run machine watches untracked - (acedaaf) - Clarence Manuel
- (**solid**) name the library's shared chunks .jsx - (aa390a4) - Clarence Manuel
- (**solid**) indication creates the same reactive nodes on the server, so hydration finds them - (004d1b8) - Clarence Manuel
- (**binding-core**) an indication's opacities given as numbers are percentages on the web - (9744d0c) - Clarence Manuel
- (**solid**) read a provider's theme in its effect's tracked half - (98be7c9) - Clarence Manuel
- (**solid**) run a machine's watches in the same batch as its writes - (55ce7b3) - Clarence Manuel
- (**solid**) the select's field keeps its label through a form reset - (e9adf9f) - Clarence Manuel
- (**machines**) derive the select's selected items from its value and items - (be7e331) - Clarence Manuel
- (**solid**) the ready-made tabs make each panel's content once - (0d593f0) - Clarence Manuel
- (**solid**) the ready-made list keeps an item's row by its value - (c9551d1) - Clarence Manuel
- (**solid**) the select reads its items once per change - (c691f66) - Clarence Manuel
- (**solid**) keep navigation destinations on a spread change, and read event-time props untracked - (25cebed) - Clarence Manuel
- (**binding-core**) the select's list stays inside the viewport under a field as wide as it - (2e77077) - Clarence Manuel
- (**solid**) a plain tooltip's positioner lets the pointer through - (dbff37a) - Clarence Manuel
- (**bindings**) the rail names the scrim it draws; navigation parts include the header - (87e45f5) - Clarence Manuel
- (**machines**) an unstyled zag item around each input chip, so focus in it keeps the field focused - (da31354) - Clarence Manuel
- (**solid,react**) the tags input follows a disabled fieldset, and its hidden input follows the tags - (6db9e1c) - Clarence Manuel
- (**bindings**) pass each button group item's interaction source, and key solid's buttons by value - (8622f3e) - Clarence Manuel
- (**preset,solid**) the sheets fade as they slide, and Solid always renders the sheet's backdrop - (890312e) - Clarence Manuel
- (**machines,binding-core,solid,react**) the autocomplete's text follows the value it takes, resets to the default's label, and doesn't lay the page out on mount - (853db4c) - Clarence Manuel
- (**solid**) read the toolbar's orientation in its overflow effect's compute - (44d42eb) - Clarence Manuel
- (**carousel**) pad the row from its token, find an item's page, and read no styles as the machine starts - (0b7de0c) - Clarence Manuel
- (**app-bar**) import the search bar's module so dist types don't resolve to its chunk - (d986135) - Clarence Manuel
- (**solid,binding-core**) draw the calendar controls as icon buttons and count the calendar parts' entries - (259b3b4) - Clarence Manuel
- (**solid**) read an accordion item's and a tree node's leading icon untracked, so hydrating warns of nothing - (4779f90) - Clarence Manuel
- (**solid,react,react-native**) follow the stepper's roles in a column, and keep Content's index read untracked - (e9df050) - Clarence Manuel
- (**bindings**) make the table's empty selection header a plain cell, and read its kind once - (3691cfa) - Clarence Manuel
- (**react,solid**) picker actions don't submit forms; Solid date input skips a range's empty place - (b1e37c1) - Clarence Manuel
- (**solid**) emit internal/zag entry beside its declarations - (7744396) - Clarence Manuel
- (**solid**) keep a menu's children off its machine props; test(rn-adapter): the list item's moving indicator - (b39c3b8) - Clarence Manuel
- an expandable list item's header emits to its source, and warns on a control switch - (7d62228) - Clarence Manuel
- (**date-pickers**) compute today in the user's time zone, not UTC - (8edfe52) - Clarence Manuel
- (**slider**) move the inset icon to the inactive track when the active one is too short - (5e89e4c) - Clarence Manuel
- (**solid**) track the slider inset icon's percents and measures in its effect's compute - (1a4a27b) - Clarence Manuel
- (**list-item**) put a swipeable row's action after the row, stacked under it, so Tab reaches the row first - (2bb8aca) - Clarence Manuel
- (**toolbar**) an unstyled toolbar is vibrant by the provider's default color too - (b5c65c6) - Clarence Manuel
- (**fab-menu**) the ready-made's item count from the first render, so hydration changes nothing; the e2e reads the list's exact hold - (e7faa3e) - Clarence Manuel
- (**react**) a splitter divider used before the machine has measured the root measures it first - (c35bb89) - Clarence Manuel
- (**number-field**) a trigger at a limit is aria-disabled, so the field doesn't read as disabled; fieldsets by the browser's rule for both fields - (925ccd4) - Clarence Manuel
- (**solid**) the color picker's declarations import the text field's and icon button's props by file - (82310cc) - Clarence Manuel
- (**machines,react,solid**) rating reset, fieldset rule and none value; copy that never rejects - (465722f) - Clarence Manuel
- (**color-picker**) the hex field follows the picker through a form reset; cases find the hidden input unnamed; a file upload's state renders on the client alone - (6089220) - Clarence Manuel
- (**preset**) the file upload's error group (a group named invalid reads as the state on React Native), no unread tokens; specs follow the popover's placement and the color picker's machine - (088f993) - Clarence Manuel
- (**machines**) every carousel item is a tab stop, as Material's carousel says - (250e333) - Clarence Manuel
- (**bottom-sheet**) pad the content's top without a drag handle - (833702e) - Clarence Manuel
- (**machines**) a splitter's divider resizes nothing before Zag has sizes, rather than throwing - (25607e0) - Clarence Manuel
- (**machines**) Pin input: follow a changed count (CodeField length) - (c6f35d8) - Clarence Manuel
- (**solid**) watch a collapsing part from the component, so hydrating loses no cleanup - (c53c8b6) - Clarence Manuel
- (**react**) the plain textarea renders a textarea - (9b62d1a) - Clarence Manuel
- (**binding-core**) the form primitives' usage, each subpath importing its piece - (d8a60b3) - Clarence Manuel
- (**react**) shared axis clips its root only while pages move - (79638ba) - Clarence Manuel
- (**react-native**) NativeSelect joins aria-describedby, value typed by multiple; FileUpload form case; number field locale note - (4b0eb5b) - Clarence Manuel
- (**binding-core**) onExpandedChange only for the user's drag or press; nested overlay e2e - (b096e8e) - Clarence Manuel
- merged r9 gate: adapter specs read the exact spring vars; Solid sheets read the spring var untracked; the indeterminate wavy bar clips itself to the wave, not the root to wave and track; rn-parity compares at rest - (5dadf80) - Clarence Manuel
- (**solid**) import untrack in the bottom sheet - (681a7de) - Clarence Manuel
- (**paginator**) the ready-made triggers pass their glyph as the icon button's icon - (baafa01) - Clarence Manuel
- (**fab-menu**) items are tabbable one by one, Tab from the last goes to the FAB - (bf13eee) - Clarence Manuel
- (**side-sheet**) the scrolling body says pan-y, so a sideways touch on it drags the sheet - (0ec56a8) - Clarence Manuel
- (**search-view**) the web's trigger is a native button saying it opens a dialog and whether it's open; the reader reads its aria-expanded - (0275d55) - Clarence Manuel
- (**react**) docked date picker shows the format hint in its input once focused (web) - (814ec4d) - Clarence Manuel
- (**react**) web drill motion runs on the theme's spatial spring - (d21bf91) - Clarence Manuel
- (**preset**) progress track shown by default, track={false} hides it - (9fc394b) - Clarence Manuel
- (**preset**) indeterminate linear track in two rounded parts around the indicator, React Native too - (8e9668e) - Clarence Manuel
- (**preset**) circular progress arcs end rounded (cap parts), track={false} hides the stop dot too - (c114f3b) - Clarence Manuel
- (**binding-core**) tree nests each branch's group in its treeitem (Safari), named from its row, the row showing the treeitem's state; web and React Native - (09f9495) - Clarence Manuel
- (**react**) web select opens on the first option starting with what's typed on the closed field (APG), as React Native - (3ff48c9) - Clarence Manuel
- (**machines**) machines spec reads the select's typeahead change; steadier select and RN progress specs; gap analysis parts - (36bb6c3) - Clarence Manuel
- (**react,solid**) className and style reach Button parts; styleable backdrop - (b0c0dcd) - Clarence Manuel
- (**tsconfig**) exclude specs and test helpers from declaration builds - (b87f503) - Clarence Manuel
- (**solid**) preserve part prop types in ready-made components - (b13951c) - Clarence Manuel
- resolve integration regressions and restore typecheck coverage - (077af2d) - Clarence Manuel
- (**solid**) preserve reactive props and clarify lint-safe setup - (1676d48) - Clarence Manuel
- leave unrated stars unchecked across bindings - (ecf4b76) - Clarence Manuel
- expose current calendar periods consistently across bindings - (74cda4a) - Clarence Manuel
- (**solid**) preserve leading newlines in server-rendered textareas - (8bbb10d) - Clarence Manuel
- synchronize controlled file upload submission after clearing - (f23eab8) - Clarence Manuel
- address backlog review edge cases and stabilize regressions - (3f622b0) - Clarence Manuel
- type snackbar button sources and forward per-instance IDs - (f12799d) - Clarence Manuel
- keep snackbar announcements in a persistent live region - (0364f28) - Clarence Manuel
- (**ripple**) forward ink styling through web part merges - (9388f06) - Clarence Manuel
- stagger composed fab menu items only once their count is known - (1c0b5db) - Clarence Manuel
- resolve nested motion settings across providers and styling adapters - (5818c42) - Clarence Manuel
- carry a called-back fade-through page on from its current frame - (95b5488) - Clarence Manuel
- (**solid**) draw the calendar's previous and next chevrons - (c69ac1b) - Clarence Manuel
- (**solid**) type the icon a calendar step passes to its button - (dac850d) - Clarence Manuel
- size search view triggers from the search bar theme and instance styles - (cd7f51a) - Clarence Manuel
- swipe drags cancel the press feedback and show the dragged state - (d190dbb) - Clarence Manuel
- (**machines**) avoid disabled button interaction relay renders - (cc007d6) - Clarence Manuel
- re-measure an auto submenu's room as a scrolling panel moves its menu - (ee350fc) - Clarence Manuel
- the years list marks the year being shown, as Material's does - (f8b05bc) - Clarence Manuel
- a dropped search view follows the search bar's width - (b9a95b1) - Clarence Manuel
- a disabled search view draws its search bar disabled on the web - (ff9cf47) - Clarence Manuel
- Solid's machine reads, effect callbacks and specs no longer trip the strict-read check - (3093b11) - Clarence Manuel
- the auto-submenu watchers don't observe the page itself - (6bc5428) - Clarence Manuel
- the auto-submenu watchers start once the menus are positioned, in one shared helper - (f73646f) - Clarence Manuel
- Solid joins a part's customised class where the merge tracks it - (412b0f7) - Clarence Manuel
- positioning style holds in either casing, and React Native drops owned keys from the props it returns - (d40c8cb) - Clarence Manuel
- (**solid**) keep the tags input's value in step when the delimiter adds a tag - (9d0eafb) - Clarence Manuel
- (**react,solid**) highlight the shown month in the month list on select - (8058c51) - Clarence Manuel
- (**solid**) reset the tags input after the machine applies the edit - (c887a7f) - Clarence Manuel
- (**date-pickers**) address review on the text-button controls - (49e3c53) - Clarence Manuel
- (**date-pickers**) read the slot children inside the part's tracking scope - (9fefa84) - Clarence Manuel
- (**date-pickers**) default the composed view buttons' label and arrow - (c84edb4) - Clarence Manuel
- (**date-pickers**) treat null slot children as absent on the view buttons - (fe6272a) - Clarence Manuel

#### Features
- (**solid**) port Zag's Solid adapter to Solid 2 - (4c06d13) - Clarence Manuel
- (**solid**) match @zag-js/solid v1's exports in the Zag port - (169fa68) - Clarence Manuel
- (**solid**) add the provider, registry hooks, and part helpers - (806e7a7) - Clarence Manuel
- (**solid**) add the button and checkbox - (1c0a0a9) - Clarence Manuel
- (**binding-core**) providers write their named theme's attributes from the registry - (a235e50) - Clarence Manuel
- (**solid**) PureformProvider writes runtime themes with useHead, and token overrides; useThemeVars - (fc2b140) - Clarence Manuel
- (**solid**) @pureform/solid/switch, radio-group, chip, icon-button, and fab; useUnstyledComponent - (051beb5) - Clarence Manuel
- (**solid**) @pureform/solid/text-field, text-area, and select - (94595bf) - Clarence Manuel
- (**solid**) @pureform/solid/menu, tooltip, dialog, and snackbar; ready-made triggers drawn as buttons - (f879dca) - Clarence Manuel
- (**solid**) @pureform/solid/tabs, navigation-bar, navigation-rail, list, and list-item - (ac6dc28) - Clarence Manuel
- (**solid**) @pureform/solid/linear-progress, circular-progress, slider, card, search-bar, ripple, and the single-part components (avatar, media, separator, scrim, supporting-text, text, icon, touch-target) - (37b8b0f) - Clarence Manuel
- (**binding-core**) every interactive component passes its machine an interaction source - (cd8ceb0) - Clarence Manuel
- (**solid**) indication on every interactive component, the provider's default, and the public hooks - (47751fc) - Clarence Manuel
- (**react**) indication on every interactive component, the provider's default, and the public hooks - (85c789e) - Clarence Manuel
- (**bindings**) overlays stay while their exit animation runs - (f9dbbab) - Clarence Manuel
- (**solid**) the card's action area and sections, compound and ready-made - (b21461a) - Clarence Manuel
- (**solid**) slide the tabs' indicator to the newly selected tab - (d9f7441) - Clarence Manuel
- (**solid**) a tab wraps its children in its content - (b0ed44a) - Clarence Manuel
- (**solid**) icon-only ready-made tabs, named by their aria-label - (64a6073) - Clarence Manuel
- (**solid,react,react-native**) render text field affixes, counter and secure toggle - (6fa24f8) - Clarence Manuel
- (**preset**) progress track, stop indicator and indicator-to-track gap, in every binding - (4907e26) - Clarence Manuel
- (**solid**) segmented lists, menu groups and toggleable items, select option groups - (ec9e5cb) - Clarence Manuel
- (**preset**) button secondaryIcon and chip trailingIcon, corner and toggle morph - (3ca2399) - Clarence Manuel
- (**bindings**) navigation item layout, rail header, expanded and modal rail - (1154b74) - Clarence Manuel
- (**preset**) snackbar layouts and an actions wrapper part - (1a4bc85) - Clarence Manuel
- (**solid**) the slider on zag, with ranges, stops and a value indicator - (21296f8) - Clarence Manuel
- (**tooltip**) [**breaking**] split the rich tooltip into richTooltip, add the caret part - (956c839) - Clarence Manuel
- (**solid**) add the full-screen dialog - (85652a9) - Clarence Manuel
- (**solid**) TagsInput, with an input chip per value, on zag's tags input - (6851103) - Clarence Manuel
- (**bindings**) add Badge to binding-core, Solid, React and React Native - (41c50c4) - Clarence Manuel
- (**solid**) add the button group - (963df20) - Clarence Manuel
- (**solid**) add the split button and the FAB menu, on binding-core contracts - (02780b4) - Clarence Manuel
- (**react**) add the split button and the FAB menu - (1ea268f) - Clarence Manuel
- (**solid**) a snackbar queue and host, and the toast on Zag's toast machines - (cacdb06) - Clarence Manuel
- (**solid**) add the bottom sheet, side sheet and drag handle - (44aab2a) - Clarence Manuel
- (**solid**) Autocomplete on zag's combobox, and SearchView on zag's dialog and combobox - (9023b26) - Clarence Manuel
- (**react-native**) Autocomplete and SearchView - (97e121a) - Clarence Manuel
- (**binding-core,react,solid,react-native**) add the loading indicator and pass the progress shape - (fa44c4c) - Clarence Manuel
- (**solid,react,react-native**) add the app bar - (b176ad4) - Clarence Manuel
- (**solid,react,react-native**) add the toolbar, moving what doesn't fit into an overflow menu - (98f7c03) - Clarence Manuel
- (**bindings**) add the carousel to Solid and React, sized by Material's keylines - (87157b5) - Clarence Manuel
- (**preset**) [**breaking**] remove the text field's supportingRow part - (8d105f2) - Clarence Manuel
- let a container provide tokens to the components inside it - (ad1e05e) - Clarence Manuel
- (**solid**) add the date picker, docked date picker and date input - (f08ef7c) - Clarence Manuel
- add the time picker and time input to the preset, machines, binding-core, Solid and React - (c539eac) - Clarence Manuel
- (**solid**) add the accordion and the tree on Zag's machines - (8209d80) - Clarence Manuel
- (**solid,react**) add the stepper, ready-made and as parts - (81d09c9) - Clarence Manuel
- (**solid,react,react-native**) add the paginator - (9bdba63) - Clarence Manuel
- (**bindings**) add the table to Solid and React, with sort headers, a selection column and stripes - (e69bb96) - Clarence Manuel
- (**solid,react,react-native**) add the grid list parts - (bb5c6e0) - Clarence Manuel
- (**paginator**) follow density and color the page buttons' icons - (27ea1ac) - Clarence Manuel
- (**solid**) chip set, selection list, and scrollable tabs - (6137530) - Clarence Manuel
- (**solid**) menu submenus - (b48666a) - Clarence Manuel
- (**solid**) expandable list items on the accordion machine - (83f0169) - Clarence Manuel
- (**solid**) the navigation rail's section label - (dd033f1) - Clarence Manuel
- a ready-made rail destination's section label - (6046ea7) - Clarence Manuel
- (**components**) avatar image and fallback, list swipe, slider inset icon, search bar max width - (a3e73fd) - Clarence Manuel
- (**list-item**) add an error colour for the swipe action and name its width actionWidth - (80150e7) - Clarence Manuel
- (**bindings**) table sort arrow is always up and turns by state - (3fedd2e) - Clarence Manuel
- (**react,solid**) an unstyled vibrant toolbar recolours its icon buttons - (10379c6) - Clarence Manuel
- (**slider**) the inset icon's cut-off follows the theme's icon size and padding; f1b context - (9e2505e) - Clarence Manuel
- (**navigation**) rail sections from a section tag on each destination; remove sectionLabel - (f89841b) - Clarence Manuel
- (**selection-list**) single selection by default; multiple stays an option - (cfaec91) - Clarence Manuel
- (**list-item**) swipe action beside the row in a frame, so expandable items swipe too - (6c6193a) - Clarence Manuel
- (**table**) the unsorted sort arrow hints the way sortStart sorts - (bb3d12b) - Clarence Manuel
- (**slider**) bindings read the theme's handle clearance for the inset icon's cut-off, with a styled web e2e - (10dca0b) - Clarence Manuel
- (**menu**) the machine marks a menu's first and last groups; the preset rounds them through data-first/data-last - (6a4ae40) - Clarence Manuel
- (**bottom-sheet**) onClose, asked before a drag closes it; a promise holds the sheet where it was let go until it settles (web and React Native) - (79b8045) - Clarence Manuel
- (**menu**) the surface marks its first and last groups from DOM order - (efbd2b5) - Clarence Manuel
- (**bottom-sheet**) every close asks onClose, through binding-core's closeAsker - (662ad41) - Clarence Manuel
- (**bindings**) a storybook export with each binding's provider decorator - (e53e864) - Clarence Manuel
- (**bindings**) storybook hooks leave the scheme to the system unless one is chosen - (dd5b5ae) - Clarence Manuel
- (**menu**) a group's first/last overrides the surface's own marking - (f9c3a90) - Clarence Manuel
- (**solid,react,react-native**) the ready-made date input takes icons and affixes as content - (75bc38e) - Clarence Manuel
- (**react,solid**) FadeThrough, keeping a leaving page until its exit ends - (a1bb24e) - Clarence Manuel
- (**solid**) HorizontalSharedAxis, and transition="sharedAxis" on tabs and a row stepper - (cdf3632) - Clarence Manuel
- (**react,solid**) onClose on the dialog, full-screen dialog and side sheet, and their close triggers ask it - (934f538) - Clarence Manuel
- (**fab-menu**) the list's exit holds for the itemCount the bindings set; 25ms steps after Compose's spring-driven stagger; a waiting item shows its first frame - (ca12bdc) - Clarence Manuel
- transition="fadeThrough" on React Native's row stepper; usage and READMEs for the page transitions - (d267a60) - Clarence Manuel
- (**date-input**) mirrorLeadingIcon and mirrorTrailingIcon on the ready-made (React, Solid, React Native) - (ff90d91) - Clarence Manuel
- (**solid**) the bottom sheet rests partly open (partiallyExpandable, onExpandedChange) - (8f7fb7b) - Clarence Manuel
- (**menu**) a context trigger opens the menu at a right-click or a long press, in React, Solid and React Native - (3863230) - Clarence Manuel
- (**react**) Splitter on Zag's splitter, a drag snapping to the anchors - (68805a3) - Clarence Manuel
- (**solid**) Splitter on Zag's splitter, a drag snapping to the anchors - (2489f2d) - Clarence Manuel
- (**splitter**) controllable size read once, panes shared from the first render; component cases - (0c19eb0) - Clarence Manuel
- (**react**) bottom sheets rest partly open by default, follow a controlled expanded, re-place on resize, and focus their body only while it overflows; the splitter settles on Compose's spring - (1077091) - Clarence Manuel
- (**react**) NumberField on Zag's number input and CodeField on Zag's pin input - (a6d8e3f) - Clarence Manuel
- (**solid**) NumberField on Zag's number input and CodeField on Zag's pin input - (505b2dc) - Clarence Manuel
- (**file-upload**) Zag's file upload machine and the preset's fileUpload recipe - (2a12951) - Clarence Manuel
- (**file-upload**) the contract and the React and Solid bindings - (2b4547d) - Clarence Manuel
- (**file-upload**) the React Native binding, formatted - (af4e7fd) - Clarence Manuel
- (**file-upload**) the cases, the docs and c9b's context - (14cbc27) - Clarence Manuel
- (**solid**) Popover - (828129d) - Clarence Manuel
- (**solid**) ColorPicker on Zag's color picker, with the text field for hex and the icon button for the eye dropper - (723c038) - Clarence Manuel
- (**preset,machines**) rating preset and Zag clipboard and rating-group machines - (7a152ab) - Clarence Manuel
- (**react,solid,binding-core**) CopyButton and Rating - (68a3a4f) - Clarence Manuel
- (**file-upload**) value, defaultValue and onValueChange in place of Zag's names, and a state case - (a6d8bbd) - Clarence Manuel
- (**copy-button**) copied only once written, onCopyError, and a live region announcing the copy - (42ced1e) - Clarence Manuel
- (**color-picker**) the browser's fieldset rule, `form` on the hidden input, a form reset, and the forms case - (208f96a) - Clarence Manuel
- (**motion**) expanding parts grow open and shrink shut (accordion, tree, list item, vertical stepper) - (3aaf774) - Clarence Manuel
- (**side-sheet**) drag toward its edge to dismiss, as MDC-Android's side sheet - (9919515) - Clarence Manuel
- (**react**) @pureform/react/field: Field, Label, Input, Textarea, Description, ErrorText - (0c9d880) - Clarence Manuel
- (**solid**) @pureform/solid/field: the plain form primitives; aria states as strings - (ad4d2a6) - Clarence Manuel
- a subpath per plain form primitive (label, input, textarea, description, error-text), so Storybook draws each; the field's content takes text controls - (49a0076) - Clarence Manuel
- (**binding-core,react,solid**) NativeSelect (a native select with groups, a chevron, controlled value and form reset) - (75279c6) - Clarence Manuel
- (**component-cases,component-suites**) the NativeSelect case in the shared suites; its state layer follows the select - (88db310) - Clarence Manuel
- (**solid**) each plain form piece in its own module; FieldContext exported; controllable Input and Textarea; NativeSelect reads the Field and takes multiple - (9497499) - Clarence Manuel
- (**styling**) write springs' exact parameters as CSS vars; sheet settles read them - (369dd2a) - Clarence Manuel
- (**binding-core**) list item swipe settles from its release speed on the exact spring - (cd4f5be) - Clarence Manuel
- (**binding-core**) side sheet drags when coplanar (web) and standard (React Native) - (19aec75) - Clarence Manuel
- (**react**) list item trailingControl; file upload drops its aria-hidden override - (7e5296a) - Clarence Manuel
- (**menu**) submenu prop on every renderer: cascade, drill, auto (the default: cascade in a window at least 600 wide, else drill) - (10dec44) - Clarence Manuel
- (**tooltip**) a touch held on the trigger shows the tooltip on the web - (638bb4b) - Clarence Manuel
- (**toast**) swiping a toast sideways dismisses it on the web - (24fe682) - Clarence Manuel
- (**menu**) submenu="auto" cascades when a submenu fits beside the open menu, measured, not by the window's width - (b4cb93b) - Clarence Manuel
- (**menu**) drilled submenus animate the menu's size and move the pressed label into the header (React, Solid) - (71f705f) - Clarence Manuel
- (**binding-core**) Menu auto: decide as a submenu opens, by its measured width and height, within a named container (web) - (a2b046f) - Clarence Manuel
- (**binding-core**) Tree: the row is its node's treeitem, taking focus and keys, a branch's owning its group (web and React Native); RN tree keys, roving tab stop, translatable level - (15fa4ca) - Clarence Manuel
- (**binding-dom**) [**breaking**] split the DOM half out of binding-core - (ad3b270) - Clarence Manuel
- (**solid**) [**breaking**] containers take flat own props and drawn-component props - (1893edc) - Clarence Manuel
- (**app-bar**) [**breaking**] searchBar becomes searchBarProps - (30c26df) - Clarence Manuel
- (**solid**) props for the components ready-mades draw - (e1279f9) - Clarence Manuel
- (**binding-core**) per-instance values for repeated parts - (0a5b905) - Clarence Manuel
- (**rating**) per-star values in the ready-made's keyed props - (a4a3482) - Clarence Manuel
- (**date-picker**) per-cell values and the calendar's dead parts wired - (e651bb1) - Clarence Manuel
- (**file-upload**) dead parts wired, per-file and per-toast values, toolbar and tags-input gaps - (165f7c1) - Clarence Manuel
- (**table**) per-copy values for collections and their dead parts wired - (c25f6e7) - Clarence Manuel
- (**menu**) per-copy values for menus, fields and navigation, color picker parts, native triggers - (3b0c191) - Clarence Manuel
- (**tsconfig**) type-check tool config files with a shared node base - (9b44c8c) - Clarence Manuel
- support docked date picker actions and native trigger slots - (7f1b9b6) - Clarence Manuel
- let chipset items customize their own chips across bindings - (0b8a03f) - Clarence Manuel
- let button group items customize their own buttons across bindings - (7aeb9e7) - Clarence Manuel
- let radio group items customize their own radios across bindings - (7a350b8) - Clarence Manuel
- let chip set and button group items take test ids by part - (7dce9c1) - Clarence Manuel
- let toolbar elements customize their own buttons across bindings - (b2c5219) - Clarence Manuel
- let split button and toolbar menu props take a function of each item - (7e297d9) - Clarence Manuel
- support native provider slot props with cross-binding contract tests - (e611def) - Clarence Manuel
- stagger web fab menu items on the theme's slow effects spring - (e638018) - Clarence Manuel
- adapt auto submenus between cascade and drill while open on the web - (f93b5d6) - Clarence Manuel
- add a multiple-value mode to the web Select - (4e69b1e) - Clarence Manuel
- mark chosen options of a multiple Select with a leading check - (2f27650) - Clarence Manuel
- style radio group orientation through the shared preset - (5b9170f) - Clarence Manuel
- list the date picker years as one scrollable range on every renderer - (8aaaf38) - Clarence Manuel
- [**breaking**] key provider slotProps by anatomy part, as an instance's props are - (78727ba) - Clarence Manuel
- monthFormat for the docked picker's month names, and month and year pills that hug their text - (a64cdd4) - Clarence Manuel
- (**date-pickers**) draw the month, year and view buttons as text buttons - (2be1753) - Clarence Manuel
- (**date-pickers**) slide the days in when the shown month changes - (cb6dcdc) - Clarence Manuel

#### Performance
- (**solid**) a memo per provider field, so components update for what they read - (35efec1) - Clarence Manuel
- (**bindings**) find the ripple layer at the first press, and attach parts through refs in React - (2d86d6c) - Clarence Manuel
- (**solid**) track a part's element only when something reads it - (108b1a2) - Clarence Manuel
- (**bindings**) stack the dialog's positioner in the next frame - (555e51e) - Clarence Manuel
- (**solid**) a part makes one memo, and nothing more for its element or children - (0f698f1) - Clarence Manuel
- (**solid**) ready-made components compute their slot props once - (80ac246) - Clarence Manuel
- (**solid**) the list item, button, and chip build their icon content once - (2627657) - Clarence Manuel
- (**solid**) resolve the provider's component fields apart from the theme - (6464f6d) - Clarence Manuel

#### refactor
- [**breaking**] separate web policy from platform-neutral packages - (04567a0) - Clarence Manuel
