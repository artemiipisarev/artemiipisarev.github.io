# Editing your site

## The easy way: the photo builder

Open `https://artemiipisarev.github.io/admin.html`, or click the small **Edit** link at the very bottom of the site (once signed in, an "Edit site" button also floats on the site).
It asks for your password, so only you can use it.

- **Add photos:** click "+ Add photos" on the cover, a row or a collection, or drag photos from your computer onto it.
  New photos are added at the front of the cover or row (the one you add first ends up furthest along). They are shrunk automatically (1800 px on the long side). GIFs and MP4 videos are kept as they are.
- **Reorder:** drag a photo onto another one, or use the arrows on each photo. You can drag a photo into a different row or collection.
- **Remove:** click the x on a photo. It disappears from the site but stays in the repo.
- **Credits:** add role, name and an optional link; they appear on their own page (a Credits link in the menu). No credits = no link.
- **Create collection:** on the cover or any row, "Create collection from these photos" moves them into a new named collection and leaves the cover or row empty for different photos.
- **Rows:** rows loop sideways and never crop photos. Height "Auto" gives every photo in the row the same height (smaller photos are scaled up to match). Or choose Small to Full screen, or Custom with a slider (20-100% of the screen height).
- **Collections / Contact:** add, name and reorder them. Collection covers are all the same size.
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

In the photo builder's Cover section you choose:
- **Shape:** "Fill the height, keep each photo's own width" (default; portrait photos stay portrait and sit side by side) or "Fill the whole screen" (crops to fill, best for wide photos).
- **Size:** full screen height, or 90 / 80 / 70 / 60% of it.

The name on the cover takes its colour from the photo that is showing.

## Shapes and sizes

The site does not crop your photos. Each is shown in its own shape, so crop them the way you like first.
Keep each photo under about 500 KB. GIFs animate; keep them short and under 2 MB.

## Videos

Upload MP4 files (H.264) like photos, in the builder or in this folder. They play silently on a loop, only while on screen, and sit in carousels exactly like photos.
Keep them short and under 20 MB (the builder accepts up to 50 MB). iPhone .mov files: export as MP4 first.
