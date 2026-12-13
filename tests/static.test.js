"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const textExtensions = new Set([".html", ".css", ".js", ".json", ".md", ".txt", ".svg"]);
const textFiles = [];

function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === ".git" || entry.name === "node_modules" || entry.name === ".DS_Store") {
      continue;
    }
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (textExtensions.has(path.extname(entry.name)) || entry.name === "LICENSE" || entry.name === ".gitignore") {
      textFiles.push(full);
    }
  }
}
walk(root);

function read(file) {
  return fs.readFileSync(file, "utf8");
}

const html = read(path.join(root, "index.html"));
const css = read(path.join(root, "styles.css"));
const app = read(path.join(root, "app.js"));
const engine = read(path.join(root, "engine.js"));
const pkg = JSON.parse(read(path.join(root, "package.json")));

test("required offline static files and submission documents exist", () => {
  ["index.html", "styles.css", "app.js", "engine.js", "README.md", "DEVPOST_SUBMISSION_PACK.md", "LICENSE", ".gitignore", "package.json"].forEach((file) => {
    assert.equal(fs.existsSync(path.join(root, file)), true, `${file} is missing`);
  });
});

test("all tracked text files are plain ASCII", () => {
  assert.ok(textFiles.length >= 8, "expected several text files to scan");
  for (const file of textFiles) {
    const bytes = fs.readFileSync(file);
    for (let index = 0; index < bytes.length; index += 1) {
      assert.ok(bytes[index] <= 127, `${path.relative(root, file)} has non-ASCII byte 0x${bytes[index].toString(16)} at offset ${index}`);
    }
  }
});

test("no external network URLs or external resource references are present", () => {
  const externalTextPattern = new RegExp("h" + "ttps?://" + "|www\\.", "i");
  for (const file of textFiles) {
    const rel = path.relative(root, file);
    assert.equal(externalTextPattern.test(read(file)), false, `${rel} contains an external URL`);
  }

  const resourcePattern = /\b(?:src|href)=["']([^"']+)["']/g;
  for (const match of html.matchAll(resourcePattern)) {
    const value = match[1];
    assert.equal(/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(value), false, `external resource reference ${value}`);
    assert.equal(value.startsWith("#") || !value.includes(":"), true, `non-local resource reference ${value}`);
  }
  assert.equal(/url\s*\(/i.test(css), false, "CSS must not load external or hidden resources");
});

test("privacy scan finds no home paths, personal webmail, or private contact data", () => {
  const homePath = "/" + "Users/";
  const personalMailbox = new RegExp("[a-z0-9._%+-]+@" + "(?:gmail|outlook|hotmail|yahoo|icloud)\\.", "i");
  const phoneLike = /(?:\+1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/;
  for (const file of textFiles) {
    const rel = path.relative(root, file);
    const content = read(file);
    assert.equal(content.includes(homePath), false, `${rel} contains a home path`);
    assert.equal(personalMailbox.test(content), false, `${rel} contains a personal webmail address`);
    assert.equal(phoneLike.test(content), false, `${rel} contains a phone-like number`);
  }
});

test("HTML loads only local engine and app scripts in dependency-free order", () => {
  const scripts = [...html.matchAll(/<script\b([^>]*)>/g)].map((match) => match[1]);
  assert.equal(scripts.length, 2);
  assert.match(scripts[0], /src="engine\.js"/);
  assert.match(scripts[1], /src="app\.js"/);
  assert.match(scripts[0], /\bdefer\b/);
  assert.match(scripts[1], /\bdefer\b/);
  assert.equal(html.indexOf("engine.js") < html.indexOf("app.js"), true);
  assert.equal(Object.keys(pkg.dependencies || {}).length, 0);
  assert.equal(Object.keys(pkg.devDependencies || {}).length, 0);
});

test("main title stands alone with no eyebrow or helper tagline in the header", () => {
  const h1s = [...html.matchAll(/<h1\b[^>]*>(.*?)<\/h1>/gs)];
  assert.equal(h1s.length, 1);
  assert.equal(h1s[0][1].trim(), "ColdSnap Plan");
  const header = html.match(/<header\b[\s\S]*?<\/header>/)[0];
  assert.equal(/<p\b/i.test(header), false, "header contains a tagline paragraph");
  assert.equal(/eyebrow|kicker|tagline/i.test(header), false, "header contains kicker language");
});

test("the six-question intake includes every required household risk input", () => {
  const legends = [...html.matchAll(/<legend>(.*?)<\/legend>/g)].map((match) => match[1]);
  assert.equal(legends.length, 6);
  const requiredNames = [
    "occupants", "infants", "elderly", "outdoorF", "indoorStartF", "windMph", "insulationTier",
    "heatingType", "backupHeat", "pipeLocation", "pipeVulnerability", "waterSupply",
    "medicalDevice", "batteryWh", "cpapWatts", "cpapHoursPerDay", "oxygenWatts", "oxygenHoursPerDay",
    "phoneCount", "phoneWhPerCharge", "radio", "radioWatts", "radioHoursPerDay", "refrigeratedMeds",
    "transportation", "pets"
  ];
  requiredNames.forEach((name) => {
    assert.equal(html.includes(`name="${name}"`), true, `${name} control missing`);
  });
});

test("every form control has a label or explicit accessible name", () => {
  const controls = [...html.matchAll(/<(input|select|textarea)\b([^>]*)>/g)];
  assert.ok(controls.length >= 20);
  for (const match of controls) {
    const attrs = match[2];
    const idMatch = attrs.match(/\bid="([^"]+)"/);
    assert.ok(idMatch, `control missing id: ${match[0]}`);
    const id = idMatch[1];
    const hasLabel = html.includes(`for="${id}"`);
    const hasAriaName = /\baria-label(?:ledby)?="[^"]+"/.test(attrs);
    assert.equal(hasLabel || hasAriaName, true, `${id} has no accessible name`);
  }
});

