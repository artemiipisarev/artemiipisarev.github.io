# Photos

Drop your photos in this folder and they replace the colored placeholders automatically.
No code changes needed. Use these exact names (.jpg, .png or .webp):

| Row | Files |
|---|---|
| Cover | h1 to h6 |
| 1 | a1 to a6 |
| 2 | b1 to b4 |
| 3 | c1 to c8 |
| 4 | d1 to d5 |

Example: `a1.jpg`, `b3.webp`, `c8.png`, `h2.gif`

GIFs work too (they animate on the site). Keep them short and small, ideally 540 x 675 px (4:5) and under 2 MB,
because large GIFs make the page slow. Use only one file per slot, e.g. `a1.jpg` or `a1.gif`, not both.

## Albums

Album names live in `albums.js` (in the main folder of the repo), not here.
Put each album's pictures in its own folder inside `images/albums/`, named `1.jpg`, `2.jpg`, `3.jpg` and so on.
Picture 1 is the album cover. See the comments at the top of `albums.js` for how to add, rename or remove an album.

## Size: Instagram portrait (4:5)

Every picture on the site is shown as Instagram portrait, 4:5.
Export each photo at **1080 x 1350 px** (or any 4:5 size) and keep it under 500 KB.
Photos with a different shape are cropped to fill the frame, and shown whole when opened full-screen.
