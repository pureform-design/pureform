## [v0.1.0-rc.21] - 2027-01-02

## [v0.1.0-rc.20] - 2027-01-01

## [v0.1.0-rc.19] - 2027-01-01

## [v0.1.0-rc.18] - 2027-01-01

#### Features
- (**bottom-sheet**) allow dragging anywhere on the sheet surface (#143) - (be1f3ee) - Clarence Delmacio Manuel
- (**animate,preset,bindings**) add M3 Expressive GPU container motion and Storybook polish fixes (#144) - (5fef9c6) - Clarence Delmacio Manuel
- Zag parity (1/2) — overlays, selection popups, hover-card, and color-picker popover (#146) - (2fe2189) - Clarence Delmacio Manuel
- Zag parity (2/2) — form controls, slider/tags, navigation/utils, and Storybook showcase (#147) - (e0d09cd) - Clarence Delmacio Manuel
- (**machines**) Zag.js parity for date-input and date-picker - (7a498d0) - Clarence Manuel
- (**components**) wire Tier 3-4 Zag parity features across renderers (#156) - (4e711ca) - Clarence Delmacio Manuel

## [v0.1.0-rc.17] - 2026-12-30

## [v0.1.0-rc.16] - 2026-12-30

## [v0.1.0-rc.15] - 2026-12-29

## [v0.1.0-rc.14] - 2026-12-29

#### Features
- [**breaking**] unify ReadyMade entry unions, item parity, and trigger/actions slots (#134) - (fc6dcf5) - Clarence Delmacio Manuel

## [v0.1.0-rc.13] - 2026-12-28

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
- (**machines**) migrate Phase 3B-2 components to @pureform/fsm-core (#101) - (9c3abff) - Clarence Delmacio Manuel
- (**react-native**) migrate Phase 2 & 3 components to shared FSM machines (#102) - (2049ca2) - Clarence Delmacio Manuel
- (**machines**) migrate slider, splitter, and carousel to pure FSMs (Phase 4a) (#103) - (dea3f19) - Clarence Delmacio Manuel
- (**machines**) migrate menu and combobox to pure FSMs (Phase 4b) (#104) - (e4fbf21) - Clarence Delmacio Manuel
- (**fsm**) migrate remaining 6 Phase 4 machines to zero-Zag FSMs (#105) - (a9cc1a9) - Clarence Delmacio Manuel
- decommission Zag and harden platform boundaries (Phase 5) (#106) - (2de031d) - Clarence Delmacio Manuel
- (**icons**) add runtime icon provider, useIcon hook, and migrate all 27 components (#109) - (9d7fba7) - Clarence Delmacio Manuel
- (**storybook-web**) make story prop controls opt-in via @control (#117) - (7c82f4b) - Clarence Delmacio Manuel
- [**breaking**] rename state-scoped color props (#119) - (2e8d664) - Clarence Delmacio Manuel

## [v0.1.0-rc.8] - 2026-12-23

## [v0.1.0-rc.7] - 2026-12-22

## [v0.1.0-rc.6] - 2026-12-22

#### Bug Fixes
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
- (**navigation-rail**) add Material 3 spatial transition on expanded (#72) - (1d17dea) - Clarence Delmacio Manuel

## [v0.1.0-rc.3] - 2026-12-18

## [v0.1.0-rc.2] - 2026-12-16

#### Bug Fixes
- (**packages**) point published package exports directly to dist (#43) - (6a551b1) - Clarence Delmacio Manuel

## [react-native-v0.1.0-rc.1] - 2026-12-14

#### Bug Fixes
- (**react-native**) an icon slot draws a string as a Glyph, as the demo's select arrow was - (aee451a) - Clarence Manuel
- (**react-native**) focus stays with its surface, the slider takes focus and keys, and a disabled navigation ends its presses - (5764836) - Clarence Manuel
- (**react-native**) the select keeps the picked item's label after it leaves the items, as on the web - (10d5202) - Clarence Manuel
- (**react-native**) the modal dialog draws over its scrim - (f31d8b3) - Clarence Manuel
- (**bindings**) pass each button group item's interaction source, and key solid's buttons by value - (8622f3e) - Clarence Manuel
- (**solid,react,react-native**) follow the stepper's roles in a column, and keep Content's index read untracked - (e9df050) - Clarence Manuel
- (**bindings**) make the table's empty selection header a plain cell, and read its kind once - (3691cfa) - Clarence Manuel
- (**preset**) draw the search bar flat, as Compose's level 0 - (48b1399) - Clarence Manuel
- (**slider**) move the inset icon to the inactive track when the active one is too short - (5e89e4c) - Clarence Manuel
- (**react-native**) sheets slide in from their edge - (53b451a) - Clarence Manuel
- (**react-native**) a refused close after a drag springs the sheet back; the drag view takes the surface's place - (a2e8d59) - Clarence Manuel
- (**react-native**) avatar hidden without a label, role img only when named - (048a5e3) - Clarence Manuel
- (**list-item**) put a swipeable row's action after the row, stacked under it, so Tab reaches the row first - (2bb8aca) - Clarence Manuel
- (**rn-adapter**) a delayed spring slide waits inside Animated.spring, not setTimeout - (3faba45) - Clarence Manuel
- (**react-native**) a disabled text field is disabled, not read-only, on the web - (29a9a2e) - Clarence Manuel
- (**react-native**) list items with an href are interactive links - (8d6be86) - Clarence Manuel
- (**machines**) the time picker's hand follows a dragging pointer exactly, and turns the short way - (fba1a70) - Clarence Manuel
- (**react-native**) anchor overlays open from the start to their trigger's layout - (1f0e1ad) - Clarence Manuel
- (**react-native**) a badge in flow keeps its own size - (8c4d5b1) - Clarence Manuel
- (**react-native**) time picker and time input keep their own width, as the badge does - (6a7146e) - Clarence Manuel
- (**react-native**) an inline root is inline-flex on the web too, so a page's block doesn't stretch it - (a6d43d6) - Clarence Manuel
- (**react-native**) stories give a dialog's or sheet's body as its children - (9ef223b) - Clarence Manuel
- (**react-native**) draw a splitter pane's string content as text - (628ca3c) - Clarence Manuel
- (**react-native**) media takes src and its own proportions at auto; a splitter fills its parent - (0693848) - Clarence Manuel
- (**react-native**) a standard bottom sheet draws its trigger and body, and opens in place - (df01dc3) - Clarence Manuel
- (**react-native**) a splitter's string pane takes the surface's text color - (e401328) - Clarence Manuel
- (**react-native**) stories render in a flex root view, as an app's root - (3a3e5b7) - Clarence Manuel
- (**preset**) only React Native's badge takes alignSelf start; the web keeps its parent's alignment - (55ff907) - Clarence Manuel
- (**react-native**) React Native Toaster: the group is a region landmark - (e7942ed) - Clarence Manuel
- (**react-native**) the badge keeps its own size through the preset alone - (3e6e294) - Clarence Manuel
- (**binding-core**) the form primitives' usage, each subpath importing its piece - (d8a60b3) - Clarence Manuel
- (**react**) shared axis clips its root only while pages move - (79638ba) - Clarence Manuel
- (**react-native**) NativeSelect joins aria-describedby, value typed by multiple; FileUpload form case; number field locale note - (4b0eb5b) - Clarence Manuel
- (**react-native**) React Native modal views say aria-modal only on devices; text field input labelled by its label; TextField Disabled story a11y back on - (617b963) - Clarence Manuel
- (**react-native**) React Native Modal named on the web; story a11y checks pass - (23523ad) - Clarence Manuel
- (**machines**) export the color picker from the root; React Native's splitter specs wait for the layout before dragging - (0b9cf86) - Clarence Manuel
- (**react-native**) search view suggestions fill the view (menu items without the menu's surface) - (630a3f8) - Clarence Manuel
- (**react-native**) a floating toolbar hugs its elements - (d8b5c90) - Clarence Manuel
- (**react-native**) a labelled field shows its placeholder only once focused (docked date picker's label over its hint) - (ddc095a) - Clarence Manuel
- (**react-native**) the date input follows a controlled value changed later, keeping focus - (79b5fb3) - Clarence Manuel
- (**react-native**) toggles say aria-pressed, check keys on the web, radio group root id - (e065829) - Clarence Manuel
- (**react-native**) overlay triggers say aria-haspopup and aria-expanded - (9b83884) - Clarence Manuel
- (**react-native**) field ARIA and keys found by the story plays - (82c5f62) - Clarence Manuel
- (**react-native**) navigation and display ARIA and keys found by the story plays - (fffd8dd) - Clarence Manuel
- (**search-view**) the web's trigger is a native button saying it opens a dialog and whether it's open; the reader reads its aria-expanded - (0275d55) - Clarence Manuel
- (**react-native**) the select is a select-only combobox over a listbox of options, with the web's select's keys - (68eed61) - Clarence Manuel
- (**react-native**) a tree branch holds its group, each tree item named from its row with its level and place; specs for the select, tree and search view trigger - (c618179) - Clarence Manuel
- (**react-native**) date input placeholders in the segment's color - (bd64677) - Clarence Manuel
- (**storybook**) React Native FileUpload story picks files through its app scene; file list is a list - (00e97c9) - Clarence Manuel
- (**react-native**) React Native Menu auto: measure the submenu as it opens, its height too, within a named container - (fb4d529) - Clarence Manuel
- (**react-native**) React Native DateInput: separators take the segment's padding, spaced as the web's - (24c8b28) - Clarence Manuel
- (**binding-core**) Fix checks: touch slop in its own module (usage), machines tree spec, typed binding-core loop; select refocuses once more after the Modal - (aba5f52) - Clarence Manuel
- (**preset**) progress track shown by default, track={false} hides it - (9fc394b) - Clarence Manuel
- (**preset**) indeterminate linear track in two rounded parts around the indicator, React Native too - (8e9668e) - Clarence Manuel
- (**react-native**) React Native drill springs width and height, moves only the label, fades the other rows - (faddd23) - Clarence Manuel
- (**preset**) circular progress arcs end rounded (cap parts), track={false} hides the stop dot too - (c114f3b) - Clarence Manuel
- (**react-native**) React Native reads a CSS pixel token as pixels in calc, so an instance's own linear indicator width moves the track parts - (3909e14) - Clarence Manuel
- (**binding-core**) tree nests each branch's group in its treeitem (Safari), named from its row, the row showing the treeitem's state; web and React Native - (09f9495) - Clarence Manuel
- (**machines**) machines spec reads the select's typeahead change; steadier select and RN progress specs; gap analysis parts - (36bb6c3) - Clarence Manuel
- (**preset**) circular ends' angle derived from size, thickness and gap (cap token removed, gap 4px); wavy indicator's ends rounded on its wave, mirrored under rtl - (850144a) - Clarence Manuel
- (**tsconfig**) exclude specs and test helpers from declaration builds - (b87f503) - Clarence Manuel
- (**react-native**) wrap strings given to view parts in text - (64a314b) - Clarence Manuel
- resolve integration regressions and restore typecheck coverage - (077af2d) - Clarence Manuel
- (**react-native**) render dialog action labels as buttons - (4f43e1d) - Clarence Manuel
- (**react-native**) validate colors and clarify imperative contracts - (4b72cc9) - Clarence Manuel
- (**react-native**) preserve easing overrides across nested themes - (0fe180c) - Clarence Manuel
- (**react-native**) omit empty dialog action labels - (f2d5efe) - Clarence Manuel
- (**preset**) preserve intrinsic split button and FAB menu widths - (c728778) - Clarence Manuel
- leave unrated stars unchecked across bindings - (ecf4b76) - Clarence Manuel
- (**react-native**) select half ratings from web press coordinates - (916e201) - Clarence Manuel
- expose current calendar periods consistently across bindings - (74cda4a) - Clarence Manuel
- show slider value indicators during keyboard focus - (f0cdc31) - Clarence Manuel
- (**rn-adapter**) honor odd alternating animation iteration counts - (bf5b7aa) - Clarence Manuel
- (**react-native**) handle rating keyboard presses without native events - (f638fcb) - Clarence Manuel
- address backlog review edge cases and stabilize regressions - (3f622b0) - Clarence Manuel
- (**react-native**) align rating keyboard activation with web semantics - (bacfcae) - Clarence Manuel
- type snackbar button sources and forward per-instance IDs - (f12799d) - Clarence Manuel
- (**react-native**) settle fade through pages without restarting presence - (3a7e559) - Clarence Manuel
- keep snackbar announcements in a persistent live region - (0364f28) - Clarence Manuel
- emit virtual press interactions for click-only activation - (d872f30) - Clarence Manuel
- (**react-native**) wrap pressables only when they have a press handler - (7290577) - Clarence Manuel
- propagate menu dismissal to cascading submenu exits - (c0ebd71) - Clarence Manuel
- draw native wavy circular progress as svg waves - (9e6b883) - Clarence Manuel
- resolve nested motion settings across providers and styling adapters - (5818c42) - Clarence Manuel
- keep motion for a fade-through page that leaves and returns - (13cc0da) - Clarence Manuel
- carry a called-back native shared-axis page on from where it was - (4fafe2d) - Clarence Manuel
- (**react-native**) name the paginator's page size select without drawing its label twice - (b9adf6a) - Clarence Manuel
- (**react-native**) keep date input separators out of the focused look - (7b46c30) - Clarence Manuel
- (**react-native**) grow a text area with its text on the web when autoGrow is on - (76d9574) - Clarence Manuel
- (**react-native**) let standard side sheets own their open state - (ac0cb08) - Clarence Manuel
- size search view triggers from the search bar theme and instance styles - (cd7f51a) - Clarence Manuel
- reserve table row hover feedback for actionable rows across bindings - (9c2a5c7) - Clarence Manuel
- (**react-native**) draw a card's string actions in its content color - (5ef1a7e) - Clarence Manuel
- (**react-native**) group an autocomplete's suggestions and walk them as drawn - (3b44535) - Clarence Manuel
- (**react-native**) name select display inputs without visible labels - (4619843) - Clarence Manuel
- a native docked or contained search view that starts open is anchored to its bar - (a1f2326) - Clarence Manuel
- positioning style holds in either casing, and React Native drops owned keys from the props it returns - (d40c8cb) - Clarence Manuel
- an indeterminate CircularProgress on React Native doesn't rebuild its sampled motion each time its parent renders - (d01ceb7) - Clarence Manuel
- (**date-pickers**) address review on the text-button controls - (49e3c53) - Clarence Manuel
- (**date-pickers**) read the slot children inside the part's tracking scope - (9fefa84) - Clarence Manuel

#### Features
- (**react-native**) the new @pureform/react-native package - (cc58df9) - Clarence Manuel
- (**react-native**) indication over interaction sources, the provider's default, and the component props - (d2c2621) - Clarence Manuel
- (**react-native**) useLayer gives a stacking layer's z-index for an overlay's wrapper - (27d23a6) - Clarence Manuel
- (**react-native**) nested providers' themes combine, as on the web - (68e1b8d) - Clarence Manuel
- (**react-native**) overlays enter and leave as on the web, and stay until their exit ends - (692dc88) - Clarence Manuel
- (**react-native**) a portal host renders overlays over the page, in the theme's stacking layers - (1925c40) - Clarence Manuel
- (**react-native**) a menu given a trigger opens over the page against it and closes itself - (a875684) - Clarence Manuel
- (**react-native**) useSnackbar queues snackbars over the page, one at a time - (8c88f8b) - Clarence Manuel
- (**react-native**) a tooltip given a trigger shows against it over the page - (577a002) - Clarence Manuel
- (**react-native**) a dialog given a trigger or onOpenChange opens modal, over a scrim - (2cf093d) - Clarence Manuel
- (**react-native**) the card's action area and sections, compound and ready-made - (1c3a7c0) - Clarence Manuel
- (**react-native**) slide the tabs' indicator to the newly selected tab - (fd4c363) - Clarence Manuel
- (**react-native**) the tabs' content, with a primary indicator as wide as it - (5067f50) - Clarence Manuel
- (**solid,react,react-native**) render text field affixes, counter and secure toggle - (6fa24f8) - Clarence Manuel
- (**preset**) progress track, stop indicator and indicator-to-track gap, in every binding - (4907e26) - Clarence Manuel
- (**react-native**) list, menu groups and toggleable items, select option groups - (d7adc68) - Clarence Manuel
- (**preset**) button secondaryIcon and chip trailingIcon, corner and toggle morph - (3ca2399) - Clarence Manuel
- (**bindings**) navigation item layout, rail header, expanded and modal rail - (1154b74) - Clarence Manuel
- (**preset**) snackbar layouts and an actions wrapper part - (1a4bc85) - Clarence Manuel
- (**react-native**) slider ranges, centered, stops, value indicator and vertical - (d8e5b13) - Clarence Manuel
- (**tooltip**) [**breaking**] split the rich tooltip into richTooltip, add the caret part - (956c839) - Clarence Manuel
- (**react-native**) add the full-screen dialog - (eee60ad) - Clarence Manuel
- (**react-native**) TagsInput, with an input chip per value - (8fa5484) - Clarence Manuel
- (**bindings**) add Badge to binding-core, Solid, React and React Native - (41c50c4) - Clarence Manuel
- (**react-native**) add the button group, and a controlled selected on the button - (7db7304) - Clarence Manuel
- (**solid**) add the split button and the FAB menu, on binding-core contracts - (02780b4) - Clarence Manuel
- (**react-native**) add the split button and the FAB menu - (7c0564e) - Clarence Manuel
- (**react,react-native**) a snackbar queue and host, and the toast - (c24faf3) - Clarence Manuel
- (**react,react-native**) add the bottom sheet, side sheet and drag handle - (19fe066) - Clarence Manuel
- (**react-native**) Autocomplete and SearchView - (97e121a) - Clarence Manuel
- (**binding-core,react,solid,react-native**) add the loading indicator and pass the progress shape - (fa44c4c) - Clarence Manuel
- (**solid,react,react-native**) add the app bar - (b176ad4) - Clarence Manuel
- (**solid,react,react-native**) add the toolbar, moving what doesn't fit into an overflow menu - (98f7c03) - Clarence Manuel
- (**react-native**) add the carousel on a snapping ScrollView - (facb45d) - Clarence Manuel
- (**preset**) [**breaking**] remove the text field's supportingRow part - (8d105f2) - Clarence Manuel
- let a container provide tokens to the components inside it - (ad1e05e) - Clarence Manuel
- (**react-native**) add the date picker, docked date picker and date input - (b0a5af4) - Clarence Manuel
- (**react-native**) add the time picker and time input - (3b99871) - Clarence Manuel
- (**react-native**) add the accordion and the tree, their state in React - (2160833) - Clarence Manuel
- (**react-native**) add the stepper - (6e64847) - Clarence Manuel
- (**solid,react,react-native**) add the paginator - (9bdba63) - Clarence Manuel
- (**react-native**) add the table, and let a sorted column's arrow win over the hover hint - (428eb5b) - Clarence Manuel
- (**solid,react,react-native**) add the grid list parts - (bb5c6e0) - Clarence Manuel
- (**paginator**) follow density and color the page buttons' icons - (27ea1ac) - Clarence Manuel
- (**preset**) wire springs into the config and let tweens and overlay steps take a spring - (b104ca5) - Clarence Manuel
- (**solid**) chip set, selection list, and scrollable tabs - (6137530) - Clarence Manuel
- (**react-native**) chip set, selection list, and scrollable tabs - (c77f27a) - Clarence Manuel
- (**react-native**) expandable list items, drill-in submenus and the rail's section label - (897545d) - Clarence Manuel
- (**components**) avatar image and fallback, list swipe, slider inset icon, search bar max width - (a3e73fd) - Clarence Manuel
- (**list-item**) add an error colour for the swipe action and name its width actionWidth - (80150e7) - Clarence Manuel
- (**react-native**) spring the overlays' movement beside their fades; settle a dragged sheet on a spring with its release velocity - (1675ea1) - Clarence Manuel
- (**react-native**) a released swipe's spring carries the drag's velocity - (c8e022d) - Clarence Manuel
- (**preset,react-native**) overlay fades on effects springs; menu, tooltip and snackbar shrink to 80% as they fade out - (b2bc60b) - Clarence Manuel
- (**bindings**) table sort arrow is always up and turns by state - (3fedd2e) - Clarence Manuel
- (**react-native**) tabs' indicator slides on a real spring through settle - (fbfc88d) - Clarence Manuel
- (**slider**) the inset icon's cut-off follows the theme's icon size and padding; f1b context - (9e2505e) - Clarence Manuel
- (**navigation**) rail sections from a section tag on each destination; remove sectionLabel - (f89841b) - Clarence Manuel
- (**selection-list**) single selection by default; multiple stays an option - (cfaec91) - Clarence Manuel
- (**list-item**) swipe action beside the row in a frame, so expandable items swipe too - (6c6193a) - Clarence Manuel
- (**table**) the unsorted sort arrow hints the way sortStart sorts - (bb3d12b) - Clarence Manuel
- (**react-native**) a swipeable list item takes onPress on a tap; no swipeable prop - (250adc3) - Clarence Manuel
- (**slider**) bindings read the theme's handle clearance for the inset icon's cut-off, with a styled web e2e - (10dca0b) - Clarence Manuel
- (**bottom-sheet**) onClose, asked before a drag closes it; a promise holds the sheet where it was let go until it settles (web and React Native) - (79b8045) - Clarence Manuel
- (**react-native**) sheets slide by their own measured size, not the window's - (a836f2b) - Clarence Manuel
- (**bottom-sheet**) every close asks onClose, through binding-core's closeAsker - (662ad41) - Clarence Manuel
- (**bindings**) a storybook export with each binding's provider decorator - (e53e864) - Clarence Manuel
- (**bindings**) storybook hooks leave the scheme to the system unless one is chosen - (dd5b5ae) - Clarence Manuel
- (**solid,react,react-native**) the ready-made date input takes icons and affixes as content - (75bc38e) - Clarence Manuel
- (**react-native**) FadeThrough on the engine's presence; presence steps take a delay - (86afdc2) - Clarence Manuel
- (**react-native**) HorizontalSharedAxis on Animated, and transition="sharedAxis" on a row stepper - (9a40bf8) - Clarence Manuel
- (**react-native**) the FAB menu's items stagger in and out (a presence delay, per-item presence) - (de13909) - Clarence Manuel
- (**react-native**) onClose on the dialog, full-screen dialog and side sheet - (931ba52) - Clarence Manuel
- (**fab-menu**) the list's exit holds for the itemCount the bindings set; 25ms steps after Compose's spring-driven stagger; a waiting item shows its first frame - (ca12bdc) - Clarence Manuel
- transition="fadeThrough" on React Native's row stepper; usage and READMEs for the page transitions - (d267a60) - Clarence Manuel
- (**date-input**) mirrorLeadingIcon and mirrorTrailingIcon on the ready-made (React, Solid, React Native) - (ff90d91) - Clarence Manuel
- (**react-native**) the bottom sheet rests partly open (partiallyExpandable, onExpandedChange) - (ef98dc1) - Clarence Manuel
- (**menu**) a context trigger opens the menu at a right-click or a long press, in React, Solid and React Native - (3863230) - Clarence Manuel
- (**react-native**) Splitter with a drag, adjustments and keys, snapping to the anchors - (994ee04) - Clarence Manuel
- (**react-native**) bottom sheet partly open by default, controlled expanded, re-placed on resize; the splitter settles on Compose's spring - (e9db797) - Clarence Manuel
- (**react-native**) NumberField and CodeField over binding-core's arithmetic - (b9cd8e2) - Clarence Manuel
- (**file-upload**) the React Native binding, formatted - (af4e7fd) - Clarence Manuel
- (**react-native**) Popover - (9b05ae9) - Clarence Manuel
- (**react-native**) ColorPicker with its own drags over Zag's color math, gradients by backgroundImage - (e840ac3) - Clarence Manuel
- (**react-native**) CopyButton and Rating - (b9cc571) - Clarence Manuel
- (**component-cases**) CopyButton and Rating cases - (43efa5e) - Clarence Manuel
- (**popover**) open at bottom-start by default, as the menu - (5d8fa04) - Clarence Manuel
- (**copy-button**) copied only once written, onCopyError, and a live region announcing the copy - (42ced1e) - Clarence Manuel
- (**motion**) expanding parts grow open and shrink shut (accordion, tree, list item, vertical stepper) - (3aaf774) - Clarence Manuel
- (**react-native**) a modal side sheet drags toward its edge to dismiss - (38b74c7) - Clarence Manuel
- (**react**) @pureform/react/field: Field, Label, Input, Textarea, Description, ErrorText - (0c9d880) - Clarence Manuel
- (**react-native**) @pureform/react-native/field: the plain form primitives - (0b1d28a) - Clarence Manuel
- a subpath per plain form primitive (label, input, textarea, description, error-text), so Storybook draws each; the field's content takes text controls - (49a0076) - Clarence Manuel
- (**binding-core,react,solid**) NativeSelect (a native select with groups, a chevron, controlled value and form reset) - (75279c6) - Clarence Manuel
- (**react-native**) NativeSelect (a real select on the web, the platform menu on iOS and Android, the Material menu without it) - (19f05bc) - Clarence Manuel
- (**react-native**) each plain form piece in its own module; FieldContext exported; controllable Input and Textarea; NativeSelect in Field, multiple (web select, platform menu toggles, checkable fallback) - (ec7e587) - Clarence Manuel
- (**react-native**) own size is width fit-content, radio and badge join, roots take a user style - (c6ef146) - Clarence Manuel
- (**react-native**) Media source takes ImageSourcePropType - (a7da9df) - Clarence Manuel
- (**react-native**) TimePicker hand springs the short way on React Native; web handle follows the hand along a motion path - (7fcc378) - Clarence Manuel
- (**react-native**) SVG engine off React's frames: browser-run morphs, cross-fades and ripples; native-driver ripples on devices - (8ea3cf3) - Clarence Manuel
- (**binding-core**) side sheet drags when coplanar (web) and standard (React Native) - (19aec75) - Clarence Manuel
- (**react-native**) expanding parts spring their height open and shut on every platform (Expanding), as the web's height transition - (109bd6d) - Clarence Manuel
- (**menu**) submenu prop on every renderer: cascade, drill, auto (the default: cascade in a window at least 600 wide, else drill) - (10dec44) - Clarence Manuel
- (**react-native**) date input segments like the web's (month, day, year in the locale's order; arrows and backspace move along) - (c533dce) - Clarence Manuel
- (**menu**) submenu="auto" cascades when a submenu fits beside the open menu, measured, not by the window's width - (b4cb93b) - Clarence Manuel
- (**react-native**) a cascaded submenu opens and closes with the arrow keys on the web, focus moving in and back - (1e678d5) - Clarence Manuel
- (**rn-adapter,react-native**) menu submenu=auto respects the nearest container's frame - (e23b392) - Clarence Manuel
- (**react-native**) Menu auto re-measures its container when it opens - (2207d9e) - Clarence Manuel
- (**react-native**) Menu auto decides cascade or drill when a submenu opens - (aac1cc8) - Clarence Manuel
- (**rn-adapter**) SVG drawings morph through keyframes' shapes, keyframes ease per step; Storybook React Native draws with the SVG engine - (5cd98a1) - Clarence Manuel
- (**react-native**) TouchTarget, and its story on React Native - (c1d4803) - Clarence Manuel
- (**react-native**) cascaded submenus grow in and fade out; drilled menus spring their height and move the pressed row into the header - (8d830c3) - Clarence Manuel
- (**binding-core**) Tree: the row is its node's treeitem, taking focus and keys, a branch's owning its group (web and React Native); RN tree keys, roving tab stop, translatable level - (15fa4ca) - Clarence Manuel
- (**react-native**) React Native autocomplete: a combobox controlling a listbox of options, with APG list-autocomplete keys - (19566da) - Clarence Manuel
- (**react-native**) React Native select and menus: type-to-find (APG); README for tree, autocomplete and typeahead - (f3e0a9a) - Clarence Manuel
- (**react-native**) React Native small pressables take a hit slop to their touch target - (66f746f) - Clarence Manuel
- (**storybook-web**) Storybook toolbar picks React Native's motion engine - (b40041d) - Clarence Manuel
- (**react-native**) SVG engines run keyframed shapes on reanimated-svg and alternate directions, translucent cross-fades keep their coverage, device ripple clip documented - (037d9d7) - Clarence Manuel
- (**binding-dom**) [**breaking**] split the DOM half out of binding-core - (ad3b270) - Clarence Manuel
- (**react-native**) backdrop test id on dialog and sheets - (d321efc) - Clarence Manuel
- (**react-native**) [**breaking**] containers' tokens are their own, child tokens move to drawn-component props - (2c0c031) - Clarence Manuel
- (**app-bar**) [**breaking**] searchBar becomes searchBarProps - (30c26df) - Clarence Manuel
- (**react-native**) keyed style and slotProps on every ready-made - (cd978f5) - Clarence Manuel
- (**binding-core**) per-instance values for repeated parts - (0a5b905) - Clarence Manuel
- (**rating**) per-star values in the ready-made's keyed props - (a4a3482) - Clarence Manuel
- (**date-picker**) per-cell values and the calendar's dead parts wired - (e651bb1) - Clarence Manuel
- (**file-upload**) dead parts wired, per-file and per-toast values, toolbar and tags-input gaps - (165f7c1) - Clarence Manuel
- (**table**) per-copy values for collections and their dead parts wired - (c25f6e7) - Clarence Manuel
- (**menu**) per-copy values for menus, fields and navigation, color picker parts, native triggers - (3b0c191) - Clarence Manuel
- (**react-native**) sheet, fullscreen dialog and date picker triggers reachable by key - (3fa191a) - Clarence Manuel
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
- reveal and stagger native fab menu items from the same sampled spring - (2d81ebc) - Clarence Manuel
- drive native linear progress from shared motion clocks - (012f6d6) - Clarence Manuel
- adapt auto submenus between cascade and drill while open on native - (35994a4) - Clarence Manuel
- add a multiple-value mode to the Native Select - (ae3313c) - Clarence Manuel
- mark chosen options of a multiple Select with a leading check - (2f27650) - Clarence Manuel
- add a card width variant, filling the parent by default or fitting its content - (20ec90f) - Clarence Manuel
- style radio group orientation through the shared preset - (5b9170f) - Clarence Manuel
- (**react-native**) move carousel focus with the arrow keys on the web - (d0f3988) - Clarence Manuel
- (**react-native**) grow and shrink the indeterminate circular arc on one shared clock - (496eae7) - Clarence Manuel
- list the date picker years as one scrollable range on every renderer - (8aaaf38) - Clarence Manuel
- [**breaking**] key provider slotProps by anatomy part, as an instance's props are - (78727ba) - Clarence Manuel
- monthFormat for the docked picker's month names, and month and year pills that hug their text - (a64cdd4) - Clarence Manuel
- [**breaking**] Native tabs have the web's parts, a root around the list - (1bbb179) - Clarence Manuel
- (**date-pickers**) draw the month, year and view buttons as text buttons - (2be1753) - Clarence Manuel
- (**react-native**) slide the calendar's days when the month changes - (6a74cc5) - Clarence Manuel

#### Performance
- (**react-native**) the radio group's context and radios stay put while its parent renders with equal props - (dc76c3e) - Clarence Manuel
- (**react-native**) tabs, navigation, and menu rows get stable props and skip their parent's renders - (d26c7cc) - Clarence Manuel
- (**react-native**) slots that never move render with React Native's plain views - (f95a286) - Clarence Manuel
- (**rn-adapter**) web ripples grow and fade with the browser's animations - (737d499) - Clarence Manuel

#### refactor
- [**breaking**] separate web policy from platform-neutral packages - (04567a0) - Clarence Manuel
