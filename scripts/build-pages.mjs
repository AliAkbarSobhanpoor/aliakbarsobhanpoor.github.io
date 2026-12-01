import { JSDOM } from "jsdom";
import fs from "node:fs/promises";
import path from "node:path";

const ROOT = process.cwd();
const OUT = path.join(ROOT, "dist");
const ICON_DIR = path.join(ROOT, "node_modules", "lucide-static", "icons");
const SITE = process.env.SITE_URL
  ? process.env.SITE_URL.replace(/\/+$/, "") + "/"
  : ""; // e.g. https://yourdomain.com/

const PAGES = [
  {
    lang: "fa",
    dir: "rtl",
    out: "index.html",
    base: "./",
    alt: "en/",
    url: "",
  },
  {
    lang: "en",
    dir: "ltr",
    out: "en/index.html",
    base: "../",
    alt: "../",
    url: "en/",
  },
];

const isExternal = (u) =>
  /^(https?:)?\/\//i.test(u) || /^(data:|#|mailto:|tel:)/i.test(u);

/**
 * Replace <i data-icon="name" class="..."></i> with the inline SVG from
 * lucide-static. The placeholder's classes are copied onto the <svg>.
 */
async function inlineIcons(html) {
  const re = /<i\s+data-icon="([a-z0-9-]+)"([^>]*)>\s*<\/i>/g;
  const names = [...new Set([...html.matchAll(re)].map((m) => m[1]))];

  const svgs = {};
  for (const name of names) {
    const file = path.join(ICON_DIR, `${name}.svg`);
    try {
      const raw = await fs.readFile(file, "utf8");
      svgs[name] = raw.replace(/<!--[\s\S]*?-->/g, "").trim();
    } catch {
      throw new Error(
        `Icon "${name}" not found in lucide-static (looked for ${file}). ` +
          `Run "npm i -D lucide-static" or check the name at lucide.dev.`,
      );
    }
  }

  return html.replace(re, (_, name, attrs) => {
    const extra = /class="([^"]*)"/.exec(attrs)?.[1] ?? "";
    const svg = svgs[name];
    if (/<svg[^>]*\sclass="/.test(svg)) {
      return svg.replace(
        /(<svg[^>]*?\sclass=")([^"]*)"/,
        (_m, pre, cls) =>
          `${pre}${`${cls} ${extra}`.trim()}" aria-hidden="true"`,
      );
    }
    return svg.replace("<svg", `<svg class="${extra}" aria-hidden="true"`);
  });
}

async function renderPage(page, template, resume, appJs) {
  const dom = new JSDOM(template, {
    url: "http://localhost/",
    runScripts: "outside-only",
    pretendToBeVisual: true,
  });
  const { window } = dom;
  const { document } = window;
  const root = document.documentElement;

  // Tell app.js which page it is and where the site root is
  root.dataset.pageLang = page.lang;
  root.dataset.base = page.base;
  root.dataset.altUrl = page.alt;

  // Fix asset paths so they work from / and from /en/
  const rebase = (u) =>
    !u || isExternal(u) ? u : page.base + u.replace(/^\.?\//, "");
  document
    .querySelectorAll('link[rel="stylesheet"][href]')
    .forEach((el) => el.setAttribute("href", rebase(el.getAttribute("href"))));
  document
    .querySelectorAll("script[src], img[src]")
    .forEach((el) => el.setAttribute("src", rebase(el.getAttribute("src"))));

  // Run app.js with inline data and wait for it to finish rendering
  window.RESUME_DATA = resume;
  const rendered = new Promise((resolve, reject) => {
    document.addEventListener("resume:rendered", resolve, { once: true });
    setTimeout(() => reject(new Error("render timeout")), 5000);
  });
  window.eval(appJs);
  await rendered;

  // SEO tags
  const head = document.head;
  const add = (tag, attrs) => {
    const el = document.createElement(tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    head.appendChild(el);
  };
  const summary = resume.personal?.summary?.[page.lang];
  if (summary) {
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute("content", summary);
  }
  if (SITE) {
    add("link", { rel: "canonical", href: SITE + page.url });
    add("link", { rel: "alternate", hreflang: "fa", href: SITE });
    add("link", { rel: "alternate", hreflang: "en", href: SITE + "en/" });
    add("link", { rel: "alternate", hreflang: "x-default", href: SITE });
  }
  add("meta", {
    property: "og:locale",
    content: page.lang === "fa" ? "fa_IR" : "en_US",
  });
  add("meta", { property: "og:title", content: document.title });

  const html = dom.serialize();
  window.close();
  return html;
}

async function main() {
  const rawTemplate = await fs.readFile("index.html", "utf8");
  const template = await inlineIcons(rawTemplate);
  const appJs = await fs.readFile("js/app.js", "utf8");
  const resume = JSON.parse(await fs.readFile("data/resume.json", "utf8"));

  await fs.rm(OUT, { recursive: true, force: true });
  await fs.mkdir(OUT, { recursive: true });

  // Copy static assets
  for (const dir of ["css", "js", "data", "media"]) {
    await fs.cp(dir, path.join(OUT, dir), { recursive: true }).catch(() => {
      console.warn(`skip: ${dir}/ not found`);
    });
  }
  await fs.writeFile(path.join(OUT, ".nojekyll"), "");
  await fs.copyFile("CNAME", path.join(OUT, "CNAME")).catch(() => {});

  for (const page of PAGES) {
    const html = await renderPage(page, template, resume, appJs);
    const file = path.join(OUT, page.out);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, html);
    console.log("built", page.out);
  }

  if (SITE) {
    const urls = PAGES.map(
      (p) => `  <url><loc>${SITE}${p.url}</loc></url>`,
    ).join("\n");
    await fs.writeFile(
      path.join(OUT, "sitemap.xml"),
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
    );
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
