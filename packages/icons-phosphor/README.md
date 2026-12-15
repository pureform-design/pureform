# `@pureform/icons-phosphor`

Phosphor icon integration for Pureform across React, Solid, and React Native.

## Installation

```bash
bun add @pureform/icons-phosphor
```

## Usage

### React (`@phosphor-icons/react`)

```tsx
import { Heart, House } from "@phosphor-icons/react";
import { PhosphorIcon, adaptPhosphor } from "@pureform/icons-phosphor/react";
import { Button } from "@pureform/react/button";

const HouseIcon = adaptPhosphor(House);

export function Example() {
    return (
        <>
            <Button icon={<PhosphorIcon icon={Heart} />}>Favorite</Button>
            <Button icon={<HouseIcon />}>Home</Button>
        </>
    );
}
```

### Solid

```tsx
import { House } from "phosphor-solid"; // or any Solid Phosphor component
import { adaptPhosphor } from "@pureform/icons-phosphor/solid";
import { Button } from "@pureform/solid/button";

const HouseIcon = adaptPhosphor(House);

export function Example() {
    return <Button icon={<HouseIcon />}>Home</Button>;
}
```

### React Native (`phosphor-react-native`)

```tsx
import {
    PhosphorIcon,
    adaptPhosphor,
} from "@pureform/icons-phosphor/react-native";
import { House } from "phosphor-react-native";

const HouseIcon = adaptPhosphor(House);

export function Example() {
    return <HouseIcon />;
}
```
