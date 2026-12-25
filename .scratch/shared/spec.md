# Spec: the parts all four toolkits share

## Problem Statement

A charity may use one toolkit or several. If each one looks different, names organisations differently or saves its records in its own format, the charity has to learn everything again and copy facts by hand. The people building the toolkits also risk fixing the same fault four times.

## Solution

The four toolkits stay separate products. They share only what a user would notice if it differed: one look, one way to name an organisation or a place, and one file format for confirmed records. Each shared part is small and depends on no toolkit.

## User Stories

1. As someone who uses two toolkits, I want buttons, warnings and headings to look and behave the same, so that I do not have to learn a second product.
2. As someone who uses a toolkit twice a year, I want calm, obvious screens, so that I can pick up where I left off.
3. As a charity worker, I want a bit of warmth in the design, so that the tool does not feel like another compliance form.
4. As someone reading a warning, legal wording or a withheld number, I want it plain and clear, so that decoration never hides its meaning.
5. As someone who cannot tell certain colours apart, I want every status to carry a word or a shape, so that I can read it.
6. As a keyboard or screen reader user, I want the same reliable focus and labels everywhere, so that I can use every toolkit.
7. As someone with low vision, dyslexia or eyes that tire in bright light, I want to choose larger, clearer text or a dark page once and have it stay, so that I can read every toolkit.
8. As a visitor, I want no request sent to another company for fonts or styles, so that nobody learns that I came.
9. As a charity, I want to download my confirmed records in one format, so that another tool can read them.
10. As a charity, I want each record to say where it came from, so that a reader can check it.
11. As a charity that has deleted something, I want later files to say that it no longer holds without repeating the deleted words, so that deleting means deleting.
12. As someone reading an old and a new file, I want to see which record replaces which, so that I do not rely on an outdated one.
13. As a small charity on any common browser, I want the toolkits to work, so that I do not have to install another one.
14. As a developer reusing this code, I want a clear licence for each part, so that I know what I may do.
15. As a charity, I want to open a toolkit from a link, so that I never need a developer.

## Implementation Decisions

- Each toolkit runs, builds and is released by itself. There is no shared application, account or server, and no root install.
- Toolkit 1 is AGPL. The other toolkits and the shared packages are Apache-2.0. Nothing outside Toolkit 1 may import or copy its code.
- The shared style is plain CSS with fonts served from the same site. It follows the Pilos interface: a cool grey page, white cards, near-black text and one ultramarine accent. Livelier touches, such as an illustration and a tint for each toolkit, stay away from warnings, legal wording and withheld numbers.
- Every toolkit offers the same Display menu, with light, dark and an easier-to-read version. The choice stays in the browser. Printed pages and reports do not change with it.
- Colours that carry meaning in a toolkit keep that meaning when the style changes. Each toolkit's builder checks the change before it merges.
- An organisation or place ID always carries its register, such as `GB-CHC-1069833`. A missing value is null, never zero.
- The exchange format is a file that a person downloads. Nothing is sent. It names organisations and roles, never people.
- A `withdrawn` record may have an empty value and empty evidence. It never repeats words that a person has deleted. All toolkits follow this one rule.
- `confirmed` means that a person at the charity checked a record. Exporting again without giving a role does not turn an unchanged confirmed record back into a proposed one.

## Testing Decisions

- Test what a user or a reader of the file can see, not how the code is arranged.
- The highest seam is the built site, driven in a browser. Every toolkit has one such suite, and restyling and browser support are tested there.
- The exchange format is tested against its schema, with a valid example and broken variants. Each toolkit validates its own real export against that schema.
- The style package keeps its token test, which measures contrast.
- Prior art: each toolkit's browser suite already checks accessibility, phone width and that no request leaves the site.

## Out of Scope

- One combined platform, a shared login or a shared database.
- Sending records anywhere. Importing them into another product is that product's work.
- A shared Svelte component library. Shared CSS is enough until the same component has been written several times.

## Further Notes

The toolkits began with the challenges raised at Charity Tools Hack Day #1 on 4 December 2026. No charity has tried any of them yet, so each spec ends with a trial.
