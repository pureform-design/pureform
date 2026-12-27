// oxlint-disable-next-line jsdoc/check-tag-names -- `@jsxImportSource` is the JSX runtime pragma, not a JSDoc tag
/** @jsxImportSource react */
// A scene in React: the ready-made component inside `PureformProvider` with the target's registry.
// The browser (`harness.tsx`) and the server (`server.tsx`) render the same view.

import {
    materialIndication,
    noIndication,
    PureformProvider,
} from "@pureform/react-web";
import type { Indication } from "@pureform/react-web";
import { Accordion } from "@pureform/react-web/accordion";
import { AppBar } from "@pureform/react-web/app-bar";
import { Autocomplete } from "@pureform/react-web/autocomplete";
import { Avatar } from "@pureform/react-web/avatar";
import { Badge } from "@pureform/react-web/badge";
import { BottomSheet } from "@pureform/react-web/bottom-sheet";
import { Button } from "@pureform/react-web/button";
import { ButtonGroup } from "@pureform/react-web/button-group";
import { Card } from "@pureform/react-web/card";
import { Carousel } from "@pureform/react-web/carousel";
import { Checkbox } from "@pureform/react-web/checkbox";
import { Chip } from "@pureform/react-web/chip";
import { ChipSet } from "@pureform/react-web/chip-set";
import { CircularProgress } from "@pureform/react-web/circular-progress";
import { CodeField } from "@pureform/react-web/code-field";
import { ColorPicker } from "@pureform/react-web/color-picker";
import { CopyButton } from "@pureform/react-web/copy-button";
import { DateInput } from "@pureform/react-web/date-input";
import { DatePicker } from "@pureform/react-web/date-picker";
import { Dialog } from "@pureform/react-web/dialog";
import { DockedDatePicker } from "@pureform/react-web/docked-date-picker";
import { DragHandle } from "@pureform/react-web/drag-handle";
import { Fab } from "@pureform/react-web/fab";
import { FabMenu } from "@pureform/react-web/fab-menu";
import { FadeThrough } from "@pureform/react-web/fade-through";
import {
    Description,
    ErrorText,
    Field,
    Input,
    Label,
    Textarea,
} from "@pureform/react-web/field";
import { FileUpload } from "@pureform/react-web/file-upload";
import { FullscreenDialog } from "@pureform/react-web/fullscreen-dialog";
import { GridList } from "@pureform/react-web/grid-list";
import { Icon } from "@pureform/react-web/icon";
import { IconButton } from "@pureform/react-web/icon-button";
import { LinearProgress } from "@pureform/react-web/linear-progress";
import { List } from "@pureform/react-web/list";
import { ListItem } from "@pureform/react-web/list-item";
import { LoadingIndicator } from "@pureform/react-web/loading-indicator";
import { Media } from "@pureform/react-web/media";
import { Menu } from "@pureform/react-web/menu";
import { NativeSelect } from "@pureform/react-web/native-select";
import { NavigationBar } from "@pureform/react-web/navigation-bar";
import { NavigationRail } from "@pureform/react-web/navigation-rail";
import { NumberField } from "@pureform/react-web/number-field";
import { Paginator } from "@pureform/react-web/paginator";
import { Popover } from "@pureform/react-web/popover";
import { RadioGroup } from "@pureform/react-web/radio-group";
import { Rating } from "@pureform/react-web/rating";
import { RichTooltip } from "@pureform/react-web/rich-tooltip";
import { Ripple } from "@pureform/react-web/ripple";
import { Scrim } from "@pureform/react-web/scrim";
import { SearchBar } from "@pureform/react-web/search-bar";
import { SearchView } from "@pureform/react-web/search-view";
import { Select } from "@pureform/react-web/select";
import { SelectionList } from "@pureform/react-web/selection-list";
import { Separator } from "@pureform/react-web/separator";
import { SideSheet } from "@pureform/react-web/side-sheet";
import { Skeleton } from "@pureform/react-web/skeleton";
import { Slider } from "@pureform/react-web/slider";
import { Snackbar } from "@pureform/react-web/snackbar";
import { SplitButton } from "@pureform/react-web/split-button";
import { Splitter } from "@pureform/react-web/splitter";
import { Stepper } from "@pureform/react-web/stepper";
import { SupportingText } from "@pureform/react-web/supporting-text";
import { Switch } from "@pureform/react-web/switch";
import { Table } from "@pureform/react-web/table";
import { Tabs } from "@pureform/react-web/tabs";
import { TagsInput } from "@pureform/react-web/tags-input";
import { Text } from "@pureform/react-web/text";
import { TextArea } from "@pureform/react-web/text-area";
import { TextField } from "@pureform/react-web/text-field";
import { TimeInput } from "@pureform/react-web/time-input";
import { TimePicker } from "@pureform/react-web/time-picker";
import { createToaster, Toaster } from "@pureform/react-web/toast";
import type { ToastData } from "@pureform/react-web/toast";
import { Toolbar } from "@pureform/react-web/toolbar";
import { Tooltip } from "@pureform/react-web/tooltip";
import { TouchTarget } from "@pureform/react-web/touch-target";
import { Tree } from "@pureform/react-web/tree";
import {
    createElement,
    type ComponentType,
    type ReactNode,
    useState,
} from "react";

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
function ToastScene({
    toasts,
    ...props
}: { readonly toasts?: readonly Partial<ToastData>[] } & Record<
    string,
    unknown
>): ReactNode {
    const [toaster] = useState(() => {
        const store = createToaster();
        for (const toast of toasts ?? []) {
            store.create({ duration: Infinity, ...toast });
        }
        return store;
    });
    return <Toaster toaster={toaster} {...props} />;
}

/** A tile of the grid list scene: a picture, with a header and a footer when it has them. */
interface GridTile {
    readonly src: string;
    readonly header?: string;
    readonly footer?: string;
    readonly subhead?: string;
}

/** The grid list with the scene's `tiles` in it. */
function GridListScene({
    tiles,
    ...props
}: { readonly tiles?: readonly GridTile[] } & Record<
    string,
    unknown
>): ReactNode {
    return (
        <GridList {...props}>
            {(tiles ?? []).map((tile, index) => (
                <GridList.Tile key={index}>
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
            ))}
        </GridList>
    );
}

/** Every component the suites render, by name. */
export const components: Record<ComponentName, ComponentType<never>> = {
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

export function SceneView(props: {
    scene: Scene;
    props: SceneProps;
}): ReactNode {
    const { scene } = props;
    const view = createElement(
        components[scene.component] as ComponentType<object>,
        { ...indicationOf(scene.indication), ...props.props },
    );
    const content = (
        <PureformProvider
            registry={registry}
            indication={
                scene.provider?.indication &&
                indications[scene.provider.indication]
            }
            dir={props.scene.provider?.dir}
            motion={props.scene.provider?.motion}
            theme={sceneTheme(props.scene.provider)}
            hydrate={props.scene.provider?.hydrate}
            overrides={props.scene.provider?.overrides}
            defaults={props.scene.provider?.defaults}
        >
            {scene.wrapper
                ? createElement(
                      components[
                          scene.wrapper.component
                      ] as ComponentType<object>,
                      {
                          ...indicationOf(scene.wrapper.indication),
                          ...scene.wrapper.props,
                      },
                      view,
                  )
                : view}
        </PureformProvider>
    );
    return (scene.motionParents ?? []).reduceRight<ReactNode>(
        (children, motion) => (
            <PureformProvider motion={motion}>{children}</PureformProvider>
        ),
        content,
    );
}
