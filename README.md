# Surya's portfolio

A plain HTML, CSS and JavaScript site. No build step and nothing to install.

## Run it

```bash
python3 -m http.server 4173
```

Then open http://localhost:4173.

## Where things are

- `index.html` has all the words, links, projects, skills and experience.
- `style.css` has the colours, type and layout. The colours are at the top, with the night versions right below.
- `main.js` has the sun, the instruments, the project pictures, the sticker pile and the month squares.

## Common edits

- **Add a skill:** add an `<li>` to the list with `id="pile"`. It becomes a sticker by itself.
- **Add a project:** copy an `<article class="ticket ...">` into either column. `--c` is its colour, `--n` is its order on phones, and the ticket shapes are `t-notch`, `t-stamp`, `t-corner`, `t-bite`, `t-zig` and `t-tag`.
- **Add a job:** copy an `<li>` in the experience list. `data-from` and `data-to` count months from January 2022, which is 0. The row holds 42 months, so raise the `42` in `main.js` for anything after June 2025.

## Before this goes live

The six project pictures and the CV still load from https://surya-sharma.vercel.app. Copy them from the `public` folder of the current portfolio repo into this one and update the links in `index.html`, or they will break when the old site is replaced.
