// A scene in Solid: the ready-made component inside `PureformProvider` with the target's registry.
// The browser (`harness.tsx`) and the server (`server.tsx`) render the same view.

import {
    materialIndication,
    noIndication,
    PureformProvider,
} from "@pureform/solid-web";
import type { Indication } from "@pureform/solid-web";
import { Accordion } from "@pureform/solid-web/accordion";
import { AppBar } from "@pureform/solid-web/app-bar";
import { Autocomplete } from "@pureform/solid-web/autocomplete";
import { Avatar } from "@pureform/solid-web/avatar";
import { Badge } from "@pureform/solid-web/badge";
import { BottomSheet } from "@pureform/solid-web/bottom-sheet";
import { Button } from "@pureform/solid-web/button";
import { ButtonGroup } from "@pureform/solid-web/button-group";
import { Card } from "@pureform/solid-web/card";
import { Carousel } from "@pureform/solid-web/carousel";
import { Checkbox } from "@pureform/solid-web/checkbox";
import { Chip } from "@pureform/solid-web/chip";
import { ChipSet } from "@pureform/solid-web/chip-set";
import { CircularProgress } from "@pureform/solid-web/circular-progress";
import { CodeField } from "@pureform/solid-web/code-field";
import { ColorPicker } from "@pureform/solid-web/color-picker";
import { CopyButton } from "@pureform/solid-web/copy-button";
import { DateInput } from "@pureform/solid-web/date-input";
import { DatePicker } from "@pureform/solid-web/date-picker";
import { Dialog } from "@pureform/solid-web/dialog";
import { DockedDatePicker } from "@pureform/solid-web/docked-date-picker";
import { DragHandle } from "@pureform/solid-web/drag-handle";
import { Fab } from "@pureform/solid-web/fab";
import { FabMenu } from "@pureform/solid-web/fab-menu";
import { FadeThrough } from "@pureform/solid-web/fade-through";
import {
    Description,
    ErrorText,
    Field,
    Input,
    Label,
    Textarea,
} from "@pureform/solid-web/field";
import { FileUpload } from "@pureform/solid-web/file-upload";
import { FullscreenDialog } from "@pureform/solid-web/fullscreen-dialog";
import { GridList } from "@pureform/solid-web/grid-list";
import { Icon } from "@pureform/solid-web/icon";
import { IconButton } from "@pureform/solid-web/icon-button";
import { LinearProgress } from "@pureform/solid-web/linear-progress";
import { List } from "@pureform/solid-web/list";
import { ListItem } from "@pureform/solid-web/list-item";
import { LoadingIndicator } from "@pureform/solid-web/loading-indicator";
import { Media } from "@pureform/solid-web/media";
import { Menu } from "@pureform/solid-web/menu";
import { NativeSelect } from "@pureform/solid-web/native-select";
import { NavigationBar } from "@pureform/solid-web/navigation-bar";
import { NavigationRail } from "@pureform/solid-web/navigation-rail";
import { NumberField } from "@pureform/solid-web/number-field";
import { Paginator } from "@pureform/solid-web/paginator";
import { Popover } from "@pureform/solid-web/popover";
import { RadioGroup } from "@pureform/solid-web/radio-group";
import { Rating } from "@pureform/solid-web/rating";
import { RichTooltip } from "@pureform/solid-web/rich-tooltip";
import { Ripple } from "@pureform/solid-web/ripple";
import { Scrim } from "@pureform/solid-web/scrim";
import { SearchBar } from "@pureform/solid-web/search-bar";
import { SearchView } from "@pureform/solid-web/search-view";
import { Select } from "@pureform/solid-web/select";
import { SelectionList } from "@pureform/solid-web/selection-list";
import { Separator } from "@pureform/solid-web/separator";
import { SideSheet } from "@pureform/solid-web/side-sheet";
import { Skeleton } from "@pureform/solid-web/skeleton";
import { Slider } from "@pureform/solid-web/slider";
import { Snackbar } from "@pureform/solid-web/snackbar";
import { SplitButton } from "@pureform/solid-web/split-button";
import { Splitter } from "@pureform/solid-web/splitter";
import { Stepper } from "@pureform/solid-web/stepper";
import { SupportingText } from "@pureform/solid-web/supporting-text";
import { Switch } from "@pureform/solid-web/switch";
import { Table } from "@pureform/solid-web/table";
import { Tabs } from "@pureform/solid-web/tabs";
import { TagsInput } from "@pureform/solid-web/tags-input";
import { Text } from "@pureform/solid-web/text";
import { TextArea } from "@pureform/solid-web/text-area";
import { TextField } from "@pureform/solid-web/text-field";
import { TimeInput } from "@pureform/solid-web/time-input";
import { TimePicker } from "@pureform/solid-web/time-picker";
import { createToaster, Toaster } from "@pureform/solid-web/toast";
import type { ToastData } from "@pureform/solid-web/toast";
import { Toolbar } from "@pureform/solid-web/toolbar";
import { Tooltip } from "@pureform/solid-web/tooltip";
import { TouchTarget } from "@pureform/solid-web/touch-target";
import { Tree } from "@pureform/solid-web/tree";
import { Dynamic } from "@solidjs/web";
import type { JSX, ValidComponent } from "@solidjs/web";
import { type Accessor, For, omit, untrack } from "solid-js";

import { registry } from "#registry";

import { customIndication } from "../../harness/indications";
import type {
    ComponentName,
    Scene,
    SceneIndication,
    SceneProps,
} from "../../harness/scene";
import { sceneTheme } from "../../harness/themes";

