# `@pureform/icons-iconify`

Iconify icon integration for Pureform across React, Solid, and React Native.

## Installation

```bash
bun add @pureform/icons-iconify
```

For inline rendering with zero runtime dependencies, install icon data from `@iconify-json/*` (or `@iconify-icons/*`). On React Native, install `react-native-svg` for `IconifyIconData` rendering.

## Loading icon data

Each example below uses `IconifyIconData` objects (for example, loaded from `@iconify-json/mdi` or defined inline):

```ts
import type { IconifyIconData } from "@pureform/icons-iconify/react";

export const homeOutlineData: IconifyIconData = {
    body: '<path fill="currentColor" d="m12 5.69l5 4.5V18h-2v-6H9v6H7v-7.81zM12 3L2 12h3v8h6v-6h2v6h6v-8h3"/>',
    width: 24,
    height: 24,
};

export const homeFilledData: IconifyIconData = {
    body: '<path fill="currentColor" d="M10 20v-6h4v6h5v-8h3L12 3L2 12h3v8z"/>',
    width: 24,
    height: 24,
};
```

> **Note:** `IconifyIconData.body` is inserted as SVG markup and must be trusted (such as pre-authored `@iconify-json/*` data).

## Usage

### React

```tsx
import { adaptIconify } from "@pureform/icons-iconify/react";
import { Button } from "@pureform/react-web/button";

import { homeFilledData, homeOutlineData } from "./icons";

const HomeIcon = adaptIconify(homeOutlineData, { filledIcon: homeFilledData });

export function Example() {
    return <Button icon={<HomeIcon />}>Home</Button>;
}
```

For string icon names, wrap your app in `IconifyProvider` with `@iconify/react`'s `Icon`:

```tsx
import { Icon } from "@iconify/react";
import { IconifyIcon, IconifyProvider } from "@pureform/icons-iconify/react";

export function App() {
    return (
        <IconifyProvider renderer={Icon}>
            <IconifyIcon icon="mdi:home-outline" filledIcon="mdi:home" />
        </IconifyProvider>
    );
}
```

### Solid

```tsx
import { adaptIconify } from "@pureform/icons-iconify/solid";
import { Button } from "@pureform/solid-web/button";

import { homeFilledData, homeOutlineData } from "./icons";

const HomeIcon = adaptIconify(homeOutlineData, { filledIcon: homeFilledData });

export function Example() {
    return <Button icon={<HomeIcon />}>Home</Button>;
}
```

### React Native

```tsx
import { adaptIconify } from "@pureform/icons-iconify/react-native";

import { homeFilledData, homeOutlineData } from "./icons";

const HomeIcon = adaptIconify(homeOutlineData, { filledIcon: homeFilledData });

export function Example() {
    return <HomeIcon />;
}
```
