# `@pureform/icons-lucide`

Lucide icon integration for Pureform across React, Solid, and React Native.

## Installation

```bash
bun add @pureform/icons-lucide
```

## Usage

### React (`lucide-react` or `lucide` `IconNode`)

```tsx
import { LucideIcon, adaptLucide } from "@pureform/icons-lucide/react";
import { Button } from "@pureform/react-web/button";
import { Heart, Search } from "lucide-react";

const HeartIcon = adaptLucide(Heart, { filledBehavior: "fill" });

export function Example() {
    return (
        <>
            <Button icon={<LucideIcon icon={Search} />}>Search</Button>
            <Button icon={<HeartIcon />}>Favorite</Button>
        </>
    );
}
```

### Solid (`lucide` `IconNode` or Solid components)

```tsx
import { LucideIcon, adaptLucide } from "@pureform/icons-lucide/solid";
import { Button } from "@pureform/solid-web/button";
import { Heart } from "lucide";

const HeartIcon = adaptLucide(Heart, { filledBehavior: "fill" });

export function Example() {
    return <Button icon={<HeartIcon />}>Favorite</Button>;
}
```

### React Native (`lucide-react-native`)

```tsx
import { LucideIcon, adaptLucide } from "@pureform/icons-lucide/react-native";
import { Search } from "lucide-react-native";

const SearchIcon = adaptLucide(Search);

export function Example() {
    return <SearchIcon />;
}
```
