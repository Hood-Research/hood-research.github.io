# Hood Research Institute website

A static site with no build step and nothing to install. Every visual (the black hole, the fractals, the attractors) is drawn live in the browser.

Files (all must sit together in the same folder):
- `index.html`: the homepage
- `about.html`: the Institute page (team and constitution)
- `style.css`: styles
- `fx.js`: effects engine (cursor, preloader, WebGL helper)
- `play/`: the Q.E.D. game (opened by "Play our game")
- `img/homework.png`: the game screenshot in the Play our game section
- `.nojekyll`: tells GitHub Pages to serve the files as they are (it's a hidden file, so you may not see it)

## Put it on GitHub Pages: the easy way, in the browser

1. Open the repository on github.com (for example `hood-research/hood-research.github.io`).
   - No repository yet? Click **New repository**. Name it `<your-username>.github.io` for a site at `https://<your-username>.github.io/`. Any other name gives `https://<your-username>.github.io/<repo-name>/`. Make it **Public**.
2. Click **Add file → Upload files**.
3. Drag in the **files inside** this folder, not the folder itself. `index.html` must end up at the top level of the repository.
   - Replacing an old site? Delete the old `index.html` and other old pages first, or let these files overwrite them.
4. Click **Commit changes**.
5. Go to **Settings → Pages**. Under "Build and deployment" choose **Deploy from a branch**, branch **main**, folder **/ (root)**, then click **Save**.
6. Wait 1–2 minutes and open the address shown at the top of the Pages settings.

## Put it on GitHub Pages: with git

    git clone https://github.com/<owner>/<repo>.git
    cp -R hri-website/. <repo>/
    cd <repo>
    git add -A
    git commit -m "New HRI website"
    git push

Then do step 5 above if Pages isn't switched on yet.

## Preview on your own computer

Opening `index.html` by double-clicking mostly works. A local server is closer to how it looks online:

    cd hri-website
    python3 -m http.server 8000

Then open http://localhost:8000.

## Editing
- Projects, the community list and the join links are plain HTML in `index.html`.
- The team and the constitution are in `about.html`.
- Colours are CSS variables at the top of `style.css` (`--c1`, `--c2`, `--c3`).
- Fonts load from Google Fonts, so the site needs an internet connection to look right.
