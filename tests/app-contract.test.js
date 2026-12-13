"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const engine = require("../engine.js");

class FakeElement {
  constructor(tagName, id) {
    this.tagName = tagName.toUpperCase();
    this.id = id || "";
    this.value = "";
    this.checked = false;
    this.textContent = "";
    this.innerHTML = "";
    this.dataset = {};
    this.files = [];
    this.listeners = {};
    this.attributes = {};
    this.children = [];
  }

  addEventListener(type, handler) {
    if (!this.listeners[type]) {
      this.listeners[type] = [];
    }
    this.listeners[type].push(handler);
  }

  dispatch(type, event) {
    (this.listeners[type] || []).forEach((handler) => handler(event || {}));
  }

  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }

  getAttribute(name) {
    return this.attributes[name];
  }

  appendChild(child) {
    this.children.push(child);
    return child;
  }

  remove() {}

  click() {}

  closest() {
    return null;
  }
}

function memoryStorage() {
  const data = new Map();
  return {
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      data.set(key, String(value));
    },
    removeItem(key) {
      data.delete(key);
    }
  };
}

function installFakeDom() {
  const ids = [
    "profileForm", "scoreValue", "scoreLevel", "scoreFactors", "indoor24Value", "thermalTau",
    "pipeCountdownValue", "pipeDetail", "batteryAutonomyValue", "batteryDetail", "windChillValue",
    "frostbiteZone", "thermalChart", "batteryChart", "thermalNarrative", "batteryNarrative",
    "decisionList", "checklistColumns", "checklistProgress", "printCardBody", "dataStatus",
    "exportButton", "importButton", "importFile", "bookmarkButton", "printButton", "resetButton", "themeToggle",
    "cpapWattsField", "cpapHoursField", "oxygenWattsField", "oxygenHoursField", "radioPowerFields"
  ];
  const elements = new Map();
  ids.forEach((id) => {
    const tag = id === "profileForm" ? "form" : id.endsWith("Button") || id === "themeToggle" ? "button" : "div";
    elements.set(id, new FakeElement(tag, id));
  });

  const form = elements.get("profileForm");
  form.elements = {};
  Object.entries(engine.DEFAULT_PROFILE).forEach(([key, value]) => {
    const control = new FakeElement(typeof value === "boolean" ? "input" : typeof value === "number" ? "input" : "select", key);
    if (typeof value === "boolean") {
      control.type = "checkbox";
      control.checked = value;
    } else {
      control.type = typeof value === "number" ? "number" : "text";
      control.value = String(value);
    }
    form.elements[key] = control;
  });

  const riskPanel = new FakeElement("section", "riskPanel");
  const body = new FakeElement("body", "body");
  const documentElement = new FakeElement("html", "html");
  const documentFake = {
    documentElement,
    body,
    getElementById(id) {
      return elements.get(id) || null;
    },
    querySelector(selector) {
      return selector === ".risk-panel" ? riskPanel : null;
    },
    createElement(tag) {
      return new FakeElement(tag, "");
    }
  };

  const storage = memoryStorage();
  const location = {
    hash: "",
    href: "file:///coldsnap-plan/index.html",
    origin: "null"
  };
  const windowFake = {
    ColdSnapEngine: engine,
    localStorage: storage,
    location,
    history: {
      replaceState(_unused, _title, hash) {
        location.hash = hash;
        location.href = "file:///coldsnap-plan/index.html" + hash;
      }
    },
    matchMedia() {
      return { matches: false };
    },
    setTimeout,
    confirm() {
      return true;
    },
    print() {}
  };

  global.window = windowFake;
  global.document = documentFake;
  global.localStorage = storage;
  global.location = location;
  global.history = windowFake.history;
  Object.defineProperty(global, "navigator", { value: { clipboard: { writeText: async () => {} } }, configurable: true });
  return { elements, form, riskPanel, storage, location, windowFake, document: documentFake };
}

