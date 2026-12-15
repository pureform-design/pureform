// The demo's icons: Material Symbols rendered through `@pureform/icons-material-symbols/solid`
// (font bundled via `material-symbols/outlined.css`). Each glyph is `1em` in `currentColor` and
// inherits the slot's `"FILL"` variation axis automatically (e.g. active navigation destinations).

import { MaterialSymbol } from "@pureform/icons-material-symbols/solid";
import type { JSX } from "@solidjs/web";

const SYMBOLS = {
    add: "add",
    apps: "apps",
    arrowBack: "arrow_back",
    bolt: "bolt",
    calendar: "calendar_today",
    car: "directions_car",
    cart: "shopping_cart",
    category: "category",
    check: "check",
    chevronEnd: "chevron_right",
    close: "close",
    dashboard: "dashboard",
    delete: "delete",
    edit: "edit",
    heart: "favorite",
    home: "home",
    list: "list",
    money: "attach_money",
    moreVert: "more_vert",
    movie: "movie",
    palette: "palette",
    pieChart: "pie_chart",
    remove: "remove",
    restart: "refresh",
    restaurant: "restaurant",
    search: "search",
    trendingDown: "trending_down",
    trendingUp: "trending_up",
    tune: "tune",
    wallet: "account_balance_wallet",
} as const;

export type IconName = keyof typeof SYMBOLS;

/** An icon by name, for any pureform icon part or prop: `<Glyph name="add" />`. Hidden from
 *  assistive technology; the component it's in names it. The element is made when it's inserted,
 *  not when the component runs: ready-made components read an icon prop once to see whether it's
 *  there, and an element made then, during hydration, has no server-rendered match. */
export function Glyph(props: { name: IconName }): JSX.Element {
    return (() => (
        <MaterialSymbol name={SYMBOLS[props.name]} aria-hidden="true" />
    )) as unknown as JSX.Element;
}
