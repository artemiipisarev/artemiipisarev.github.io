# Editing your site

## The easy way: the photo builder

Open `https://artemiipisarev.github.io/admin.html`, or click the small **Edit** link at the very bottom of the site (once signed in, an "Edit site" button also floats on the site).
It asks for your password, so only you can use it.

- **Add photos:** click "+ Add photos" on the cover, a row or a collection, or drag photos from your computer onto it.
  They are shrunk automatically (1800 px on the long side). GIFs are kept as they are.
- **Reorder:** drag a photo onto another one, or use the arrows on each photo. You can drag a photo into a different row or collection.
- **Remove:** click the x on a photo. It disappears from the site but stays in the repo.
- **Rows / Collections / Contact:** add, name, reorder and size them.
- **Preview:** opens your real site with your changes before anyone else sees them.
- **Publish changes:** the site updates in about a minute.

### One-time setup

The first time, the page asks you to make a GitHub token (about 2 minutes, steps are on screen) and choose a password.
The token is locked inside `vault.json` with your password. After that you only need the password.
Choose a long password (a few random words). Anyone who guessed it could edit your site.
Forgot it? Use "Forgot password or key expired" on the sign-in page and make a new token.

## The manual way

Everything is described in `content.js` in the main folder of the repo. Photo names are files in this `images` folder.
You can upload photos here with **Add file > Upload files** and then add their names to `content.js`.

## The cover (top of the site)

Cover photos fill the whole screen, cropped to fit, so wide (landscape) photos at least 2000 px across look best.
The name on the cover takes its colour from the photo that is showing.

## Shapes and sizes

The site does not crop your photos. Each is shown in its own shape, so crop them the way you like first.
Keep each photo under about 500 KB. GIFs animate; keep them short and under 2 MB.