test("accessibility structure includes landmarks, live status, skip link, and chart text access", () => {
  assert.match(html, /<a class="skip-link" href="#planner">/);
  assert.match(html, /<main>/);
  assert.match(html, /role="status"/);
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /id="themeToggle"[^>]*aria-pressed="false"/);
  assert.match(app, /role=\\"img\\"/);
  assert.match(app, /<title id=\\"thermalSvgTitle\\">/);
  assert.match(app, /<title id=\\"batterySvgTitle\\">/);
});


test("theme palettes meet WCAG contrast for primary text and action surfaces", () => {
  function luminance(hex) {
    const clean = hex.replace("#", "");
    const channels = [0, 2, 4].map((index) => parseInt(clean.slice(index, index + 2), 16) / 255).map((channel) => {
      return channel <= 0.03928 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  }
  function contrast(first, second) {
    const values = [luminance(first), luminance(second)].sort((a, b) => b - a);
    return (values[0] + 0.05) / (values[1] + 0.05);
  }
  const pairs = [
    ["#102734", "#ffffff"],
    ["#4d6572", "#ffffff"],
    ["#ffffff", "#075f86"],
    ["#a61b1b", "#fbe7e5"],
    ["#8a5200", "#fff1d5"],
    ["#edf8fc", "#0e2a36"],
    ["#bad2dc", "#0e2a36"],
    ["#0e2a36", "#8ed8ff"],
    ["#ff9d98", "#48201f"],
    ["#f6bf67", "#493415"]
  ];
  pairs.forEach(([foreground, background]) => {
    assert.ok(contrast(foreground, background) >= 4.5, `${foreground} on ${background} is only ${contrast(foreground, background).toFixed(2)} to 1`);
  });
});

test("responsive and print CSS covers phone, desktop, reduced motion, and one-page print output", () => {
  assert.match(css, /\*\s*\{\s*box-sizing:\s*border-box/);
  assert.match(css, /overflow-x:\s*hidden/);
  assert.match(css, /@media \(max-width: 980px\)/);
  assert.match(css, /@media \(max-width: 760px\)/);
  assert.match(css, /@media \(max-width: 420px\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /@media print/);
  assert.match(css, /@page/);
  assert.doesNotMatch(css, /scroll-behavior:\s*smooth/i);
  assert.match(css, /\.print-summary-grid/);
  assert.match(css, /\.workspace,\s*\n\s*\.decision-layout,\s*\n\s*\.tool-grid/);
});

test("app integration ids and form fields match the HTML contract", () => {
  const ids = [...app.matchAll(/document\.getElementById\("([^"]+)"\)/g)].map((match) => match[1]);
  assert.ok(ids.length >= 20);
  ids.forEach((id) => {
    assert.equal(html.includes(`id="${id}"`), true, `missing HTML id ${id}`);
  });
  const engineKeys = [...engine.matchAll(/^    ([a-zA-Z][a-zA-Z0-9]*):/gm)].map((match) => match[1]);
  ["occupants", "outdoorF", "medicalDevice", "batteryWh", "transportation", "pets"].forEach((key) => {
    assert.equal(engineKeys.includes(key), true, `${key} missing from engine defaults`);
  });
});

test("thermal, wind-chill, print, bookmark, export, import, and theme code paths are wired", () => {
  assert.match(engine, /T\(t\) = T_out \+ \(T_0 - T_out\) \* exp\(-t\/tau\)/);
  assert.match(engine, /35\.74 \+ 0\.6215 \* tempF - 35\.75 \* windPower \+ 0\.4275 \* tempF \* windPower/);
  assert.match(engine, /bookmarkFromState/);
  assert.match(engine, /parseExportedState/);
  assert.match(app, /window\.print\(\)/);
  assert.match(app, /localStorage/);
  assert.match(app, /matchMedia\("\(prefers-color-scheme: dark\)"\)/);
});

test("honesty scan rejects fake validation, pilot, partnership, and dispatch claims", () => {
  const forbiddenPhrases = [
    ["clinically", "validated"],
    ["medically", "approved"],
    ["in", "partnership", "with"],
    ["official", "pilot"],
    ["tested", "by", "households"],
    ["used", "by", "first", "responders"],
    ["integrated", "with", "911"],
    ["guaranteed", "to", "prevent"],
    ["proven", "to", "save"]
  ].map((parts) => new RegExp(parts.join("\\s+"), "i"));
  for (const file of textFiles) {
    const rel = path.relative(root, file);
    const content = read(file);
    forbiddenPhrases.forEach((pattern) => {
      assert.equal(pattern.test(content), false, `${rel} contains forbidden claim ${pattern}`);
    });
  }
  assert.match(html, /not medical advice/i);
  assert.match(html, /not a substitute for 911 emergency dispatch/i);
});

test("documentation contains exact AI disclosure and offline fresh-clone instructions", () => {
  const readmePath = path.join(root, "README.md");
  const devpostPath = path.join(root, "DEVPOST_SUBMISSION_PACK.md");
  if (!fs.existsSync(readmePath) || !fs.existsSync(devpostPath)) {
    return;
  }
  const readme = read(readmePath);
  const devpost = read(devpostPath);
  assert.match(readme, /python3 -m http\.server|open index\.html/i);
  assert.match(readme, /AI-assisted implementation/i);
  assert.match(readme, /no runtime dependencies/i);
  assert.match(devpost, /AI tools used/i);
  assert.match(devpost, /What I wrote personally/i);
  assert.match(devpost, /Known limits/i);
});