test("app initial render wires the form, calculations, SVGs, checklist, print card, and bookmark without a browser", () => {
  const fake = installFakeDom();
  delete require.cache[require.resolve("../app.js")];
  require("../app.js");

  assert.equal(fake.document.documentElement.dataset.theme, "light");
  assert.equal(fake.riskPanel.dataset.level, "high");
  assert.match(fake.elements.get("thermalChart").innerHTML, /<svg/);
  assert.match(fake.elements.get("thermalChart").innerHTML, /Indoor temperature decay/);
  assert.match(fake.elements.get("batteryChart").innerHTML, /Battery depletion/);
  assert.match(fake.elements.get("decisionList").innerHTML, /Carbon-monoxide boundary/);
  assert.match(fake.elements.get("checklistColumns").innerHTML, /charge-critical-power/);
  assert.match(fake.elements.get("printCardBody").innerHTML, /Emergency boundary/);
  assert.match(fake.location.hash, /^#plan=cs1\./);
  assert.equal(fake.elements.get("cpapWattsField").hidden, true);
  assert.equal(fake.elements.get("oxygenWattsField").hidden, true);
  assert.equal(fake.elements.get("radioPowerFields").hidden, true);

  const restored = engine.stateFromBookmarkHash(fake.location.hash);
  assert.deepEqual(restored.profile, engine.DEFAULT_PROFILE);
  fake.elements.get("checklistProgress").textContent = "";
});

test("form input recalculates outputs and updates the restorable bookmark", () => {
  const fake = installFakeDom();
  delete require.cache[require.resolve("../app.js")];
  require("../app.js");
  const firstHash = fake.location.hash;
  fake.form.elements.outdoorF.value = "-10";
  fake.form.elements.windMph.value = "30";
  fake.form.elements.medicalDevice.value = "cpap";
  fake.form.elements.batteryWh.value = "500";
  fake.form.dispatch("input");

  assert.notEqual(fake.location.hash, firstHash);
  assert.match(fake.elements.get("windChillValue").textContent, /^-/);
  assert.match(fake.elements.get("decisionList").innerHTML, /Medical power reserve/);
  assert.equal(fake.elements.get("cpapWattsField").hidden, false);
  assert.equal(fake.elements.get("oxygenWattsField").hidden, true);
  assert.match(fake.elements.get("batteryNarrative").textContent, /Critical loads use/);
  const restored = engine.stateFromBookmarkHash(fake.location.hash);
  assert.equal(restored.profile.outdoorF, -10);
  assert.equal(restored.profile.windMph, 30);
  assert.equal(restored.profile.medicalDevice, "cpap");
  assert.equal(restored.profile.batteryWh, 500);
});

test("checklist changes persist through local state normalization", () => {
  const fake = installFakeDom();
  delete require.cache[require.resolve("../app.js")];
  require("../app.js");
  const control = new FakeElement("input", "check");
  control.dataset.checkId = "charge-critical-power";
  control.checked = true;
  control.closest = () => control;
  fake.elements.get("checklistColumns").dispatch("change", { target: control });

  const restored = engine.stateFromBookmarkHash(fake.location.hash);
  assert.equal(restored.completed["charge-critical-power"], true);
  assert.match(fake.elements.get("checklistProgress").textContent, /1 of/);
  assert.match(fake.elements.get("dataStatus").textContent, /saved locally/);
});

test("print action card keeps personalized high-priority actions", () => {
  const fake = installFakeDom();
  delete require.cache[require.resolve("../app.js")];
  require("../app.js");
  fake.form.elements.medicalDevice.value = "oxygen";
  fake.form.elements.batteryWh.value = "100";
  fake.form.elements.waterSupply.value = "well";
  fake.form.elements.refrigeratedMeds.checked = true;
  fake.form.elements.elderly.checked = true;
  fake.form.elements.transportation.value = "none";
  fake.form.dispatch("input");

  const printHtml = fake.elements.get("printCardBody").innerHTML;
  [
    "Write the medical power plan",
    "Check medical battery reserve",
    "Prepare refrigerated medication storage",
    "Fill containers before well power is lost",
    "Arrange evacuation transport early",
    "Set a vulnerable-person check-in",
    "Charge critical power now"
  ].forEach((title) => {
    assert.match(printHtml, new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")), `${title} missing from print card`);
  });
});
