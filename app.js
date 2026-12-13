(function runColdSnapPlan() {
  "use strict";

  const engine = window.ColdSnapEngine;
  if (!engine) {
    throw new Error("ColdSnap engine did not load.");
  }

  const STORAGE_KEY = "coldsnap-plan-state-v1";
  const THEME_KEY = "coldsnap-plan-theme";
  const form = document.getElementById("profileForm");
  const riskPanel = document.querySelector(".risk-panel");
  const scoreValue = document.getElementById("scoreValue");
  const scoreLevel = document.getElementById("scoreLevel");
  const scoreFactors = document.getElementById("scoreFactors");
  const indoor24Value = document.getElementById("indoor24Value");
  const thermalTau = document.getElementById("thermalTau");
  const pipeCountdownValue = document.getElementById("pipeCountdownValue");
  const pipeDetail = document.getElementById("pipeDetail");
  const batteryAutonomyValue = document.getElementById("batteryAutonomyValue");
  const batteryDetail = document.getElementById("batteryDetail");
  const windChillValue = document.getElementById("windChillValue");
  const frostbiteZone = document.getElementById("frostbiteZone");
  const thermalChart = document.getElementById("thermalChart");
  const batteryChart = document.getElementById("batteryChart");
  const thermalNarrative = document.getElementById("thermalNarrative");
  const batteryNarrative = document.getElementById("batteryNarrative");
  const decisionList = document.getElementById("decisionList");
  const checklistColumns = document.getElementById("checklistColumns");
  const checklistProgress = document.getElementById("checklistProgress");
  const printCardBody = document.getElementById("printCardBody");
  const dataStatus = document.getElementById("dataStatus");
  const exportButton = document.getElementById("exportButton");
  const importButton = document.getElementById("importButton");
  const importFile = document.getElementById("importFile");
  const bookmarkButton = document.getElementById("bookmarkButton");
  const printButton = document.getElementById("printButton");
  const resetButton = document.getElementById("resetButton");
  const themeToggle = document.getElementById("themeToggle");

  let completed = {};
  let latest = null;

  function escapeHtml(value) {
    return String(value).replace(/[&<>"]/g, (character) => {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        "\"": "&quot;"
      }[character];
    });
  }

  function round1(value) {
    return Math.round(value * 10) / 10;
  }

  function formatNumber(value, digits) {
    if (!Number.isFinite(value)) {
      return "not limited";
    }
    return Number(value).toFixed(digits).replace(/\.0+$/, "").replace(/(\.\d*?)0+$/, "$1");
  }

  function formatHours(hours) {
    if (!Number.isFinite(hours)) {
      return "Beyond 72 h";
    }
    if (hours <= 0) {
      return "Now";
    }
    if (hours < 1) {
      return Math.max(1, Math.ceil(hours * 60)) + " min";
    }
    if (hours < 10) {
      return formatNumber(round1(hours), 1) + " h";
    }
    return Math.round(hours) + " h";
  }

  function formatTemperature(value) {
    return formatNumber(round1(value), 1);
  }

  function formatAutonomy(hours, loadWhPerDay) {
    if (loadWhPerDay <= 0) {
      return "No load";
    }
    if (hours <= 0) {
      return "0 h";
    }
    return formatHours(hours);
  }

  function setText(node, value) {
    node.textContent = String(value);
  }

  function numericKeys() {
    return Object.keys(engine.DEFAULT_PROFILE).filter((key) => typeof engine.DEFAULT_PROFILE[key] === "number");
  }

  function readProfileFromForm() {
    const numeric = new Set(numericKeys());
    const booleanKeys = new Set(Object.keys(engine.DEFAULT_PROFILE).filter((key) => typeof engine.DEFAULT_PROFILE[key] === "boolean"));
    const profile = {};
    Object.keys(engine.DEFAULT_PROFILE).forEach((key) => {
      const control = form.elements[key];
      if (!control) {
        return;
      }
      if (booleanKeys.has(key)) {
        profile[key] = control.checked === true;
      } else if (numeric.has(key)) {
        profile[key] = control.value === "" ? NaN : Number(control.value);
      } else {
        profile[key] = control.value;
      }
    });
    return engine.normalizeProfile(profile);
  }

  function writeProfileToForm(profileInput) {
    const profile = engine.normalizeProfile(profileInput);
    Object.keys(profile).forEach((key) => {
      const control = form.elements[key];
      if (!control) {
        return;
      }
      if (typeof profile[key] === "boolean") {
        control.checked = profile[key];
      } else {
        control.value = String(profile[key]);
      }
    });
  }

  function storageAvailable() {
    try {
      const key = "coldsnap-storage-test";
      window.localStorage.setItem(key, "1");
      window.localStorage.removeItem(key);
      return true;
    } catch (error) {
      return false;
    }
  }

  const canStore = storageAvailable();

  function saveState(state) {
    if (canStore) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch (error) {
        setText(dataStatus, "Local storage is full or unavailable. Export JSON to keep a copy.");
      }
    }
    try {
      const bookmark = engine.bookmarkFromState(state);
      if (window.location.hash !== bookmark) {
        window.history.replaceState(null, "", bookmark);
      }
    } catch (error) {
      setText(dataStatus, "The bookmark hash could not be updated in this browser.");
    }
  }

  function readStoredState() {
    if (!canStore) {
      return null;
    }
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return null;
      }
      return engine.normalizeState(JSON.parse(raw));
    } catch (error) {
      return null;
    }
  }

  function restoreInitialState() {
    let restored = null;
    let notice = "";
    if (window.location.hash && window.location.hash !== "#") {
      try {
        restored = engine.stateFromBookmarkHash(window.location.hash);
      } catch (error) {
        notice = "The bookmark could not be restored. A locally saved plan was used when available.";
      }
    }
    if (!restored) {
      restored = readStoredState();
    }
    if (restored) {
      writeProfileToForm(restored.profile);
      completed = restored.completed;
    } else {
      writeProfileToForm(engine.DEFAULT_PROFILE);
      completed = {};
    }
    return notice;
  }

  function updateOptionalVisibility(profile) {
    const showCpap = profile.medicalDevice === "cpap" || profile.medicalDevice === "both";
    const showOxygen = profile.medicalDevice === "oxygen" || profile.medicalDevice === "both";
    const visibility = {
      cpapWattsField: showCpap,
      cpapHoursField: showCpap,
      oxygenWattsField: showOxygen,
      oxygenHoursField: showOxygen,
      radioPowerFields: profile.radio
    };
    Object.entries(visibility).forEach(([id, visible]) => {
      const node = document.getElementById(id);
      if (node) {
        node.hidden = !visible;
      }
    });
  }

  function renderScore(triage) {
    riskPanel.dataset.level = triage.level;
    setText(scoreValue, triage.score);
    setText(scoreLevel, triage.levelLabel + (triage.evacuationTrigger ? ". Relocation trigger is active." : ". Relocation trigger is not active."));
    if (triage.factors.length === 0) {
      scoreFactors.innerHTML = "<li>No added risk factors in this simplified score.</li>";
      return;
    }
    scoreFactors.innerHTML = triage.factors.map((factor) => {
      return "<li>" + escapeHtml(factor.points + " points. " + factor.label) + "</li>";
    }).join("");
  }

  function renderMetrics(profile, thermal, pipe, battery, triage) {
    setText(indoor24Value, formatTemperature(thermal.temperatureAt24F));
    setText(thermalTau, "Time constant " + formatNumber(round1(thermal.tauHours), 1) + " h from " + engine.INSULATION_TIERS[profile.insulationTier].label);
    setText(pipeCountdownValue, Number.isFinite(pipe.hoursToFreezing) ? formatHours(pipe.hoursToFreezing) : "Not in 72 h");
    setText(pipeDetail, pipe.pipeLocationLabel + ". " + engine.PIPE_VULNERABILITIES[profile.pipeVulnerability].label + " vulnerability.");
    setText(batteryAutonomyValue, formatAutonomy(battery.medicalCommunicationsAutonomyHours, battery.criticalWhPerDay));
    setText(batteryDetail, battery.criticalWhPerDay > 0 ? formatNumber(round1(battery.criticalWhPerDay), 1) + " Wh per day critical load" : "No medical or communications load selected");
    setText(windChillValue, formatTemperature(triage.windChillF));
    setText(frostbiteZone, triage.frostbiteZone.label);
  }

  function svgPoint(x, y) {
    return x.toFixed(1) + "," + y.toFixed(1);
  }

  function renderThermalChart(thermal) {
    const width = 720;
    const height = 310;
    const margin = { top: 26, right: 28, bottom: 45, left: 58 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;
    const temperatures = thermal.series.map((point) => point.temperatureF).concat([32, 50, thermal.outdoorF, thermal.indoorStartF]);
    let minTemp = Math.min.apply(null, temperatures) - 4;
    let maxTemp = Math.max.apply(null, temperatures) + 4;
    if (maxTemp - minTemp < 10) {
      maxTemp += 5;
      minTemp -= 5;
    }
    const x = (hour) => margin.left + (hour / 72) * innerWidth;
    const y = (temp) => margin.top + ((maxTemp - temp) / (maxTemp - minTemp)) * innerHeight;
    const points = thermal.series.map((point) => svgPoint(x(point.hour), y(point.temperatureF))).join(" ");
    const xTicks = [0, 12, 24, 36, 48, 60, 72].map((hour) => {
      return "<g><line class=\"chart-grid\" x1=\"" + x(hour).toFixed(1) + "\" x2=\"" + x(hour).toFixed(1) + "\" y1=\"" + margin.top + "\" y2=\"" + (height - margin.bottom) + "\"/><text class=\"chart-text\" x=\"" + x(hour).toFixed(1) + "\" y=\"" + (height - 17) + "\" text-anchor=\"middle\">" + hour + " h</text></g>";
    }).join("");
    const yTicks = [];
    for (let index = 0; index <= 4; index += 1) {
      const temp = minTemp + ((maxTemp - minTemp) / 4) * index;
      yTicks.push("<g><line class=\"chart-grid\" x1=\"" + margin.left + "\" x2=\"" + (width - margin.right) + "\" y1=\"" + y(temp).toFixed(1) + "\" y2=\"" + y(temp).toFixed(1) + "\"/><text class=\"chart-text\" x=\"" + (margin.left - 10) + "\" y=\"" + (y(temp) + 4).toFixed(1) + "\" text-anchor=\"end\">" + Math.round(temp) + " F</text></g>");
    }
    const circles = thermal.series.filter((point) => point.hour % 12 === 0).map((point) => {
      return "<circle cx=\"" + x(point.hour).toFixed(1) + "\" cy=\"" + y(point.temperatureF).toFixed(1) + "\" r=\"4\" fill=\"var(--accent)\"/>";
    }).join("");
    const freezingY = y(32);
    const safetyY = y(50);
    thermalChart.innerHTML = "<svg viewBox=\"0 0 " + width + " " + height + "\" role=\"img\" aria-labelledby=\"thermalSvgTitle thermalSvgDesc\">" +
      "<title id=\"thermalSvgTitle\">Indoor temperature decay over 72 hours</title>" +
      "<desc id=\"thermalSvgDesc\">Line chart of the Newton cooling estimate. The line starts at " + formatTemperature(thermal.indoorStartF) + " degrees F and moves toward " + formatTemperature(thermal.outdoorF) + " degrees F.</desc>" +
      xTicks + yTicks.join("") +
      "<line class=\"chart-axis\" x1=\"" + margin.left + "\" x2=\"" + (width - margin.right) + "\" y1=\"" + (height - margin.bottom) + "\" y2=\"" + (height - margin.bottom) + "\"/>" +
      "<line class=\"chart-axis\" x1=\"" + margin.left + "\" x2=\"" + margin.left + "\" y1=\"" + margin.top + "\" y2=\"" + (height - margin.bottom) + "\"/>" +
      "<line class=\"chart-freeze\" x1=\"" + margin.left + "\" x2=\"" + (width - margin.right) + "\" y1=\"" + freezingY.toFixed(1) + "\" y2=\"" + freezingY.toFixed(1) + "\"/>" +
      "<text class=\"chart-label\" x=\"" + (width - margin.right - 2) + "\" y=\"" + (freezingY - 7).toFixed(1) + "\" text-anchor=\"end\">32 F / 0 C pipe freezing reference</text>" +
      "<line class=\"chart-safe\" x1=\"" + margin.left + "\" x2=\"" + (width - margin.right) + "\" y1=\"" + safetyY.toFixed(1) + "\" y2=\"" + safetyY.toFixed(1) + "\"/>" +
      "<text class=\"chart-label\" x=\"" + (width - margin.right - 2) + "\" y=\"" + (safetyY - 7).toFixed(1) + "\" text-anchor=\"end\">50 F relocation planning reference</text>" +
      "<polyline class=\"chart-line\" points=\"" + points + "\"/>" + circles +
      "<text class=\"chart-label\" x=\"" + margin.left + "\" y=\"18\">Modeled indoor temperature</text>" +
      "</svg>";
  }

  function renderBatteryChart(battery) {
    const width = 720;
    const height = 285;
    const margin = { top: 28, right: 28, bottom: 43, left: 58 };
    const innerWidth = width - margin.left - margin.right;
    const barAreaTop = 128;
    const barHeight = 28;
    const maxPercent = 100;
    const x = (hour) => margin.left + (hour / 72) * innerWidth;
    const hours = [0, 12, 24, 36, 48, 60, 72];
    const remainingAt = (hour) => {
      if (battery.batteryWh <= 0) {
        return 0;
      }
      const used = (battery.totalWhPerDay / 24) * hour;
      return Math.max(0, battery.batteryWh - used);
    };
    const bars = hours.map((hour, index) => {
      const remaining = remainingAt(hour);
      const percent = battery.batteryWh > 0 ? Math.max(0, Math.min(maxPercent, (remaining / battery.batteryWh) * 100)) : 0;
      const slot = innerWidth / hours.length;
      const barWidth = Math.min(54, slot * 0.58);
      const center = margin.left + slot * index + slot / 2;
      const fillHeight = (percent / 100) * 96;
      const className = percent <= 20 ? "chart-bar-critical" : percent <= 50 ? "chart-bar-low" : "chart-bar-remaining";
      return "<g>" +
        "<rect class=\"chart-bar-empty\" x=\"" + (center - barWidth / 2).toFixed(1) + "\" y=\"" + barAreaTop + "\" width=\"" + barWidth.toFixed(1) + "\" height=\"96\" rx=\"5\"/>" +
        "<rect class=\"" + className + "\" x=\"" + (center - barWidth / 2).toFixed(1) + "\" y=\"" + (barAreaTop + 96 - fillHeight).toFixed(1) + "\" width=\"" + barWidth.toFixed(1) + "\" height=\"" + fillHeight.toFixed(1) + "\" rx=\"5\"/>" +
        "<text class=\"chart-text\" x=\"" + center.toFixed(1) + "\" y=\"" + (barAreaTop + 121) + "\" text-anchor=\"middle\">" + hour + " h</text>" +
        "<text class=\"chart-label\" x=\"" + center.toFixed(1) + "\" y=\"" + (barAreaTop - 10) + "\" text-anchor=\"middle\">" + Math.round(percent) + "%</text>" +
        "</g>";
    }).join("");

    let usedX = margin.left;
    const loadSegments = battery.uses.length === 0 || battery.totalWhPerDay <= 0 ?
      "<rect class=\"chart-bar-empty\" x=\"" + margin.left + "\" y=\"42\" width=\"" + innerWidth + "\" height=\"24\" rx=\"6\"/>" :
      battery.uses.map((use) => {
        const segmentWidth = Math.max(1, (use.whPerDay / battery.totalWhPerDay) * innerWidth);
        const segment = "<rect class=\"" + (use.kind === "medical" ? "chart-bar-medical" : "chart-bar-comms") + "\" x=\"" + usedX.toFixed(1) + "\" y=\"42\" width=\"" + segmentWidth.toFixed(1) + "\" height=\"24\" rx=\"4\"><title>" + escapeHtml(use.label + " " + use.whPerDay + " Wh per day") + "</title></rect>";
        usedX += segmentWidth;
        return segment;
      }).join("");
    const legend = battery.uses.map((use, index) => {
      const legendX = margin.left + (index % 2) * 300;
      const legendY = 72 + Math.floor(index / 2) * 18;
      return "<g><rect class=\"" + (use.kind === "medical" ? "chart-bar-medical" : "chart-bar-comms") + "\" x=\"" + legendX + "\" y=\"" + legendY + "\" width=\"12\" height=\"12\" rx=\"2\"/><text class=\"chart-text\" x=\"" + (legendX + 18) + "\" y=\"" + (legendY + 11) + "\">" + escapeHtml(use.label + ", " + formatNumber(use.whPerDay, 1) + " Wh/day") + "</text></g>";
    }).join("");
    const autonomyX = Number.isFinite(battery.autonomyHours) ? x(Math.min(72, battery.autonomyHours)) : null;
    const autonomyMarker = autonomyX === null ? "" : "<line class=\"chart-freeze\" x1=\"" + autonomyX.toFixed(1) + "\" x2=\"" + autonomyX.toFixed(1) + "\" y1=\"116\" y2=\"230\"/><text class=\"chart-label\" x=\"" + Math.min(width - margin.right, autonomyX + 7).toFixed(1) + "\" y=\"117\">estimated empty</text>";

    batteryChart.innerHTML = "<svg viewBox=\"0 0 " + width + " " + height + "\" role=\"img\" aria-labelledby=\"batterySvgTitle batterySvgDesc\">" +
      "<title id=\"batterySvgTitle\">Battery depletion over 72 hours</title>" +
      "<desc id=\"batterySvgDesc\">Stacked bar of daily critical load and bars showing modeled battery percentage remaining every 12 hours.</desc>" +
      "<text class=\"chart-label\" x=\"" + margin.left + "\" y=\"24\">Daily critical load mix</text>" +
      loadSegments + legend +
      "<text class=\"chart-label\" x=\"" + margin.left + "\" y=\"118\">Battery remaining</text>" +
      bars + autonomyMarker +
      "<line class=\"chart-axis\" x1=\"" + margin.left + "\" x2=\"" + (width - margin.right) + "\" y1=\"232\" y2=\"232\"/>" +
      "</svg>";
  }

  function severityLabel(severity) {
    if (severity === "critical") {
      return "Critical";
    }
    if (severity === "caution") {
      return "Caution";
    }
    return "Information";
  }

  function renderDecisions(cards) {
    decisionList.innerHTML = cards.map((card) => {
      return "<li class=\"decision-item severity-" + escapeHtml(card.severity) + "\">" +
        "<span class=\"severity-label\">" + severityLabel(card.severity) + "</span>" +
        "<h4>" + escapeHtml(card.title) + "</h4>" +
        "<div class=\"decision-logic\"><span>If</span><p>" + escapeHtml(card.condition) + "</p><span>Then</span><p><strong>" + escapeHtml(card.action) + "</strong></p></div>" +
        "<p>" + escapeHtml(card.detail) + "</p>" +
        "</li>";
    }).join("");
  }

  function phaseTitle(phase) {
    if (phase === "before") {
      return "Before the freeze";
    }
    if (phase === "during") {
      return "During the outage or freeze";
    }
    return "After heat returns";
  }

  function dueLabel(item) {
    if (item.phase === "after") {
      return "After hour 72";
    }
    if (item.dueHour <= 0) {
      return "Start now";
    }
    return "By hour " + formatNumber(item.dueHour, 1);
  }

  function renderChecklist(items) {
    const phases = ["before", "during", "after"];
    checklistColumns.innerHTML = phases.map((phase) => {
      const phaseItems = items.filter((item) => item.phase === phase);
      const list = phaseItems.map((item) => {
        const checked = completed[item.id] === true ? " checked" : "";
        return "<label class=\"check-item priority-" + escapeHtml(item.priority) + "\">" +
          "<input type=\"checkbox\" data-check-id=\"" + escapeHtml(item.id) + "\"" + checked + ">" +
          "<span class=\"item-copy\">" +
          "<span class=\"item-title-line\"><span class=\"item-title\">" + escapeHtml(item.title) + "</span><span class=\"priority-pill\">" + escapeHtml(item.priority) + "</span></span>" +
          "<span class=\"item-detail\">" + escapeHtml(item.detail) + "</span>" +
          "<span class=\"item-time\">" + escapeHtml(dueLabel(item)) + "</span>" +
          "</span>" +
          "</label>";
      }).join("");
      return "<section class=\"phase-group\" aria-label=\"" + phaseTitle(phase) + "\"><h3>" + phaseTitle(phase) + "</h3><div class=\"check-list\">" + list + "</div></section>";
    }).join("");
  }

  function renderProgress(items) {
    const total = items.length;
    const done = items.filter((item) => completed[item.id] === true).length;
    setText(checklistProgress, done + " of " + total + " complete");
  }

  function printList(items) {
    return items.map((item) => {
      return "<li><span class=\"print-checkbox\" aria-hidden=\"true\"></span><span><strong>" + escapeHtml(item.title) + ".</strong> " + escapeHtml(item.detail) + "</span></li>";
    }).join("");
  }

  function renderPrintCard(profile, thermal, pipe, battery, triage, items) {
    const before = items.filter((item) => item.phase === "before" && item.priority === "high");
    const during = items.filter((item) => item.phase === "during" && item.priority === "high");
    const after = items.filter((item) => item.phase === "after").slice(0, 3);
    const occupants = profile.occupants + (profile.occupants === 1 ? " person" : " people");
    printCardBody.innerHTML =
      "<div class=\"print-summary-grid\">" +
      "<div class=\"print-summary-item\"><strong>Trigger score</strong><span>" + triage.score + "/100</span></div>" +
      "<div class=\"print-summary-item\"><strong>Indoor at 24 h</strong><span>" + formatTemperature(thermal.temperatureAt24F) + " F</span></div>" +
      "<div class=\"print-summary-item\"><strong>Pipe freeze</strong><span>" + escapeHtml(Number.isFinite(pipe.hoursToFreezing) ? formatHours(pipe.hoursToFreezing) : "Not in 72 h") + "</span></div>" +
      "<div class=\"print-summary-item\"><strong>Battery autonomy</strong><span>" + escapeHtml(formatAutonomy(battery.medicalCommunicationsAutonomyHours, battery.criticalWhPerDay)) + "</span></div>" +
      "</div>" +
      "<div class=\"print-columns\">" +
      "<div class=\"print-section\"><h3>Do first for " + escapeHtml(occupants) + "</h3><ul class=\"print-list\">" + printList(before) + "</ul></div>" +
      "<div class=\"print-section\"><h3>During the outage or freeze</h3><ul class=\"print-list\">" + printList(during) + "</ul></div>" +
      "</div>" +
      "<div class=\"print-section\"><h3>After heat returns</h3><ul class=\"print-list\">" + printList(after) + "</ul></div>" +
      "<p class=\"print-footer\"><strong>Emergency boundary.</strong> This card is an educational plan, not medical advice and not emergency dispatch. Call 911 for life-threatening symptoms, carbon-monoxide alarm activation, confusion, slurred speech, loss of coordination, chest pain, or severe breathing trouble. Never run a generator, grill, camp stove, or fuel-burning heater indoors.</p>";
  }

  function normalizedStateFor(profile, items) {
    return engine.normalizeState({ profile, completed }, items.map((item) => item.id));
  }

  function renderAll() {
    const profile = readProfileFromForm();
    const thermal = engine.thermalModel(profile);
    const pipe = engine.pipeFreezeCountdown(profile);
    const battery = engine.batteryBudget(profile);
    const triage = engine.triageAssessment(profile);
    const decisions = engine.safetyDecisions(profile);
    const items = engine.generateChecklist(profile);
    const state = normalizedStateFor(profile, items);
    completed = state.completed;
    latest = { profile, thermal, pipe, battery, triage, decisions, items, state };

    updateOptionalVisibility(profile);
    renderScore(triage);
    renderMetrics(profile, thermal, pipe, battery, triage);
    renderThermalChart(thermal);
    renderBatteryChart(battery);
    renderDecisions(decisions);
    renderChecklist(items);
    renderProgress(items);
    renderPrintCard(profile, thermal, pipe, battery, triage, items);
    setText(thermalNarrative, "At 24 h the estimate is " + formatTemperature(thermal.temperatureAt24F) + " F. At 72 h it is " + formatTemperature(thermal.temperatureAt72F) + " F, assuming primary heat stops at hour zero.");
    if (battery.criticalWhPerDay > 0) {
      setText(batteryNarrative, "Critical loads use " + formatNumber(round1(battery.criticalWhPerDay), 1) + " Wh per day. The editable estimate lasts " + formatAutonomy(battery.medicalCommunicationsAutonomyHours, battery.criticalWhPerDay) + ".");
    } else {
      setText(batteryNarrative, "No medical or communications load is selected. Add devices to calculate autonomy.");
    }
    saveState(state);
  }

  function persistChecklistOnly() {
    if (!latest) {
      return;
    }
    const state = normalizedStateFor(latest.profile, latest.items);
    completed = state.completed;
    latest.state = state;
    renderProgress(latest.items);
    renderPrintCard(latest.profile, latest.thermal, latest.pipe, latest.battery, latest.triage, latest.items);
    saveState(state);
  }

  function applyTheme(theme) {
    const value = theme === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = value;
    themeToggle.setAttribute("aria-pressed", value === "dark" ? "true" : "false");
    themeToggle.textContent = value === "dark" ? "Light theme" : "Dark theme";
  }

  function initialTheme() {
    let stored = null;
    try {
      stored = window.localStorage.getItem(THEME_KEY);
    } catch (error) {
      stored = null;
    }
    if (stored === "dark" || stored === "light") {
      return stored;
    }
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  themeToggle.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    applyTheme(next);
    try {
      window.localStorage.setItem(THEME_KEY, next);
    } catch (error) {
      setText(dataStatus, "Theme preference could not be saved.");
    }
  });

  form.addEventListener("input", renderAll);
  form.addEventListener("change", renderAll);

  checklistColumns.addEventListener("change", (event) => {
    const control = event.target.closest("input[data-check-id]");
    if (!control) {
      return;
    }
    if (control.checked) {
      completed[control.dataset.checkId] = true;
    } else {
      delete completed[control.dataset.checkId];
    }
    persistChecklistOnly();
    setText(dataStatus, "Checklist progress saved locally.");
  });

  exportButton.addEventListener("click", () => {
    if (!latest) {
      return;
    }
    const blob = new Blob([engine.exportState(latest.state)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "coldsnap-plan.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setText(dataStatus, "JSON export downloaded.");
  });

  importButton.addEventListener("click", () => {
    importFile.click();
  });

  importFile.addEventListener("change", () => {
    const file = importFile.files && importFile.files[0];
    if (!file) {
      return;
    }
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      try {
        const restored = engine.parseExportedState(String(reader.result));
        writeProfileToForm(restored.profile);
        completed = restored.completed;
        renderAll();
        setText(dataStatus, "Imported " + file.name + " successfully.");
      } catch (error) {
        setText(dataStatus, error.message);
      } finally {
        importFile.value = "";
      }
    });
    reader.addEventListener("error", () => {
      setText(dataStatus, "The selected file could not be read.");
      importFile.value = "";
    });
    reader.readAsText(file);
  });

  bookmarkButton.addEventListener("click", async () => {
    if (!latest) {
      return;
    }
    const bookmark = window.location.origin === "null" || window.location.href.startsWith("file:") ? window.location.href.split("#")[0] + engine.bookmarkFromState(latest.state) : window.location.href;
    try {
      await navigator.clipboard.writeText(bookmark);
      setText(dataStatus, "Bookmark link copied. It contains the household answers.");
    } catch (error) {
      setText(dataStatus, "The current bookmark is in the address bar. Copy it there if clipboard access is unavailable.");
    }
  });

  printButton.addEventListener("click", () => {
    window.print();
  });

  resetButton.addEventListener("click", () => {
    const confirmed = window.confirm("Reset the planner and clear the saved checklist on this browser?");
    if (!confirmed) {
      return;
    }
    completed = {};
    writeProfileToForm(engine.DEFAULT_PROFILE);
    if (canStore) {
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch (error) {
        setText(dataStatus, "Saved local state could not be removed.");
      }
    }
    renderAll();
    setText(dataStatus, "Planner reset.");
  });

  applyTheme(initialTheme());
  const initialNotice = restoreInitialState();
  renderAll();
  if (initialNotice) {
    setText(dataStatus, initialNotice);
  } else if (!canStore) {
    setText(dataStatus, "Local storage is unavailable. Use JSON export for durable saves.");
  }
})();
