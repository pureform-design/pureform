# `@pureform/icons-iconify`

Iconify icon integration for Pureform across React, Solid, and React Native.

## Installation

```bash
bun add @pureform/icons-iconify
```

For inline rendering with zero runtime dependencies, install icon data from `@iconify-json/*` (or `@iconify-icons/*`). On React Native, install `react-native-svg` for `IconifyIconData` rendering.

## Usage

### React

```tsx
import {
    IconifyIcon,
    IconifyProvider,
    adaptIconify,
} from "@pureform/icons-iconify/react";
import { Button } from "@pureform/react/button";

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
import { IconifyIcon, adaptIconify } from "@pureform/icons-iconify/solid";
import { Button } from "@pureform/solid/button";

const HomeIcon = adaptIconify(homeOutlineData, { filledIcon: homeFilledData });

export function Example() {
    return <Button icon={<HomeIcon />}>Home</Button>;
}
```

### React Native

```tsx
import {
    IconifyIcon,
    adaptIconify,
} from "@pureform/icons-iconify/react-native";

const HomeIcon = adaptIconify(homeOutlineData, { filledIcon: homeFilledData });

export function Example() {
    return <HomeIcon />;
}
```
