## Development

### 1. Install dependencies

Install the project's npm dependencies (Tailwind CSS, the Typography plugin, `jsdom` and `lucide-static` for icons).

```bash
npm install
```

### 2. Start Tailwind CSS in watch mode

Rebuild the CSS whenever you modify the source stylesheet or the classes used in `index.html` and `js/`:

```bash
npm run watch:css
```

Keep this terminal running during development.

### 3. Build and preview the site

Open a second terminal in the project root and run:

```bash
npm run preview
```

This builds the site into `dist/` and serves it at <http://localhost:8000>:

| URL                         | Page         |
| --------------------------- | ------------ |
| <http://localhost:8000/>    | Persian (FA) |
| <http://localhost:8000/en/> | English (EN) |

The preview does not watch for changes. After editing `index.html`, `js/app.js` or `data/resume.json`, stop the server, run `npm run preview` again and hard-refresh the browser (Ctrl+Shift+R).

> Do not open `index.html` directly with a `file://` URL, and do not serve the project root. The source `index.html` is only a template: the icons are placeholders, and the language pages are generated into `dist/`.

## Build

Generate the minified CSS and both language pages:

```bash
npm run build
```

This runs two steps, which you can also run on their own:

```bash
npm run build:css                    # css/tailwind.generated.css (minified)
node scripts/build-pages.mjs         # dist/
```

The output in `dist/`:

```
dist/
├── index.html        # Persian page  (/)
├── en/index.html     # English page  (/en/)
├── css/ js/ data/ media/
├── CNAME
├── sitemap.xml       # only when SITE_URL is set
└── .nojekyll
```

To include the canonical and `hreflang` tags and the sitemap, set `SITE_URL` (with a trailing `/`) when building:

```bash
SITE_URL=https://yourdomain.com/ node scripts/build-pages.mjs
```

## Test

Run the automated tests:

```bash
npm test
```

The tests use Node's built-in test runner. They run the real build and check that:

- both pages have the correct `lang`, `dir` and title
- the content is pre-rendered in the HTML
- asset paths work from `/` and from `/en/`
- the canonical and `hreflang` tags are correct
- the language toggle points to the other page
- the icons are inlined as SVG
- `sitemap.xml`, `.nojekyll` and `CNAME` are in `dist/`

`npm test` overwrites `dist/` with a test build, so run `npm run build` again before deploying by hand.

## Deployment

Pushing to `main` starts the GitHub Actions workflow (`.github/workflows/deploy.yml`), which runs:

1. `npm ci`
2. `npm run build:css`
3. `npm test`
4. `node scripts/build-pages.mjs`
5. Deploy `dist/` to GitHub Pages

If a test fails, nothing is deployed.

Requirements:

- **Settings → Pages → Source** must be set to **GitHub Actions**.
- `SITE_URL` in the workflow must match the domain in `CNAME`.
- Commit `package.json` and `package-lock.json`, because the workflow uses `npm ci`.

The workflow compiles the CSS itself, so `css/tailwind.generated.css` and `dist/` do not need to be committed. Add them to `.gitignore`.
