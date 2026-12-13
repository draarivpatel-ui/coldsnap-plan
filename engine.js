(function attachColdSnapEngine(root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.ColdSnapEngine = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function buildColdSnapEngine() {
  "use strict";

  const VERSION = 1;
  const BOOKMARK_PREFIX = "cs1";
  const EXPORT_FORMAT = "coldsnap-plan-state";
  const digestCache = new Map();

  const HEATING_TYPES = Object.freeze({
    "heat-pump": "Electric heat pump",
    "gas-furnace": "Gas furnace",
    "space-heater": "Electric space heater"
  });

  const BACKUP_HEAT = Object.freeze({
    none: "No backup heat",
    fireplace: "Wood fireplace",
    generator: "Portable generator"
  });

  const INSULATION_TIERS = Object.freeze({
    poor: { rValue: 9, label: "Low insulation, about R-9" },
    average: { rValue: 19, label: "Typical insulation, about R-19" },
    good: { rValue: 30, label: "High insulation, about R-30" }
  });

  const PIPE_LOCATIONS = Object.freeze({
    "interior-wall": { label: "Interior wall", startDropF: 3, targetBonusF: 8, tauFactor: 0.95 },
    "exterior-wall": { label: "Exterior wall", startDropF: 8, targetBonusF: 3, tauFactor: 0.62 },
    "uninsulated-crawlspace": { label: "Uninsulated crawl space", startDropF: 13, targetBonusF: 0, tauFactor: 0.4 }
  });

  const PIPE_VULNERABILITIES = Object.freeze({
    low: { label: "Low", tauMultiplier: 1.18, extraDropF: 0 },
    moderate: { label: "Moderate", tauMultiplier: 1, extraDropF: 3 },
    high: { label: "High", tauMultiplier: 0.72, extraDropF: 6 }
  });

  const MEDICAL_DEVICES = Object.freeze({
    none: "No powered medical device",
    cpap: "CPAP",
    oxygen: "Oxygen concentrator",
    both: "CPAP and oxygen concentrator"
  });

  const WATER_SUPPLIES = Object.freeze({
    municipal: "Municipal water",
    well: "Electric well pump",
    bottled: "Mostly stored or bottled water"
  });

  const TRANSPORTATION = Object.freeze({
    reliable: "Reliable transport",
    limited: "Limited transport",
    none: "No reliable transport"
  });

  const DEFAULT_PROFILE = Object.freeze({
    occupants: 3,
    infants: false,
    elderly: false,
    heatingType: "heat-pump",
    backupHeat: "none",
    pipeLocation: "interior-wall",
    pipeVulnerability: "moderate",
    insulationTier: "average",
    outdoorF: 20,
    indoorStartF: 68,
    windMph: 10,
    batteryWh: 0,
    medicalDevice: "none",
    cpapWatts: 35,
    cpapHoursPerDay: 8,
    oxygenWatts: 120,
    oxygenHoursPerDay: 24,
    phoneCount: 1,
    phoneWhPerCharge: 12,
    radio: false,
    radioWatts: 4,
    radioHoursPerDay: 2,
    refrigeratedMeds: false,
    waterSupply: "municipal",
    pets: false,
    transportation: "reliable"
  });

  const NUMBER_RULES = Object.freeze({
    occupants: { min: 1, max: 20, integer: true },
    outdoorF: { min: -60, max: 80 },
    indoorStartF: { min: 30, max: 90 },
    windMph: { min: 0, max: 150 },
    batteryWh: { min: 0, max: 20000 },
    cpapWatts: { min: 0, max: 300 },
    cpapHoursPerDay: { min: 0, max: 24 },
    oxygenWatts: { min: 0, max: 1000 },
    oxygenHoursPerDay: { min: 0, max: 24 },
    phoneCount: { min: 0, max: 20, integer: true },
    phoneWhPerCharge: { min: 1, max: 40 },
    radioWatts: { min: 0, max: 50 },
    radioHoursPerDay: { min: 0, max: 24 }
  });

  function finiteNumber(value, fallback) {
    const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
    return typeof n === "number" && Number.isFinite(n) ? n : fallback;
  }

  function clampNumber(key, value) {
    const rule = NUMBER_RULES[key];
    let n = finiteNumber(value, DEFAULT_PROFILE[key]);
    n = Math.min(rule.max, Math.max(rule.min, n));
    if (rule.integer) {
      n = Math.round(n);
    }
    return n;
  }

  function enumValue(value, allowed, fallback) {
    return Object.prototype.hasOwnProperty.call(allowed, value) ? value : fallback;
  }

  function boolValue(value) {
    return value === true || value === "true" || value === 1 || value === "1" || value === "on";
  }

  function normalizeProfile(input) {
    const source = input && typeof input === "object" ? input : {};
    return {
      occupants: clampNumber("occupants", source.occupants),
      infants: boolValue(source.infants),
      elderly: boolValue(source.elderly),
      heatingType: enumValue(source.heatingType, HEATING_TYPES, DEFAULT_PROFILE.heatingType),
      backupHeat: enumValue(source.backupHeat, BACKUP_HEAT, DEFAULT_PROFILE.backupHeat),
      pipeLocation: enumValue(source.pipeLocation, PIPE_LOCATIONS, DEFAULT_PROFILE.pipeLocation),
      pipeVulnerability: enumValue(source.pipeVulnerability, PIPE_VULNERABILITIES, DEFAULT_PROFILE.pipeVulnerability),
      insulationTier: enumValue(source.insulationTier, INSULATION_TIERS, DEFAULT_PROFILE.insulationTier),
      outdoorF: clampNumber("outdoorF", source.outdoorF),
      indoorStartF: clampNumber("indoorStartF", source.indoorStartF),
      windMph: clampNumber("windMph", source.windMph),
      batteryWh: clampNumber("batteryWh", source.batteryWh),
      medicalDevice: enumValue(source.medicalDevice, MEDICAL_DEVICES, DEFAULT_PROFILE.medicalDevice),
      cpapWatts: clampNumber("cpapWatts", source.cpapWatts),
      cpapHoursPerDay: clampNumber("cpapHoursPerDay", source.cpapHoursPerDay),
      oxygenWatts: clampNumber("oxygenWatts", source.oxygenWatts),
      oxygenHoursPerDay: clampNumber("oxygenHoursPerDay", source.oxygenHoursPerDay),
      phoneCount: clampNumber("phoneCount", source.phoneCount),
      phoneWhPerCharge: clampNumber("phoneWhPerCharge", source.phoneWhPerCharge),
      radio: boolValue(source.radio),
      radioWatts: clampNumber("radioWatts", source.radioWatts),
      radioHoursPerDay: clampNumber("radioHoursPerDay", source.radioHoursPerDay),
      refrigeratedMeds: boolValue(source.refrigeratedMeds),
      waterSupply: enumValue(source.waterSupply, WATER_SUPPLIES, DEFAULT_PROFILE.waterSupply),
      pets: boolValue(source.pets),
      transportation: enumValue(source.transportation, TRANSPORTATION, DEFAULT_PROFILE.transportation)
    };
  }

  function stableStringify(value) {
    if (value === null || typeof value === "number" || typeof value === "boolean" || typeof value === "string") {
      return JSON.stringify(value);
    }
    if (Array.isArray(value)) {
      return "[" + value.map(stableStringify).join(",") + "]";
    }
    if (value && typeof value === "object") {
      return "{" + Object.keys(value).sort().map((key) => {
        return JSON.stringify(key) + ":" + stableStringify(value[key]);
      }).join(",") + "}";
    }
    return "null";
  }

  function normalizeState(input, allowedChecklistIds) {
    const source = input && typeof input === "object" ? input : {};
    const allowed = Array.isArray(allowedChecklistIds) ? new Set(allowedChecklistIds) : null;
    const completedSource = source.completed && typeof source.completed === "object" ? source.completed : {};
    const completed = {};
    Object.keys(completedSource).sort().forEach((id) => {
      if ((allowed === null || allowed.has(id)) && completedSource[id] === true) {
        completed[id] = true;
      }
    });
    return {
      version: VERSION,
      profile: normalizeProfile(source.profile),
      completed
    };
  }

  function fnv1aHex(text) {
    let hash = 0x811c9dc5;
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash.toString(16).padStart(8, "0");
  }

  function cachedDigest(canonical) {
    if (digestCache.has(canonical)) {
      return digestCache.get(canonical);
    }
    const digest = fnv1aHex(canonical);
    if (digestCache.size >= 200) {
      const oldest = digestCache.keys().next().value;
      digestCache.delete(oldest);
    }
    digestCache.set(canonical, digest);
    return digest;
  }

  function base64UrlEncode(text) {
    if (typeof Buffer !== "undefined") {
      return Buffer.from(text, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
    }
    const bytes = new TextEncoder().encode(text);
    let binary = "";
    for (let index = 0; index < bytes.length; index += 1) {
      binary += String.fromCharCode(bytes[index]);
    }
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  function base64UrlDecode(encoded) {
    const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    if (typeof Buffer !== "undefined") {
      return Buffer.from(padded, "base64").toString("utf8");
    }
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return new TextDecoder().decode(bytes);
  }

  function encodeState(input) {
    const state = normalizeState(input);
    const canonical = stableStringify(state);
    return BOOKMARK_PREFIX + "." + base64UrlEncode(canonical) + "." + cachedDigest(canonical);
  }

  function decodeState(encoded) {
    if (typeof encoded !== "string" || encoded.trim() === "") {
      throw new Error("The bookmark is empty.");
    }
    const parts = encoded.trim().split(".");
    if (parts.length !== 3 || parts[0] !== BOOKMARK_PREFIX) {
      throw new Error("The bookmark format is not recognized.");
    }
    let canonical;
    try {
      canonical = base64UrlDecode(parts[1]);
    } catch (error) {
      throw new Error("The bookmark payload could not be decoded.");
    }
    if (cachedDigest(canonical) !== parts[2]) {
      throw new Error("The bookmark checksum does not match.");
    }
    let parsed;
    try {
      parsed = JSON.parse(canonical);
    } catch (error) {
      throw new Error("The bookmark payload is not valid JSON.");
    }
    const state = normalizeState(parsed);
    if (stableStringify(state) !== canonical) {
      throw new Error("The bookmark is not in canonical form.");
    }
    return state;
  }

  function bookmarkFromState(input) {
    return "#plan=" + encodeState(input);
  }

  function stateFromBookmarkHash(hash) {
    if (typeof hash !== "string" || hash === "" || hash === "#") {
      return null;
    }
    let value = hash.startsWith("#") ? hash.slice(1) : hash;
    if (value.startsWith("plan=")) {
      value = value.slice(5);
    }
    return decodeState(value);
  }

  function exportState(input) {
    return JSON.stringify({
      format: EXPORT_FORMAT,
      version: VERSION,
      state: normalizeState(input)
    }, null, 2) + "\n";
  }

  function parseExportedState(payload) {
    let parsed = payload;
    if (typeof payload === "string") {
      try {
        parsed = JSON.parse(payload);
      } catch (error) {
        throw new Error("The imported file is not valid JSON.");
      }
    }
    if (!parsed || parsed.format !== EXPORT_FORMAT || parsed.version !== VERSION || !parsed.state) {
      throw new Error("The imported file is not a ColdSnap Plan export.");
    }
    return normalizeState(parsed.state);
  }

  function round1(value) {
    if (!Number.isFinite(value)) {
      return value;
    }
    return Math.round(value * 10) / 10;
  }

  function temperatureDecay(outdoorF, startF, elapsedHours, tauHours) {
    return outdoorF + (startF - outdoorF) * Math.exp(-elapsedHours / tauHours);
  }

  function decayTimeTo(startF, ambientF, tauHours, thresholdF) {
    if (!Number.isFinite(tauHours) || tauHours <= 0) {
      return Infinity;
    }
    if (startF === thresholdF) {
      return 0;
    }
    if (startF === ambientF) {
      return Infinity;
    }
    const ratio = (thresholdF - ambientF) / (startF - ambientF);
    if (ratio <= 0) {
      return Infinity;
    }
    const hours = -tauHours * Math.log(ratio);
    return hours >= 0 && Number.isFinite(hours) ? hours : Infinity;
  }

  function thermalModel(profileInput) {
    const profile = normalizeProfile(profileInput);
    const insulation = INSULATION_TIERS[profile.insulationTier];
    const tauHours = insulation.rValue * 0.85;
    const series = [];
    for (let hour = 0; hour <= 72; hour += 3) {
      series.push({
        hour,
        temperatureF: round1(temperatureDecay(profile.outdoorF, profile.indoorStartF, hour, tauHours))
      });
    }
    const thresholds = {};
    [32, 40, 45, 50, 55, 60].forEach((threshold) => {
      thresholds[String(threshold)] = profile.indoorStartF <= threshold ? 0 : decayTimeTo(profile.indoorStartF, profile.outdoorF, tauHours, threshold);
    });
    return {
      outdoorF: profile.outdoorF,
      indoorStartF: profile.indoorStartF,
      insulationTier: profile.insulationTier,
      rValue: insulation.rValue,
      tauHours,
      series,
      thresholds,
      temperatureAt24F: temperatureDecay(profile.outdoorF, profile.indoorStartF, 24, tauHours),
      temperatureAt72F: temperatureDecay(profile.outdoorF, profile.indoorStartF, 72, tauHours),
      formula: "T(t) = T_out + (T_0 - T_out) * exp(-t/tau)"
    };
  }

  function pipeFreezeCountdown(profileInput) {
    const profile = normalizeProfile(profileInput);
    const thermal = thermalModel(profile);
    const location = PIPE_LOCATIONS[profile.pipeLocation];
    const vulnerability = PIPE_VULNERABILITIES[profile.pipeVulnerability];
    const startDropF = location.startDropF + vulnerability.extraDropF;
    const pipeStartF = Math.max(profile.outdoorF, profile.indoorStartF - startDropF);
    const pipeTargetF = profile.outdoorF + location.targetBonusF;
    const tauHours = thermal.tauHours * location.tauFactor * vulnerability.tauMultiplier;
    const hoursToFreezing = pipeStartF <= 32 ? 0 : decayTimeTo(pipeStartF, pipeTargetF, tauHours, 32);
    return {
      pipeLocation: profile.pipeLocation,
      pipeLocationLabel: location.label,
      pipeVulnerability: profile.pipeVulnerability,
      pipeStartF,
      pipeTargetF,
      tauHours,
      hoursToFreezing,
      freezesWithin72Hours: Number.isFinite(hoursToFreezing) && hoursToFreezing <= 72,
      temperatureAt24F: temperatureDecay(pipeTargetF, pipeStartF, 24, tauHours),
      temperatureAt72F: temperatureDecay(pipeTargetF, pipeStartF, 72, tauHours)
    };
  }

  function windChill(tempF, windMph) {
    const applies = tempF <= 50 && windMph > 3;
    if (!applies) {
      return { temperatureF: round1(tempF), applies: false };
    }
    const windPower = Math.pow(windMph, 0.16);
    const value = 35.74 + 0.6215 * tempF - 35.75 * windPower + 0.4275 * tempF * windPower;
    return { temperatureF: round1(value), applies: true };
  }

  function frostbiteZone(windChillF) {
    if (windChillF >= 20) {
      return {
        level: "low",
        minutes: null,
        label: "Low exposure risk",
        guidance: "Use normal winter clothing and keep skin dry."
      };
    }
    if (windChillF >= 0) {
      return {
        level: "caution",
        minutes: 60,
        label: "Caution zone",
        guidance: "Limit prolonged exposure and cover fingers, ears, nose, and toes."
      };
    }
    if (windChillF >= -19) {
      return {
        level: "high",
        minutes: 30,
        label: "High frostbite concern",
        guidance: "Frostbite can become a concern in about 30 minutes in this planning zone."
      };
    }
    if (windChillF >= -39) {
      return {
        level: "severe",
        minutes: 10,
        label: "Severe frostbite concern",
        guidance: "Frostbite can become a concern in about 10 minutes in this planning zone."
      };
    }
    return {
      level: "extreme",
      minutes: 5,
      label: "Extreme frostbite concern",
      guidance: "Frostbite can become a concern in about 5 minutes in this planning zone."
    };
  }

  function useWh(key, label, kind, whPerDay) {
    return {
      key,
      label,
      kind,
      whPerDay: round1(Math.max(0, whPerDay))
    };
  }

  function batteryBudget(profileInput) {
    const profile = normalizeProfile(profileInput);
    const uses = [];
    if (profile.medicalDevice === "cpap" || profile.medicalDevice === "both") {
      uses.push(useWh("cpap", "CPAP", "medical", profile.cpapWatts * profile.cpapHoursPerDay));
    }
    if (profile.medicalDevice === "oxygen" || profile.medicalDevice === "both") {
      uses.push(useWh("oxygen", "Oxygen concentrator", "medical", profile.oxygenWatts * profile.oxygenHoursPerDay));
    }
    if (profile.phoneCount > 0) {
      uses.push(useWh("phones", "Phones", "communications", profile.phoneCount * profile.phoneWhPerCharge));
    }
    if (profile.radio) {
      uses.push(useWh("radio", "Emergency radio", "communications", profile.radioWatts * profile.radioHoursPerDay));
    }
    const totalWhPerDay = round1(uses.reduce((sum, item) => sum + item.whPerDay, 0));
    const medicalWhPerDay = round1(uses.filter((item) => item.kind === "medical").reduce((sum, item) => sum + item.whPerDay, 0));
    const communicationWhPerDay = round1(uses.filter((item) => item.kind === "communications").reduce((sum, item) => sum + item.whPerDay, 0));
    const criticalWhPerDay = round1(medicalWhPerDay + communicationWhPerDay);
    const averageW = round1(totalWhPerDay / 24);
    const autonomyHours = totalWhPerDay > 0 ? (profile.batteryWh * 24) / totalWhPerDay : Infinity;
    const medicalCommunicationsAutonomyHours = criticalWhPerDay > 0 ? (profile.batteryWh * 24) / criticalWhPerDay : Infinity;
    const depletionSeries = [];
    for (let hour = 0; hour <= 72; hour += 3) {
      const used = totalWhPerDay === 0 ? 0 : (totalWhPerDay / 24) * hour;
      depletionSeries.push({
        hour,
        remainingWh: round1(Math.max(0, profile.batteryWh - used))
      });
    }
    const segments = uses.map((item) => {
      return Object.assign({}, item, {
        share: totalWhPerDay > 0 ? item.whPerDay / totalWhPerDay : 0
      });
    });
    return {
      batteryWh: profile.batteryWh,
      uses: segments,
      totalWhPerDay,
      medicalWhPerDay,
      communicationWhPerDay,
      criticalWhPerDay,
      averageW,
      autonomyHours,
      medicalCommunicationsAutonomyHours,
      depletionSeries
    };
  }

  function addFactor(factors, points, label) {
    if (points > 0) {
      factors.push({ points, label });
    }
  }

  function triageAssessment(profileInput) {
    const profile = normalizeProfile(profileInput);
    const thermal = thermalModel(profile);
    const pipe = pipeFreezeCountdown(profile);
    const battery = batteryBudget(profile);
    const chill = windChill(profile.outdoorF, profile.windMph);
    const zone = frostbiteZone(chill.temperatureF);
    const factors = [];
    const temp24 = thermal.temperatureAt24F;

    if (temp24 < 40) {
      addFactor(factors, 34, "Modeled indoor temperature falls below 40 F within 24 hours");
    } else if (temp24 < 45) {
      addFactor(factors, 28, "Modeled indoor temperature falls below 45 F within 24 hours");
    } else if (temp24 < 50) {
      addFactor(factors, 22, "Modeled indoor temperature falls below 50 F within 24 hours");
    } else if (temp24 < 55) {
      addFactor(factors, 15, "Modeled indoor temperature falls below 55 F within 24 hours");
    } else if (temp24 < 60) {
      addFactor(factors, 8, "Modeled indoor temperature falls below 60 F within 24 hours");
    }

    if (profile.medicalDevice !== "none") {
      if (battery.medicalCommunicationsAutonomyHours < 6) {
        addFactor(factors, 30, "Medical and communications battery autonomy is under 6 hours");
      } else if (battery.medicalCommunicationsAutonomyHours < 12) {
        addFactor(factors, 25, "Medical and communications battery autonomy is under 12 hours");
      } else if (battery.medicalCommunicationsAutonomyHours < 24) {
        addFactor(factors, 18, "Medical and communications battery autonomy is under 24 hours");
      } else if (battery.medicalCommunicationsAutonomyHours < 72) {
        addFactor(factors, 8, "Medical and communications battery autonomy is under 72 hours");
      }
    }

    if (profile.infants || profile.elderly) {
      addFactor(factors, 12, "Infant or older adult in the household");
    }
    if (profile.heatingType === "heat-pump") {
      addFactor(factors, 8, "Primary heat is fully electric");
    } else if (profile.heatingType === "gas-furnace") {
      addFactor(factors, 5, "Gas furnace blower and controls can still require power");
    } else if (profile.heatingType === "space-heater") {
      addFactor(factors, 7, "Space heating depends on power and needs strict clearance");
    }
    if (profile.backupHeat === "none") {
      addFactor(factors, 6, "No backup heat selected");
    } else if (profile.backupHeat === "generator") {
      addFactor(factors, 3, "Generator use requires outdoor carbon-monoxide controls");
    }

    if (Number.isFinite(pipe.hoursToFreezing)) {
      if (pipe.hoursToFreezing <= 12) {
        addFactor(factors, 12, "Pipe freeze countdown is 12 hours or less");
      } else if (pipe.hoursToFreezing <= 24) {
        addFactor(factors, 9, "Pipe freeze countdown is 24 hours or less");
      } else if (pipe.hoursToFreezing <= 48) {
        addFactor(factors, 6, "Pipe freeze countdown is 48 hours or less");
      } else if (pipe.hoursToFreezing <= 72) {
        addFactor(factors, 3, "Pipe freeze countdown is within 72 hours");
      }
    }

    if (profile.waterSupply === "well") {
      addFactor(factors, 5, "Well pump depends on electricity");
    }
    if (profile.refrigeratedMeds) {
      addFactor(factors, 7, "Refrigerated medication needs a power-outage plan");
    }
    if (profile.pets) {
      addFactor(factors, 2, "Pets add evacuation and supply needs");
    }
    if (profile.transportation === "limited") {
      addFactor(factors, 4, "Transport is limited");
    } else if (profile.transportation === "none") {
      addFactor(factors, 7, "No reliable transport is available");
    }
    if (zone.level === "severe") {
      addFactor(factors, 3, "Wind chill is in the severe frostbite planning zone");
    } else if (zone.level === "extreme") {
      addFactor(factors, 5, "Wind chill is in the extreme frostbite planning zone");
    }

    const rawScore = factors.reduce((sum, item) => sum + item.points, 0);
    const score = Math.min(100, rawScore);
    let level = "prepare";
    let levelLabel = "Prepare at home";
    if (score >= 75) {
      level = "urgent";
      levelLabel = "Urgent relocation planning";
    } else if (score >= 50) {
      level = "high";
      levelLabel = "Plan relocation";
    } else if (score >= 25) {
      level = "guarded";
      levelLabel = "Act today";
    }
    const evacuationTrigger = score >= 50 || temp24 < 45 || (profile.medicalDevice !== "none" && battery.medicalCommunicationsAutonomyHours < 12);
    return {
      score,
      level,
      levelLabel,
      evacuationTrigger,
      factors,
      temp24F: temp24,
      windChillF: chill.temperatureF,
      frostbiteZone: zone,
      note: "This is a transparent planning score, not an emergency dispatch or medical prediction."
    };
  }

  function safetyDecisions(profileInput) {
    const profile = normalizeProfile(profileInput);
    const thermal = thermalModel(profile);
    const pipe = pipeFreezeCountdown(profile);
    const battery = batteryBudget(profile);
    const triage = triageAssessment(profile);
    const cards = [];

    cards.push({
      id: "carbon-monoxide",
      severity: "critical",
      title: "Carbon-monoxide boundary",
      condition: "If any combustion device, generator, or carbon-monoxide alarm enters the plan",
      action: "Keep generators, grills, camp stoves, and fuel-burning heaters outside living spaces.",
      detail: "Use a portable generator outdoors only, at least 20 feet from doors, windows, and vents. Never heat with a gas oven. If a CO alarm sounds or someone has headache, dizziness, weakness, upset stomach, vomiting, chest pain, or confusion, leave immediately and call 911."
    });

    if (profile.medicalDevice !== "none") {
      const autonomy = battery.medicalCommunicationsAutonomyHours;
      cards.push({
        id: "medical-power",
        severity: autonomy < 12 ? "critical" : autonomy < 24 ? "caution" : "info",
        title: "Medical power reserve",
        condition: "If a powered medical device is in use",
        action: autonomy < 24 ? "Arrange a safer powered location before the battery is exhausted." : "Keep the power reserve charged and reserved for critical loads.",
        detail: "Use the device maker's power requirements first. The budget here is a planning estimate, and a clinician, pharmacist, device supplier, or utility medical baseline program may have additional instructions."
      });
    }

    cards.push({
      id: "hypothermia",
      severity: thermal.temperatureAt24F < 45 || ((profile.infants || profile.elderly) && thermal.temperatureAt24F < 50) ? "critical" : "caution",
      title: "Hypothermia watch",
      condition: "If the modeled home cools or anyone shows cold-stress warning signs",
      action: "Consolidate into the warmest interior room, layer dry clothing, block drafts, and relocate if the home cannot stay safely warm.",
      detail: "Call 911 for confusion, slurred speech, loss of coordination, very low energy, or uncontrolled shivering. Do not use this tool to judge symptoms."
    });

    cards.push({
      id: "pipe-freeze",
      severity: pipe.hoursToFreezing <= 24 ? "critical" : pipe.freezesWithin72Hours ? "caution" : "info",
      title: "Pipe freeze response",
      condition: "If the pipe countdown enters the 72-hour window or water flow changes",
      action: pipe.freezesWithin72Hours ? "Drip vulnerable faucets, open sink cabinets, and know the main shutoff before flow stops." : "Keep cabinets open during severe cold and watch exposed plumbing.",
      detail: "If a pipe freezes, shut off water to the affected line. Do not use an open flame. If a pipe bursts, close the main shutoff and follow local utility guidance."
    });

    cards.push({
      id: "wind-exposure",
      severity: triage.frostbiteZone.level === "extreme" || triage.frostbiteZone.level === "severe" ? "critical" : triage.frostbiteZone.level === "high" ? "caution" : "info",
      title: "Outdoor exposure limit",
      condition: "If anyone must go outside or travel during wind chill",
      action: "Treat the wind-chill zone as a limit on outdoor errands and evacuation travel.",
      detail: triage.frostbiteZone.guidance + " Wet clothing and exposed skin increase risk."
    });

    cards.push({
      id: "evacuation-trigger",
      severity: triage.evacuationTrigger ? "critical" : "info",
      title: "Warming-center trigger",
      condition: "If the trigger score, indoor temperature, or medical power reserve crosses the planning threshold",
      action: triage.evacuationTrigger ? "Plan a move to a warming center or another powered location before conditions worsen." : "Keep a warming-center option identified even if staying home is currently reasonable.",
      detail: "Leave only when travel itself is safe. If there is a life-threatening emergency, call 911 instead of waiting for a planning threshold."
    });

    return cards;
  }

  function generateChecklist(profileInput) {
    const profile = normalizeProfile(profileInput);
    const pipe = pipeFreezeCountdown(profile);
    const triage = triageAssessment(profile);
    const items = [];
    let sequence = 0;

    function add(id, phase, priority, title, detail, dueHour) {
      sequence += 1;
      items.push({ id, phase, priority, title, detail, dueHour, sequence });
    }

    add("charge-critical-power", "before", "high", "Charge critical power now", "Fully charge phones, backup batteries, power banks, flashlights, and the emergency radio. Turn on phone battery saver before the outage.", 0);
    add("test-co-alarm", "before", "high", "Test carbon-monoxide alarms", "Test every carbon-monoxide alarm and replace weak batteries. If there is no working alarm, treat fuel-burning backup heat as unsafe.", 0);
    add("locate-water-shutoff", "before", "high", "Locate the main water shutoff", "Find the main water shutoff, clear a path to it, and make sure the needed tool is beside it.", 0);
    add("build-go-bag", "before", "high", "Pack a winter go bag", "Pack medications, chargers, identification copies, warm layers, blankets, water, snacks, flashlights, and sanitation supplies in one grab-and-go bag.", 0);
    add("fill-water", "before", "medium", "Store drinking water", "Fill clean containers with drinking water. Do not rely on hot water or tap pressure during a power or utility outage.", 0);
    add("warm-room", "before", "medium", "Choose one warm room", "Pick one interior room, move blankets and sleeping gear there, close unused rooms, and prepare towels or draft blockers for doors and windows.", 0);
    add("identify-warming-center", "before", "high", "Identify a warming-center option", "Write down a warming center, friend, family member, shelter, or other powered location plus two routes and a backup contact.", 0);
    add("check-weather-exposure", "before", "medium", "Limit outdoor exposure", "Move errands early, cover skin, keep clothing dry, and avoid unnecessary driving during dangerous wind chill or ice.", 0);

    if (profile.medicalDevice !== "none") {
      add("medical-power-plan", "before", "high", "Write the medical power plan", "Record device watts, battery watt-hours, expected runtime, supplier contact, and the powered location to use if the battery cannot cover the outage.", 0);
      add("medical-battery-watch", "during", "high", "Check medical battery reserve", "Check the reserve at least every 4 hours. Relocate before the critical load can no longer be powered.", 4);
    }
    if (profile.refrigeratedMeds) {
      add("refrigerated-meds", "before", "high", "Prepare refrigerated medication storage", "Read the medication label, prepare a thermometer-equipped cooler if appropriate, and follow pharmacist or clinician instructions for temperature excursions.", 0);
    }
    if (profile.waterSupply === "well") {
      add("well-water-reserve", "before", "high", "Fill containers before well power is lost", "An electric well pump can stop during an outage. Fill clean containers and a bathtub or large vessel for non-drinking uses before the freeze.", 0);
    }
    if (pipe.freezesWithin72Hours) {
      add("drip-vulnerable-faucets", "before", pipe.hoursToFreezing <= 24 ? "high" : "medium", "Drip vulnerable faucets", "Start a small cold-water drip on vulnerable faucets and open sink cabinets so warm room air reaches the pipes.", Math.max(0, Math.min(12, pipe.hoursToFreezing - 6)));
    } else {
      add("open-sink-cabinets", "before", "medium", "Open sink cabinets during severe cold", "Open cabinets at exterior-wall sinks and keep garage or crawl-space doors closed during severe cold.", 0);
    }
    if (profile.heatingType === "gas-furnace") {
      add("gas-furnace-power", "before", "medium", "Confirm furnace power needs", "A gas furnace can still need electricity for its blower, controls, and safety switches. Never use a gas oven as a heat source.", 0);
    }
    if (profile.heatingType === "space-heater") {
      add("space-heater-clearance", "before", "high", "Clear space-heater zones", "Keep electric space heaters at least 3 feet from bedding, curtains, furniture, people, and pets. Plug them directly into a wall outlet and never leave one unattended.", 0);
    }
    if (profile.backupHeat === "generator") {
      add("generator-outdoor-only", "before", "high", "Stage the generator outdoors", "Place the generator outside, at least 20 feet from doors, windows, and vents, with exhaust pointed away. Never run it in a home, garage, basement, or crawl space.", 0);
    }
    if (profile.backupHeat === "fireplace") {
      add("fireplace-readiness", "before", "medium", "Prepare safe fireplace use", "Use only a fireplace that is already in safe working order, keep the area clear, use a screen, and never leave active fire unattended.", 0);
    }
    if (profile.transportation !== "reliable") {
      add("arrange-evacuation-ride", "before", "high", "Arrange evacuation transport early", "Because transport is limited or unavailable, arrange a ride and backup ride before conditions become dangerous.", 0);
    }
    if (profile.pets) {
      add("pet-go-kit", "before", "medium", "Pack pet supplies", "Pack pet food, water, medication, leash or carrier, warmth, sanitation supplies, and any vaccination or identification records needed by a shelter.", 0);
    }
    if (profile.infants || profile.elderly) {
      add("vulnerable-person-plan", "before", "high", "Set a vulnerable-person check-in", "Assign one person to check temperature, clothing, hydration, alertness, and medication schedules for the infant or older adult at least every 2 hours.", 0);
    }

    add("no-indoor-combustion", "during", "high", "Keep combustion outside", "Never use a grill, camp stove, generator, or gas oven for indoor heat. Leave and call 911 if a carbon-monoxide alarm sounds or symptoms appear.", 0);
    add("monitor-indoor-temperature", "during", "high", "Check indoor temperature every 2 hours", "Record the room temperature. If the living space approaches 50 F or anyone is struggling to stay warm, activate the relocation plan while travel is still safe.", 2);
    add("use-battery-budget", "during", "high", "Follow the battery budget", "Reserve power for medical equipment, phones, and the radio. Disconnect nonessential loads and keep screens dim.", 0);
    add("layer-and-zone", "during", "high", "Layer and zone the household", "Wear dry layers and hats, use blankets, close off unused rooms, and keep everyone in the selected warm room.", 0);
    add("watch-pipes", "during", "medium", "Watch pipes and water flow", "Check vulnerable faucets for flow, frost, bulging, or leaks. If flow stops, shut off the affected supply line and do not use an open flame.", 6);
    add("preserve-phone-battery", "during", "medium", "Preserve communications", "Keep phones warm, use low-power mode, send short messages instead of long calls, and store the radio in the warm room.", 0);
    add("check-people", "during", "high", "Check people every 2 hours", "Look for confusion, slurred speech, unusual drowsiness, loss of coordination, or uncontrolled shivering. Call 911 if these appear.", 2);
    if (triage.evacuationTrigger) {
      add("activate-relocation", "during", "high", "Activate relocation before deterioration", "The planning score has crossed the relocation trigger. Move to the identified powered location when travel is safe rather than waiting for the home to become colder.", 0);
    }

    add("inspect-pipes-after", "after", "high", "Inspect pipes before full water use", "When heat returns, inspect under sinks, crawl spaces, ceilings, and exterior walls before fully restoring water pressure. Close the main shutoff if a leak appears.", 72);
    add("restock-power", "after", "medium", "Recharge and restock power supplies", "Recharge batteries and phones, replace used batteries, and record what ran out too soon.", 72);
    add("review-medication-storage", "after", "high", "Review medication temperature exposure", "If refrigerated medication may have warmed or frozen, follow the label and ask a pharmacist or clinician before use.", 72);
    add("reset-emergency-kit", "after", "medium", "Reset the go bag", "Replace water, food, medication copies, clothing, pet supplies, and documents used during the freeze.", 72);
    add("update-coldsnap-plan", "after", "routine", "Update the household plan", "Record what worked, what failed, and which inputs changed so the next bookmark or export is more accurate.", 72);

    const phaseOrder = { before: 0, during: 1, after: 2 };
    const priorityOrder = { high: 0, medium: 1, routine: 2 };
    return items.sort((a, b) => {
      return (phaseOrder[a.phase] - phaseOrder[b.phase]) ||
        (priorityOrder[a.priority] - priorityOrder[b.priority]) ||
        (a.dueHour - b.dueHour) ||
        (a.sequence - b.sequence);
    }).map((item) => {
      const copy = Object.assign({}, item);
      delete copy.sequence;
      return copy;
    });
  }

  return Object.freeze({
    VERSION,
    EXPORT_FORMAT,
    DEFAULT_PROFILE,
    HEATING_TYPES,
    BACKUP_HEAT,
    INSULATION_TIERS,
    PIPE_LOCATIONS,
    PIPE_VULNERABILITIES,
    MEDICAL_DEVICES,
    WATER_SUPPLIES,
    TRANSPORTATION,
    normalizeProfile,
    normalizeState,
    stableStringify,
    fnv1aHex,
    encodeState,
    decodeState,
    bookmarkFromState,
    stateFromBookmarkHash,
    exportState,
    parseExportedState,
    temperatureDecay,
    decayTimeTo,
    thermalModel,
    pipeFreezeCountdown,
    windChill,
    frostbiteZone,
    batteryBudget,
    triageAssessment,
    safetyDecisions,
    generateChecklist
  });
});
