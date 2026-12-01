import { test, before } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { JSDOM } from "jsdom";

const SITE = "https://example.com/";
const resume = JSON.parse(fs.readFileSync("data/resume.json", "utf8"));
const pick = (v, lang) => (typeof v === "string" ? v : (v?.[lang] ?? v?.en));

const load = (file) => new JSDOM(fs.readFileSync(file, "utf8")).window.document;

before(() => {
  execFileSync("node", ["scripts/build-pages.mjs"], {
    env: { ...process.env, SITE_URL: SITE },
    stdio: "inherit",
  });
});

const pages = [
  {
    name: "FA (/)",
    file: "dist/index.html",
    lang: "fa",
    dir: "rtl",
    base: "./",
    url: SITE,
  },
  {
    name: "EN (/en/)",
    file: "dist/en/index.html",
    lang: "en",
    dir: "ltr",
    base: "../",
    url: SITE + "en/",
  },
];

for (const p of pages) {
  test(`${p.name}: lang, dir and title`, () => {
    const doc = load(p.file);
    assert.equal(doc.documentElement.lang, p.lang);
    assert.equal(doc.documentElement.dir, p.dir);
    assert.ok(doc.title.includes(pick(resume.personal.name, p.lang)));
  });

  test(`${p.name}: content is pre-rendered`, () => {
    const doc = load(p.file);
    assert.ok(doc.querySelector("h1").textContent.trim().length > 0);
    assert.ok(doc.querySelectorAll("#experienceList article").length > 0);
    assert.ok(doc.querySelectorAll("#skillList span").length > 0);
  });

  test(`${p.name}: asset paths are rebased`, () => {
    const doc = load(p.file);
    assert.equal(
      doc
        .querySelector('link[rel="stylesheet"][href*="tailwind"]')
        .getAttribute("href"),
      p.base + "css/tailwind.generated.css",
    );
    assert.equal(
      doc.querySelector('script[src*="app.js"]').getAttribute("src"),
      p.base + "js/app.js",
    );
    assert.ok(
      doc.querySelector("#profilePhoto").getAttribute("src").startsWith(p.base),
    );
  });

  test(`${p.name}: SEO tags`, () => {
    const doc = load(p.file);
    assert.equal(doc.querySelector('link[rel="canonical"]').href, p.url);
    const alts = [...doc.querySelectorAll('link[rel="alternate"]')].map((l) =>
      l.getAttribute("hreflang"),
    );
    assert.deepEqual(alts.sort(), ["en", "fa", "x-default"]);
  });
}

test("language toggle points to the other page", () => {
  assert.equal(load("dist/index.html").documentElement.dataset.altUrl, "en/");
  assert.equal(
    load("dist/en/index.html").documentElement.dataset.altUrl,
    "../",
  );
});

test("sitemap, .nojekyll and CNAME exist", () => {
  assert.ok(fs.existsSync("dist/sitemap.xml"));
  assert.ok(fs.existsSync("dist/.nojekyll"));
  if (fs.existsSync("CNAME")) assert.ok(fs.existsSync("dist/CNAME"));
});

test("icons are inlined", () => {
  for (const file of ["dist/index.html", "dist/en/index.html"]) {
    const doc = load(file);
    assert.equal(doc.querySelectorAll("[data-icon]").length, 0);
    for (const id of ["themeToggle", "languageToggle", "pdfDownload"]) {
      assert.ok(doc.querySelector(`#${id} svg`), `${id} has no svg in ${file}`);
    }
  }
});