# toolkit-style

The shared look of the four charity toolkits: colours, type, spacing and a few common components. It is plain CSS, with no build step and no framework. Open [`example.html`](example.html) in a browser to see every component.

The look follows the Pilos product interface: a cool grey page, white cards, near-black text and one ultramarine accent. Only style values are shared. This package holds no Pilos code, content or logo, and a toolkit must not use the Pilos logo.

## Use it

```json
"toolkit-style": "link:../../packages/toolkit-style"
```

```css
/* the first line of app.css */
@import 'toolkit-style';
```

`toolkit-style/tokens.css` and `toolkit-style/fonts.css` can be imported by themselves. In SvelteKit or Vite, the development server must be allowed to read the package, or it refuses the fonts:

```ts
server: { fs: { allow: ['../../packages/toolkit-style'] } }
```

All rules sit in the cascade layer `toolkit-style`. Any rule in the toolkit's own CSS therefore wins, whatever its selector. Delete the old rule when you want the shared one.

## Rules

1. **Use the variables in [`tokens.css`](tokens.css).** Do not write a new colour in a component. Map and chart scales are the exception: they belong to the toolkit.
2. **One accent.** `--accent` is for links, the current page, focus and the one main button on a screen. It is not decoration.
3. **Status needs a word.** `--good`, `--warn` and `--bad` only support the word. Do not turn a mild result green if it could reassure someone wrongly.
4. **Yellow means source.** `--source` marks the sentence or cell that a value came from, and nothing else.
5. **Page titles use Libre Baskerville Bold.** Everything else is Outfit. An `h1` gets this by itself.
6. **`--muted` is the lightest text.** `--line` is for dividers. Anything a person can type in or press has a `--line-strong` edge or a solid fill.
7. **Nothing smaller than `--text-sm`,** and no button or input shorter than `--target` (44px). `.button.small` is 36px, for use inside table rows.
8. **Wide tables scroll inside `.table-scroll`,** never the whole page. Check each screen at 375px.

| Class | Use |
|---|---|
| `.site-header`, `.site-name`, `.site-nav`, `.site-footer`, `.skip-link` | Page frame. Mark the current page with `aria-current` |
| `.button`, with `.primary`, `.danger` or `.small`; `.link-button` | Actions |
| `.card` | A white panel on the grey page |
| `.notice`, with `.warn` or `.bad` | A message. Start it with a word such as "Check:" or "Stop:" |
| `.tag`, with `.accent`, `.good`, `.warn` or `.bad` | A status word |
| `.field`, `.hint`, `.error` | Forms. Use `aria-invalid` and `aria-describedby` |
| `.lead`, `.muted`, `.num`, `mark`, `.visually-hidden` | Text |
| `.table-scroll`, `.no-print` | Wide tables; things to leave out when printing |

## Where it differs from Pilos

Pilos is a dense desktop tool. The toolkits are used on phones, often by people who are new to the subject, so they have larger text (17px, not 14px), larger buttons (44px, not 32px), a darker edge on inputs, and darker muted text that passes contrast on grey. There is no dark theme, because Pilos has none.

## Tests

`npm test` checks the contrast of every allowed pair against WCAG 2.2 AA, and that every variable and font file exists.

## Licences

The CSS is Apache-2.0. The fonts are not: Outfit and Libre Baskerville are under the SIL Open Font License 1.1 ([Outfit](fonts/Outfit-OFL.txt), [Libre Baskerville](fonts/LibreBaskerville-OFL.txt)). The files are the Latin and extended Latin subsets from Fontsource 5.3.1. A toolkit that ships them should list them in its notices.