/** The toaster with the scene's `toasts` in it, each staying until closed. */
function ToastScene(
    props: { readonly toasts?: readonly Partial<ToastData>[] } & Record<
        string,
        unknown
    >,
): JSX.Element {
    const toaster = createToaster();
    for (const toast of untrack(() => props.toasts) ?? []) {
        toaster.create({ duration: Infinity, ...toast });
    }
    return <Toaster toaster={toaster} {...(omit(props, "toasts") as object)} />;
}

/** A tile of the grid list scene: a picture, with a header and a footer when it has them. */
interface GridTile {
    readonly src: string;
    readonly header?: string;
    readonly footer?: string;
    readonly subhead?: string;
}

/** The grid list with the scene's `tiles` in it. */
function GridListScene(
    props: { readonly tiles?: readonly GridTile[] } & Record<string, unknown>,
): JSX.Element {
    return (
        <GridList {...(omit(props, "tiles") as object)}>
            <For each={props.tiles ?? []}>
                {(tile) => (
                    <GridList.Tile>
                        <GridList.Content>
                            <GridList.Media src={tile.src} alt="" />
                            {tile.header ? (
                                <GridList.Header>
                                    <GridList.Headline>
                                        {tile.header}
                                    </GridList.Headline>
                                </GridList.Header>
                            ) : null}
                            {tile.footer ? (
                                <GridList.Footer>
                                    <GridList.Headline>
                                        {tile.footer}
                                    </GridList.Headline>
                                    {tile.subhead ? (
                                        <GridList.Subhead>
                                            {tile.subhead}
                                        </GridList.Subhead>
                                    ) : null}
                                </GridList.Footer>
                            ) : null}
                        </GridList.Content>
                    </GridList.Tile>
                )}
            </For>
        </GridList>
    );
}

/** Every component the suites render, by name. */
export const components: Record<ComponentName, ValidComponent> = {
    Avatar,
    Badge,
    BottomSheet,
    Button,
    ButtonGroup,
    Card,
    Carousel,
    Accordion,
    Tree,
    Checkbox,
    Chip,
    ChipSet,
    SelectionList,
    CircularProgress,
    LoadingIndicator,
    Skeleton,
    Dialog,
    DragHandle,
    Splitter,
    ColorPicker,
    Fab,
    FullscreenDialog,
    GridList: GridListScene,
    FabMenu,
    Icon,
    IconButton,
    LinearProgress,
    List,
    ListItem,
    Media,
    Menu,
    NativeSelect,
    NavigationBar,
    NavigationRail,
    RadioGroup,
    Ripple,
    Popover,
    RichTooltip,
    Scrim,
    FadeThrough,
    AppBar,
    Paginator,
    TimePicker,
    Table,
    TimeInput,
    SearchBar,
    SearchView,
    Select,
    Autocomplete,
    DatePicker,
    DockedDatePicker,
    DateInput,
    Separator,
    SideSheet,
    Slider,
    Snackbar,
    SplitButton,
    Stepper,
    SupportingText,
    Field,
    Label,
    Input,
    Textarea,
    Description,
    ErrorText,
    Switch,
    Tabs,
    TagsInput,
    NumberField,
    CodeField,
    FileUpload,
    CopyButton,
    Rating,
    Text,
    TextArea,
    TextField,
    Toast: ToastScene,
    Toolbar,
    Tooltip,
    TouchTarget,
};

/** The indications a scene names. */
const indications: Record<SceneIndication, Indication> = {
    material: materialIndication(),
    "ink-sparkle": materialIndication({ ripple: "ink-sparkle" }),
    "no-ripple": materialIndication({ ripple: false }),
    none: noIndication,
    custom: customIndication(materialIndication()),
    "no-layer": {
        ...materialIndication(),
        name: "bench:no-layer",
        layer: false,
    },
};

const indicationOf = (name: SceneIndication | undefined) =>
    name === undefined ? {} : { indication: indications[name] };

function MotionParents(props: {
    settings: NonNullable<Scene["motionParents"]>;
    children: JSX.Element;
}): JSX.Element {
    return props.settings.length > 0 ? (
        <PureformProvider motion={props.settings[0]}>
            <MotionParents settings={props.settings.slice(1)}>
                {props.children}
            </MotionParents>
        </PureformProvider>
    ) : (
        props.children
    );
}

export function SceneView(props: {
    scene: Scene;
    props: Accessor<SceneProps>;
}): JSX.Element {
    const view = () => (
        <Dynamic
            component={components[props.scene.component]}
            {...indicationOf(props.scene.indication)}
            {...(props.props() as object)}
        />
    );
    const wrapper = props.scene.wrapper;
    return (
        <MotionParents settings={props.scene.motionParents ?? []}>
            <PureformProvider
                registry={registry}
                indication={
                    props.scene.provider?.indication &&
                    indications[props.scene.provider.indication]
                }
                dir={props.scene.provider?.dir}
                motion={props.scene.provider?.motion}
                theme={sceneTheme(props.scene.provider)}
                hydrate={props.scene.provider?.hydrate}
                overrides={props.scene.provider?.overrides}
                defaults={props.scene.provider?.defaults}
            >
                {wrapper ? (
                    <Dynamic
                        component={components[wrapper.component]}
                        {...indicationOf(wrapper.indication)}
                        {...(wrapper.props as object)}
                    >
                        {view()}
                    </Dynamic>
                ) : (
                    view()
                )}
            </PureformProvider>
        </MotionParents>
    );
}
