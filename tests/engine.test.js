"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const engine = require("../engine.js");

function closeTo(actual, expected, tolerance = 0.0001) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${actual} to be within ${tolerance} of ${expected}`);
}

test("NWS wind-chill formula matches known calculated values", () => {
  closeTo(engine.windChill(30, 10).temperatureF, 21.2482932556, 0.05);
  closeTo(engine.windChill(0, 15).temperatureF, -19.397954108, 0.05);
  closeTo(engine.windChill(20, 25).temperatureF, 2.6461162745, 0.05);
  closeTo(engine.windChill(-10, 20).temperatureF, -35.11422487, 0.05);
});

test("wind chill applies only inside the National Weather Service input domain", () => {
  assert.deepEqual(engine.windChill(55, 30), { temperatureF: 55, applies: false });
  assert.deepEqual(engine.windChill(30, 3), { temperatureF: 30, applies: false });
  assert.equal(engine.windChill(30, 4).applies, true);
});

test("frostbite planning zones are deterministic", () => {
  assert.equal(engine.frostbiteZone(25).level, "low");
  assert.equal(engine.frostbiteZone(10).level, "caution");
  assert.equal(engine.frostbiteZone(-5).minutes, 30);
  assert.equal(engine.frostbiteZone(-25).minutes, 10);
  assert.equal(engine.frostbiteZone(-45).minutes, 5);
});

test("Newton cooling curve uses the exact exponential formula", () => {
  const profile = engine.normalizeProfile({ outdoorF: 20, indoorStartF: 68, insulationTier: "average" });
  const tau = 19 * 0.85;
  closeTo(engine.temperatureDecay(20, 68, 0, tau), 68);
  closeTo(engine.temperatureDecay(20, 68, 12, tau), 20 + 48 * Math.exp(-12 / tau));
  const model = engine.thermalModel(profile);
  assert.equal(model.tauHours, tau);
  assert.equal(model.series.length, 25);
  assert.equal(model.series[0].temperatureF, 68);
  assert.equal(model.series[24].hour, 72);
  assert.ok(model.series[24].temperatureF < model.series[0].temperatureF);
});

test("thermal threshold solve is the inverse of Newton cooling", () => {
  const tau = 19 * 0.85;
  const hours = engine.decayTimeTo(68, 20, tau, 50);
  closeTo(hours, -tau * Math.log((50 - 20) / (68 - 20)));
  closeTo(engine.temperatureDecay(20, 68, hours, tau), 50, 0.000001);
  assert.equal(engine.decayTimeTo(50, 20, tau, 50), 0);
  assert.equal(engine.decayTimeTo(45, 20, tau, 50), Infinity);
  assert.equal(engine.decayTimeTo(20, 20, tau, 32), Infinity);
  assert.equal(engine.decayTimeTo(20, 20, tau, 15), Infinity);
});

test("better insulation slows the modeled indoor decay", () => {
  const poor = engine.thermalModel({ outdoorF: 10, indoorStartF: 68, insulationTier: "poor" });
  const good = engine.thermalModel({ outdoorF: 10, indoorStartF: 68, insulationTier: "good" });
  assert.ok(good.tauHours > poor.tauHours);
  assert.ok(good.temperatureAt24F > poor.temperatureAt24F);
});

test("pipe freeze countdown matches the pipe microclimate model", () => {
  const pipe = engine.pipeFreezeCountdown({
    outdoorF: 20,
    indoorStartF: 68,
    insulationTier: "average",
    pipeLocation: "interior-wall",
    pipeVulnerability: "moderate"
  });
  assert.equal(pipe.pipeStartF, 62);
  assert.equal(pipe.pipeTargetF, 28);
  closeTo(pipe.hoursToFreezing, 32.8339651134, 0.0001);
  assert.equal(pipe.freezesWithin72Hours, true);
});

test("pipe countdown is zero when the vulnerable pipe already starts frozen", () => {
  const pipe = engine.pipeFreezeCountdown({
    outdoorF: 0,
    indoorStartF: 34,
    insulationTier: "poor",
    pipeLocation: "uninsulated-crawlspace",
    pipeVulnerability: "high"
  });
  assert.equal(pipe.pipeStartF <= 32, true);
  assert.equal(pipe.hoursToFreezing, 0);
  assert.equal(pipe.freezesWithin72Hours, true);
});

test("pipe risk ordering responds to wall exposure and vulnerability", () => {
  const safer = engine.pipeFreezeCountdown({ outdoorF: 0, pipeLocation: "interior-wall", pipeVulnerability: "low" });
  const riskier = engine.pipeFreezeCountdown({ outdoorF: 0, pipeLocation: "exterior-wall", pipeVulnerability: "high" });
  assert.ok(riskier.hoursToFreezing < safer.hoursToFreezing || safer.hoursToFreezing === Infinity);
  assert.equal(riskier.freezesWithin72Hours, true);
});

test("battery autonomy accounts for CPAP, phones, and radio loads", () => {
  const budget = engine.batteryBudget({
    batteryWh: 500,
    medicalDevice: "cpap",
    cpapWatts: 35,
    cpapHoursPerDay: 8,
    phoneCount: 2,
    phoneWhPerCharge: 12,
    radio: true,
    radioWatts: 4,
    radioHoursPerDay: 3
  });
  assert.equal(budget.totalWhPerDay, 316);
  assert.equal(budget.medicalWhPerDay, 280);
  assert.equal(budget.communicationWhPerDay, 36);
  closeTo(budget.autonomyHours, 500 * 24 / 316);
  closeTo(budget.medicalCommunicationsAutonomyHours, 500 * 24 / 316);
  assert.equal(budget.depletionSeries.length, 25);
  assert.equal(budget.depletionSeries[0].remainingWh, 500);
});

test("oxygen concentrator load materially reduces battery autonomy", () => {
  const oxygen = engine.batteryBudget({ batteryWh: 500, medicalDevice: "oxygen", oxygenWatts: 120, oxygenHoursPerDay: 24, phoneCount: 1 });
  closeTo(oxygen.autonomyHours, 500 * 24 / (120 * 24 + 12));
  assert.ok(oxygen.autonomyHours < 5);
  const noLoad = engine.batteryBudget({ batteryWh: 500, phoneCount: 0, radio: false, medicalDevice: "none" });
  assert.equal(noLoad.autonomyHours, Infinity);
  const noBattery = engine.batteryBudget({ batteryWh: 0, phoneCount: 1 });
  assert.equal(noBattery.autonomyHours, 0);
});

test("triage score is deterministic and higher for a compounded high-risk profile", () => {
  const calmProfile = {
    outdoorF: 35,
    indoorStartF: 68,
    insulationTier: "good",
    pipeLocation: "interior-wall",
    pipeVulnerability: "low",
    batteryWh: 1000,
    medicalDevice: "none",
    windMph: 4
  };
  const highProfile = {
    outdoorF: 0,
    indoorStartF: 68,
    insulationTier: "poor",
    pipeLocation: "exterior-wall",
    pipeVulnerability: "high",
    batteryWh: 100,
    medicalDevice: "oxygen",
    elderly: true,
    waterSupply: "well",
    refrigeratedMeds: true,
    transportation: "none",
    windMph: 25
  };
  const calm = engine.triageAssessment(calmProfile);
  const high = engine.triageAssessment(highProfile);
  assert.deepEqual(engine.triageAssessment(highProfile), high);
  assert.equal(calm.score, 36);
  assert.equal(calm.level, "guarded");
  assert.equal(calm.evacuationTrigger, false);
  assert.equal(high.score, 100);
  assert.equal(high.level, "urgent");
  assert.equal(high.evacuationTrigger, true);
  assert.ok(high.factors.length >= 8);
});

test("safety decisions always include carbon monoxide and warming-center guidance", () => {
  const cards = engine.safetyDecisions({});
  const ids = cards.map((card) => card.id);
  assert.ok(ids.includes("carbon-monoxide"));
  assert.ok(ids.includes("hypothermia"));
  assert.ok(ids.includes("pipe-freeze"));
  assert.ok(ids.includes("wind-exposure"));
  assert.ok(ids.includes("evacuation-trigger"));
  const co = cards.find((card) => card.id === "carbon-monoxide");
  assert.match(co.detail, /20 feet/);
  assert.match(co.detail, /call 911/);
  cards.forEach((card) => {
    assert.equal(typeof card.condition, "string", `${card.id} missing decision-tree condition`);
    assert.ok(card.condition.length > 10, `${card.id} condition is too short`);
    assert.equal(typeof card.action, "string");
  });
});

test("72-hour checklist is deterministic, unique, phased, and personalized", () => {
  const base = engine.generateChecklist({});
  assert.deepEqual(engine.generateChecklist({}), base);
  assert.ok(base.length >= 20);
  assert.equal(new Set(base.map((item) => item.id)).size, base.length);
  assert.deepEqual([...new Set(base.map((item) => item.phase))], ["before", "during", "after"]);
  const personalized = engine.generateChecklist({
    medicalDevice: "both",
    refrigeratedMeds: true,
    waterSupply: "well",
    pets: true,
    infants: true,
    backupHeat: "generator",
    transportation: "none"
  });
  const ids = new Set(personalized.map((item) => item.id));
  ["medical-power-plan", "medical-battery-watch", "refrigerated-meds", "well-water-reserve", "pet-go-kit", "vulnerable-person-plan", "generator-outdoor-only", "arrange-evacuation-ride"].forEach((id) => {
    assert.equal(ids.has(id), true, `${id} missing`);
  });
});

test("checklist phases sort high-priority work before lower-priority work", () => {
  const items = engine.generateChecklist({});
  for (const phase of ["before", "during", "after"]) {
    const ranks = items.filter((item) => item.phase === phase).map((item) => ({ high: 0, medium: 1, routine: 2 }[item.priority]));
    assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b));
  }
});


test("stable stringify handles every JSON primitive exactly", () => {
  assert.equal(engine.stableStringify(null), "null");
  assert.equal(engine.stableStringify(1), "1");
  assert.equal(engine.stableStringify(2.5), "2.5");
  assert.equal(engine.stableStringify(true), "true");
  assert.equal(engine.stableStringify(false), "false");
  assert.equal(engine.stableStringify("x"), "\"x\"");
  assert.equal(engine.stableStringify({ b: 2, a: 1 }), "{\"a\":1,\"b\":2}");
});

test("URL hash bookmark round-trips normalized state and uses a stable checksum", () => {
  const state = engine.normalizeState({
    profile: { occupants: 4, outdoorF: 5, medicalDevice: "cpap", phoneCount: 2, infants: true },
    completed: { "charge-critical-power": true, ignoredFalse: false }
  });
  const encoded = engine.encodeState(state);
  const again = engine.encodeState(state);
  assert.equal(encoded, again);
  const bookmark = engine.bookmarkFromState(state);
  assert.ok(bookmark.startsWith("#plan=cs1."));
  const decoded = engine.stateFromBookmarkHash(bookmark);
  assert.deepEqual(decoded, state);
  assert.equal(decoded.completed.ignoredFalse, undefined);
  const corrupted = encoded.slice(0, -1) + (encoded.endsWith("0") ? "1" : "0");
  assert.throws(() => engine.decodeState(corrupted), /checksum/);
});

test("bookmark decoding rejects malformed payloads", () => {
  assert.equal(engine.stateFromBookmarkHash(""), null);
  assert.throws(() => engine.decodeState("bad"), /format/);
  assert.throws(() => engine.decodeState("cs1.not-base64.00000000"));
});

test("JSON export and import round-trip clean state", () => {
  const input = {
    version: 99,
    profile: { occupants: 99, outdoorF: -100, medicalDevice: "cpap", unknown: "drop" },
    completed: { "charge-critical-power": true, "not-done": false }
  };
  const exported = engine.exportState(input);
  const restored = engine.parseExportedState(exported);
  assert.equal(restored.version, 1);
  assert.equal(restored.profile.occupants, 20);
  assert.equal(restored.profile.outdoorF, -60);
  assert.equal(restored.profile.unknown, undefined);
  assert.deepEqual(restored.completed, { "charge-critical-power": true });
  assert.throws(() => engine.parseExportedState("{}"), /export/);
});

test("profile normalization clamps numbers and repairs invalid enums", () => {
  const profile = engine.normalizeProfile({
    occupants: -2,
    outdoorF: 500,
    indoorStartF: 2,
    windMph: -4,
    batteryWh: 999999,
    heatingType: "junk",
    pipeLocation: "junk",
    medicalDevice: "junk",
    phoneCount: 99.8
  });
  assert.equal(profile.occupants, 1);
  assert.equal(profile.outdoorF, 80);
  assert.equal(profile.indoorStartF, 30);
  assert.equal(profile.windMph, 0);
  assert.equal(profile.batteryWh, 20000);
  assert.equal(profile.heatingType, engine.DEFAULT_PROFILE.heatingType);
  assert.equal(profile.pipeLocation, engine.DEFAULT_PROFILE.pipeLocation);
  assert.equal(profile.medicalDevice, "none");
  assert.equal(profile.phoneCount, 20);
});
