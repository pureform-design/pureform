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
import { Button } from "@pureform/react-web/button";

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

Pass any Solid 2-compatible Phosphor icon component (a one-argument component accepting `{ size?, color?, weight?, mirrored? }`):

```tsx
import {
    type PhosphorComponentProps,
    adaptPhosphor,
} from "@pureform/icons-phosphor/solid";
import { Button } from "@pureform/solid-web/button";

function House(props: PhosphorComponentProps) {
    return (
        <svg
            viewBox="0 0 256 256"
            width={props.size ?? "1em"}
            height={props.size ?? "1em"}
            fill={props.color ?? "currentColor"}
            data-weight={props.weight}
        >
            <path d="M218.83 103.77l-80-75.48a1.14 1.14 0 0 1-.11-.11 16 16 0 0 0-21.53 0l-.11.11-80 75.48A16 16 0 0 0 32 115.55V208a16 16 0 0 0 16 16h160a16 16 0 0 0 16-16v-92.45a16 16 0 0 0-5.17-11.78z" />
        </svg>
    );
}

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
