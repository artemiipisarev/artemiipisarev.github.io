# Photos

Drop your photos in this folder and they replace the colored placeholders automatically.
No code changes needed. Use these exact names (.jpg, .png, .webp or .gif):

| Row | Files |
|---|---|
| Cover | h1 to h6 |
| 1 | a1 to a6 |
| 2 | b1 to b4 |
| 3 | c1 to c8 |
| 4 | d1 to d5 |

Example: `a1.jpg`, `b3.webp`, `c8.png`, `h2.gif`
Use only one file per slot, e.g. `a1.jpg` or `a1.gif`, not both.

## Shape and size

The site does not crop or resize your photos. Each one is shown in its own shape (portrait, square or landscape),
so crop them the way you want before uploading. Every row has a fixed height and the photos sit side by side in it.
Empty slots show a 4:5 placeholder until a photo is added.

Keep each photo under about 500 KB (around 1600 px on the long side) so the page loads fast.
GIFs animate on the site. Keep them short and small, under 2 MB.

## Collections

Collection names live in `albums.js` (in the main folder of the repo), not here.
Put each collection's pictures in its own folder inside `images/albums/`, named `1.jpg`, `2.jpg`, `3.jpg` and so on.
Picture 1 is the cover. See the comments at the top of `albums.js` for how to add, rename or remove one.

## Contact

Your email and links live in `contact.js` (in the main folder of the repo).
