# Editing your site

## The easy way: the editor page

Open `https://artemiipisarev.github.io/admin.html` (or `artemiipisarev.com/admin.html` once your domain is connected).

- **Add photos:** click "+ Add photos" on the cover, a row or a collection, or drag photos from your computer onto it.
  They are shrunk automatically (1800 px on the long side) so the site stays fast. GIFs are kept as they are.
- **Reorder:** drag a photo onto another one to take its place, or use the arrows that appear on each photo.
  You can also drag a photo into a different row or collection.
- **Remove:** click the x on a photo. It disappears from the site but stays in the repo.
- **Rows:** add, remove and reorder rows, and pick each row's height.
- **Collections:** name them after trips or people. The first photo is the cover.
- **Contact:** set your email and links.
- Click **Publish changes**. The site updates in about a minute.

### One-time setup (so Publish works)

1. Open the editor and follow the steps in the "Connect to GitHub" box (you make a private token on GitHub, about 2 minutes).
2. The token is saved only in your browser. Do not share it.

## The manual way

Everything is described in `content.js` in the main folder of the repo. Photo names are files in this `images` folder.
You can upload photos here with **Add file > Upload files** and then add their names to `content.js`.

## The cover (top of the site)

Cover photos fill the whole screen, cropped to fit, so wide (landscape) photos at least 2000 px across look best.
The name on the cover takes its colour from the photo that is showing.

## Shapes and sizes

The site does not crop your photos. Each is shown in its own shape, so crop them the way you like first.
Keep each photo under about 500 KB. GIFs animate; keep them short and under 2 MB.
