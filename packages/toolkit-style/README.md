# toolkit-style

The shared look of the four charity toolkits: colours, type, spacing and a few common components. It is plain CSS, with no build step and no framework. Open [`example.html`](example.html) in a browser to see every component.

The look follows the Pilos product interface: a cool grey page, white cards, near-black text and one ultramarine accent. The toolkits are a little livelier than Pilos: each has its own tint and drawing. Only style values are shared. This package holds no Pilos code, content or logo, and a toolkit must not use the Pilos logo.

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

A very long word, such as a web address, breaks rather than widening the page. Table cells keep their words whole on wide screens, and break only on a phone. A table that scrolls in its own box can set `overflow-wrap: break-word` on its cells to keep them whole there too.

## Rules

1. **Use the variables in [`tokens.css`](tokens.css).** Do not write a new colour in a component. Map and chart scales are the exception: they belong to the toolkit.
2. **One accent.** `--accent` is for links, the current page, focus and the one main button on a screen. It is not decoration.
3. **Status needs a word.** `--good`, `--warn` and `--bad` only support the word. Do not turn a mild result green if it could reassure someone wrongly.
4. **Yellow means source.** `--source` marks the sentence or cell that a value came from, and nothing else.
5. **Page titles use Libre Baskerville Bold.** Everything else is Outfit. An `h1` gets this by itself. Always use `--font` and `--font-title`, because the easier-to-read version changes both.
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
| `.hero`, `.hero-art`, `.site-mark`, `.icon-tile` | The livelier parts, below |
| `.table-scroll` | Wide tables |
| `<toolkit-display>` | The Display menu, below |
| `.no-print`, `.print-only` | Things to leave out when printing, or to show only then |

## The Display menu: dark, and easier to read

[`display.js`](display.js) adds a menu in which a reader chooses light, dark or the same as their device, and can switch on an easier-to-read version: larger text in Atkinson Hyperlegible, a typeface made for people with low vision, more space between lines, and text at 7:1 contrast. [`looks.css`](looks.css) holds the colours. Nothing is stored until somebody chooses. The choice then stays in the browser under `toolkit-display`, so toolkits on the same site share it.

1. Put the text of `display.js` in a `<script>` in the page's `<head>`. Do not load it as a file: a slow request would hold the whole page back, or let it flash in the wrong colours. If the page has a content security policy, allow the script by its hash. Toolkits 2, 3 and 4 each show how, in `vite.config.ts`.
2. Put `<toolkit-display></toolkit-display>` last in `.site-header`. In another header, give the box around it `position: relative`.
3. List the font in the toolkit's notices.

What a toolkit must keep to, so that all four looks work:

- Text on an accent fill is `--accent-ink`, not white. Text on an `--ink` fill is `--surface`.
- `--line` is for lines, never a background. In the easier-to-read version it is much stronger.
- `--tint` stays pale in every look and only goes behind a drawing or an icon. Text goes on `--hero`.
- The looks apply on screen only, so nothing changes on paper.
- A script that draws its own colours reads `data-theme` (`light` or `dark`) and `data-read` (`standard` or `easy`) on `<html>`, and listens for `toolkit-display-change` on `document`.

## The livelier parts

Each toolkit has one tint and one drawing that shows what it does. The drawing is the one bold thing on the first screen, so keep everything around it plain.

| Toolkit | `--tint` | Drawing in `art/` | Mark in `icons/` |
|---|---|---|---|
| 1, place and funding | `--tint-peach` | `place.svg`: map layers with linked places | `map-pin.svg` |
| 2, evidence and impact | `--tint-aqua` | `evidence.svg`: a table cell tied to the sentence that uses it | `highlight.svg` |
| 3, board and trustees | `--tint-lilac` | `board.svg`: law, good practice and the board's own rules | `scale.svg` |
| 4, IT and cyber | `--tint-sky` | `it.svg`: a checklist with one question still open | `device-laptop.svg` |

```svelte
<script>
	import art from 'toolkit-style/art/it.svg';
</script>

<div class="hero">
	<div>
		<h1>…</h1>
		<p class="lead">…</p>
		<a class="button primary" href="…">…</a>
	</div>
	<img class="hero-art" src={art} alt="" width="360" height="260" />
</div>
```

- Set `--tint` once, in the toolkit's `app.css`. Use `.site-mark` for the icon beside the toolkit's name, and `.icon-tile` for an icon beside a choice.
- Use `.hero` once, on the first screen. Put the page title and the first action in it.
- A tint means nothing, so never use one for a status. The tests keep every tint away from the accent, the source yellow and the status colours.
- Keep warnings, legal wording and withheld numbers off the tints, with no drawing or icon that softens them.
- A drawing settles into place once, in under a second. With reduced motion it is still. Nothing else moves unless someone presses it.
- When printed, the hero loses its tint, drawing and icons.

## Where it differs from Pilos

Pilos is a dense desktop tool. The toolkits are used on phones, often by people who are new to the subject, so they have larger text (17px, not 14px), larger buttons (44px, not 32px), a darker edge on inputs, and darker muted text that passes contrast on grey. Pilos has no dark theme and no easier-to-read version. The toolkits have both.

## Tests

`npm test` checks the contrast of every allowed pair in all four looks, against WCAG 2.2 AA, and against 7:1 in the easier-to-read version. It also checks that a colour that means something keeps its hue in the dark, that no tint shares that hue, and that every variable and font file exists.

## Licences

The CSS is Apache-2.0. The fonts are not: Outfit, Libre Baskerville and Atkinson Hyperlegible Next are under the SIL Open Font License 1.1 ([Outfit](fonts/Outfit-OFL.txt), [Libre Baskerville](fonts/LibreBaskerville-OFL.txt), [Atkinson Hyperlegible Next](fonts/AtkinsonHyperlegibleNext-OFL.txt)). The files are the Latin and extended Latin subsets from Fontsource, 5.3.1 for the first two and 6.0.0 for the third. A toolkit that ships them should list them in its notices.

The icons are from [Tabler Icons](https://tabler.io/icons) 3.62.0, under the [MIT licence](icons/LICENSE), with the ink colour and a 1.75 stroke set. The drawings in `art/` were made for these toolkits and are Apache-2.0.
