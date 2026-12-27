# AGENTS.md

## Coding style

If Prettier output conflicts with either rule above, let the user know and follow the Prettier formatting.

### Control-flow statements

Always wrap `if`, `else`, `for`, `for...in`, `for...of`, `while`, and `do...while` bodies in braces, even when the body
contains a single statement. Keep each braced body on multiple lines instead of putting the whole statement on one line.

```ts
if (x) {
  y();
} else {
  z();
}
```

### Arrow functions

Named arrow functions must use a braced block body and span multiple lines. This includes arrow functions assigned to
variables, object properties, class fields, or object members. Put the opening brace on the line containing `=>`, indent
the body, and place the closing brace on its own line.

```ts
const normalize = (value: string): string => {
  return value.trim();
};
```

Anonymous arrow functions passed inline as callbacks may keep a single-line expression body:

```ts
const normalized = values.map((value) => value.trim());
```

### Ternary operators

Do not chain ternary operators. Use `if`/`else` statements when selecting between more than two values.

```ts
let value: string;
if (firstCondition) {
  value = 'first';
} else if (secondCondition) {
  value = 'second';
} else {
  value = 'third';
}
```
