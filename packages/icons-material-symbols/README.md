# `@pureform/icons-material-symbols`

Material Symbols integration for Pureform across React, Solid, and React Native.

## Installation

```bash
bun add @pureform/icons-material-symbols
```

Load the Material Symbols variable font in your web app (or bundle the `.ttf`/`.otf` font files in React Native).

## Usage

### React

```tsx
import {
    MaterialSymbol,
    adaptMaterialSymbol,
} from "@pureform/icons-material-symbols/react";
import { Button } from "@pureform/react-web/button";

const HomeIcon = adaptMaterialSymbol("home");

export function Example() {
    return (
        <>
            <Button icon={<MaterialSymbol name="search" />}>Search</Button>
            <Button icon={<HomeIcon variant="rounded" />}>Home</Button>
        </>
    );
}
```

### Solid

```tsx
import {
    MaterialSymbol,
    adaptMaterialSymbol,
} from "@pureform/icons-material-symbols/solid";
import { Button } from "@pureform/solid-web/button";

const HomeIcon = adaptMaterialSymbol("home");

export function Example() {
    return <Button icon={<HomeIcon variant="rounded" />}>Home</Button>;
}
```

### React Native

```tsx
import {
    MaterialSymbol,
    MaterialSymbolProvider,
    adaptMaterialSymbol,
} from "@pureform/icons-material-symbols/react-native";

const HomeIcon = adaptMaterialSymbol("home");

export function App() {
    return (
        <MaterialSymbolProvider
            value={{
                fontFamilies: { outlined: "MaterialSymbolsOutlined" },
                filledFontFamilies: {
                    outlined: "MaterialSymbolsOutlined-Fill",
                },
            }}
        >
            <HomeIcon />
        </MaterialSymbolProvider>
    );
}
```
