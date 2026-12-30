// @ts-check
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * @typedef {{ key: string, severity: "INFO" | "MINOR" | "MAJOR" | "CRITICAL" | "BLOCKER", params?: string }} QualityRuleConfig
 * @typedef {{ metric: string, op: "LT" | "GT", error: string }} GateConditionConfig
 * @typedef {{ id: string, metric: string, op: string, error: string }} GateConditionRecord
 * @typedef {{ key: string, name: string, isDefault?: boolean }} QualityProfileRecord
 * @typedef {{ key: string, name: string }} ProjectComponentRecord
 * @typedef {{ ok: boolean, status: number, data: Record<string, unknown> }} SonarResponse
 * @typedef {{ method?: string, headers?: Record<string, string>, body?: URLSearchParams }} SonarRequestOptions
 */

const SONAR_URL = (process.env.SONAR_HOST_URL || "http://localhost:9000").replace(
  /\/+$/,
  "",
);
const PROJECT_KEY = "flownote-mern-ts";
const PROJECT_NAME = "FlowNote MERN App";
const PROFILE_NAME = "FlowNote JS-TS Standard";
const BASE_PROFILE_NAME = "Sonar way extended";
const QUALITY_GATE_NAME = "FlowNote Quality Gate";

/** @type {QualityRuleConfig[]} */
const TYPESCRIPT_RULES = [
  { key: "typescript:S3776", severity: "CRITICAL", params: "threshold=15" },
  { key: "typescript:S2486", severity: "MAJOR" },
  { key: "typescript:S108", severity: "MAJOR" },
  { key: "typescript:S3358", severity: "MAJOR" },
  {
    key: "typescript:S107",
    severity: "MAJOR",
    params: "maximumFunctionParameters=6",
  },
  { key: "typescript:S5852", severity: "CRITICAL" },
  { key: "typescript:S6582", severity: "MINOR" },
];

/** @type {QualityRuleConfig[]} */
const JAVASCRIPT_RULES = [
  { key: "javascript:S3776", severity: "CRITICAL", params: "threshold=15" },
  { key: "javascript:S2486", severity: "MAJOR" },
  { key: "javascript:S108", severity: "MAJOR" },
  { key: "javascript:S3358", severity: "MAJOR" },
  { key: "javascript:S5852", severity: "CRITICAL" },
];

/** @type {GateConditionConfig[]} */
const REQUIRED_GATE_CONDITIONS = [
  { metric: "coverage", op: "LT", error: "80" },
  { metric: "bugs", op: "GT", error: "0" },
  { metric: "vulnerabilities", op: "GT", error: "0" },
  { metric: "duplicated_lines_density", op: "GT", error: "3" },
];

/**
 * Resolves Basic authentication header from SONAR_TOKEN, .sonartoken, or user credentials.
 * @returns {string}
 */
const resolveAuthHeader = () => {
  try {
    let token = process.env.SONAR_TOKEN?.trim();
    if (!token) {
      try {
        token = readFileSync(resolve(process.cwd(), ".sonartoken"), "utf8").trim();
      } catch {
        // Ignore missing local token file
      }
    }
    if (token) {
      return `Basic ${Buffer.from(`${token}:`).toString("base64")}`;
    }

    const user = process.env.SONAR_USER?.trim();
    const pass = process.env.SONAR_PASSWORD?.trim();
    if (user && pass) {
      return `Basic ${Buffer.from(`${user}:${pass}`).toString("base64")}`;
    }

    throw new Error(
      "Missing SonarQube credentials. Set a User Token in SONAR_TOKEN (or .sonartoken) or SONAR_USER/SONAR_PASSWORD.",
    );
  } catch (error) {
    throw error instanceof Error ? error : new Error(String(error));
  }
};

/**
 * Performs an authenticated HTTP request against the local SonarQube Web API.
 * @param {string} path
 * @param {string} authHeader
 * @param {SonarRequestOptions} [options]
 * @returns {Promise<SonarResponse>}
 */
const sonarRequest = async (path, authHeader, options = {}) => {
  try {
    const response = await fetch(`${SONAR_URL}${path}`, {
      ...options,
      headers: {
        Authorization: authHeader,
        ...options.headers,
      },
    });
    const text = await response.text();
    /** @type {Record<string, unknown>} */
    let data = {};
    if (text) {
      try {
        data = /** @type {Record<string, unknown>} */ (JSON.parse(text));
      } catch {
        data = { raw: text };
      }
    }
    return { ok: response.ok, status: response.status, data };
  } catch (error) {
    throw error instanceof Error ? error : new Error(String(error));
  }
};

/**
 * Sends a URL-encoded POST form request to SonarQube.
 * @param {string} path
 * @param {string} authHeader
 * @param {Record<string, string>} params
 * @returns {Promise<SonarResponse>}
 */
const sonarPostForm = async (path, authHeader, params) => {
  try {
    const body = new URLSearchParams(params);
    return await sonarRequest(path, authHeader, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
  } catch (error) {
    throw error instanceof Error ? error : new Error(String(error));
  }
};

/**
 * Creates the FlowNote SonarQube project if it does not yet exist.
 * @param {string} authHeader
 * @returns {Promise<void>}
 */
const ensureProject = async (authHeader) => {
  try {
    const search = await sonarRequest(
      `/api/projects/search?projects=${encodeURIComponent(PROJECT_KEY)}`,
      authHeader,
    );
    if (!search.ok) {
      throw new Error(
        `Failed to search SonarQube projects: ${search.status} ${JSON.stringify(search.data)}`,
      );
    }
    const components = /** @type {ProjectComponentRecord[] | undefined} */ (
      search.data.components
    );
    const exists = components?.some((c) => c.key === PROJECT_KEY);
    if (!exists) {
      const created = await sonarPostForm("/api/projects/create", authHeader, {
        project: PROJECT_KEY,
        name: PROJECT_NAME,
      });
      if (!created.ok) {
        throw new Error(
          `Failed to create project: ${created.status} ${JSON.stringify(created.data)}`,
        );
      }
      console.log(`Created SonarQube project: ${PROJECT_KEY}`);
    } else {
      console.log(`Project already exists: ${PROJECT_KEY}`);
    }
  } catch (error) {
    throw error instanceof Error ? error : new Error(String(error));
  }
};

/**
 * Ensures the custom JS or TS quality profile exists, activates required rules, and verifies assignment.
 * @param {string} authHeader
 * @param {"ts" | "js"} language
 * @param {QualityRuleConfig[]} rules
 * @returns {Promise<void>}
 */
const configureLanguageProfile = async (authHeader, language, rules) => {
  try {
    const listRes = await sonarRequest(
      `/api/qualityprofiles/search?language=${encodeURIComponent(language)}`,
      authHeader,
    );
    if (!listRes.ok) {
      throw new Error(
        `Failed to list ${language} profiles: ${listRes.status} ${JSON.stringify(listRes.data)}`,
      );
    }
    const profiles =
      /** @type {QualityProfileRecord[] | undefined} */ (
        listRes.data.profiles
      ) || [];
    let target = profiles.find((p) => p.name === PROFILE_NAME);

    if (!target) {
      const base =
        profiles.find((p) => p.name === BASE_PROFILE_NAME) ||
        profiles.find((p) => p.isDefault);
      if (base) {
        const copyRes = await sonarPostForm(
          "/api/qualityprofiles/copy",
          authHeader,
          { fromKey: base.key, toName: PROFILE_NAME },
        );
        if (!copyRes.ok) {
          throw new Error(
            `Failed to copy ${language} profile: ${copyRes.status} ${JSON.stringify(copyRes.data)}`,
          );
        }
        target = /** @type {QualityProfileRecord} */ (
          /** @type {unknown} */ (copyRes.data)
        );
      } else {
        const createRes = await sonarPostForm(
          "/api/qualityprofiles/create",
          authHeader,
          { language, name: PROFILE_NAME },
        );
        if (!createRes.ok || !createRes.data.profile) {
          throw new Error(
            `Failed to create ${language} profile: ${createRes.status} ${JSON.stringify(createRes.data)}`,
          );
        }
        target = /** @type {QualityProfileRecord} */ (createRes.data.profile);
      }
      console.log(`Created ${language} quality profile: ${PROFILE_NAME}`);
    }

    for (const rule of rules) {
      /** @type {Record<string, string>} */
      const payload = {
        key: target.key,
        rule: rule.key,
        severity: rule.severity,
      };
      if (rule.params) {
        payload.params = rule.params;
      }
      const actRes = await sonarPostForm(
        "/api/qualityprofiles/activate_rule",
        authHeader,
        payload,
      );
      if (!actRes.ok) {
        throw new Error(
          `Failed to activate rule ${rule.key} on ${language} profile: ${actRes.status} ${JSON.stringify(actRes.data)}`,
        );
      }
    }

    const assignRes = await sonarPostForm(
      "/api/qualityprofiles/add_project",
      authHeader,
      {
        language,
        qualityProfile: PROFILE_NAME,
        project: PROJECT_KEY,
      },
    );
    if (!assignRes.ok) {
      throw new Error(
        `Failed to assign ${language} profile: ${assignRes.status} ${JSON.stringify(assignRes.data)}`,
      );
    }

    const verifyRes = await sonarRequest(
      `/api/qualityprofiles/search?project=${encodeURIComponent(PROJECT_KEY)}&language=${encodeURIComponent(language)}`,
      authHeader,
    );
    const assignedProfiles =
      /** @type {QualityProfileRecord[] | undefined} */ (
        verifyRes.data.profiles
      ) || [];
    if (!verifyRes.ok || !assignedProfiles.some((p) => p.name === PROFILE_NAME)) {
      throw new Error(
        `Failed to verify ${language} profile "${PROFILE_NAME}" assignment on ${PROJECT_KEY}`,
      );
    }

    console.log(
      `Configured and verified ${rules.length} explicit ${language.toUpperCase()} rules on "${PROFILE_NAME}"`,
    );
  } catch (error) {
    throw error instanceof Error ? error : new Error(String(error));
  }
};

/**
 * Reconciles required quality gate conditions idempotently (creates missing or updates mismatched thresholds).
 * @param {string} authHeader
 * @param {string} gateName
 * @returns {Promise<void>}
 */
const reconcileGateConditions = async (authHeader, gateName) => {
  try {
    const showRes = await sonarRequest(
      `/api/qualitygates/show?name=${encodeURIComponent(gateName)}`,
      authHeader,
    );
    if (!showRes.ok) {
      throw new Error(
        `Failed to inspect quality gate "${gateName}": ${showRes.status} ${JSON.stringify(showRes.data)}`,
      );
    }

    const existingConditions =
      /** @type {GateConditionRecord[] | undefined} */ (
        showRes.data.conditions
      ) || [];

    for (const cond of REQUIRED_GATE_CONDITIONS) {
      const match = existingConditions.find((c) => c.metric === cond.metric);
      if (!match) {
        const createCondRes = await sonarPostForm(
          "/api/qualitygates/create_condition",
          authHeader,
          { gateName, ...cond },
        );
        if (!createCondRes.ok) {
          throw new Error(
            `Failed to create quality gate condition ${cond.metric}: ${createCondRes.status} ${JSON.stringify(createCondRes.data)}`,
          );
        }
      } else if (match.op !== cond.op || String(match.error) !== cond.error) {
        const updateCondRes = await sonarPostForm(
          "/api/qualitygates/update_condition",
          authHeader,
          { id: String(match.id), ...cond },
        );
        if (!updateCondRes.ok) {
          throw new Error(
            `Failed to update quality gate condition ${cond.metric}: ${updateCondRes.status} ${JSON.stringify(updateCondRes.data)}`,
          );
        }
      }
    }
  } catch (error) {
    throw error instanceof Error ? error : new Error(String(error));
  }
};

/**
 * Ensures FlowNote Quality Gate exists, has all required conditions, and governs the project.
 * @param {string} authHeader
 * @returns {Promise<void>}
 */
const ensureQualityGate = async (authHeader) => {
  try {
    const listRes = await sonarRequest("/api/qualitygates/list", authHeader);
    if (!listRes.ok) {
      throw new Error(
        `Failed to list quality gates: ${listRes.status} ${JSON.stringify(listRes.data)}`,
      );
    }
    const gates =
      /** @type {Array<{ name: string }> | undefined} */ (
        listRes.data.qualitygates
      ) || [];
    const existing = gates.find((g) => g.name === QUALITY_GATE_NAME);

    let gateName = existing?.name;
    if (!gateName) {
      const createRes = await sonarPostForm(
        "/api/qualitygates/create",
        authHeader,
        { name: QUALITY_GATE_NAME },
      );
      if (!createRes.ok) {
        throw new Error(
          `Failed to create quality gate: ${createRes.status} ${JSON.stringify(createRes.data)}`,
        );
      }
      gateName =
        typeof createRes.data.name === "string" && createRes.data.name
          ? createRes.data.name
          : QUALITY_GATE_NAME;
      console.log(`Created Quality Gate: ${gateName}`);
    }

    await reconcileGateConditions(authHeader, gateName);

    const selectRes = await sonarPostForm(
      "/api/qualitygates/select",
      authHeader,
      { gateName, projectKey: PROJECT_KEY },
    );
    if (!selectRes.ok) {
      throw new Error(
        `Failed to assign quality gate "${gateName}": ${selectRes.status} ${JSON.stringify(selectRes.data)}`,
      );
    }

    const assignedRes = await sonarRequest(
      `/api/qualitygates/get_by_project?project=${encodeURIComponent(PROJECT_KEY)}`,
      authHeader,
    );
    const assignedGate = /** @type {{ name?: string } | undefined} */ (
      assignedRes.data.qualityGate
    );
    if (!assignedRes.ok || assignedGate?.name !== gateName) {
      throw new Error(
        `Failed to verify project "${PROJECT_KEY}" uses Quality Gate "${gateName}" (found: ${assignedGate?.name ?? assignedRes.status})`,
      );
    }

    console.log(
      `Reconciled and verified Quality Gate "${gateName}" on ${PROJECT_KEY}`,
    );
  } catch (error) {
    throw error instanceof Error ? error : new Error(String(error));
  }
};

/**
 * Verifies that required profiles, gate conditions, and project assignments are active.
 * @param {string} authHeader
 * @returns {Promise<void>}
 */
const verifyProvisioning = async (authHeader) => {
  try {
    const search = await sonarRequest(
      `/api/projects/search?projects=${encodeURIComponent(PROJECT_KEY)}`,
      authHeader,
    );
    const components = /** @type {ProjectComponentRecord[] | undefined} */ (
      search.data.components
    );
    if (!search.ok || !components?.some((c) => c.key === PROJECT_KEY)) {
      throw new Error(
        `Project "${PROJECT_KEY}" is not provisioned. Run "npm run sonar:rules" first.`,
      );
    }

    for (const language of ["ts", "js"]) {
      const profRes = await sonarRequest(
        `/api/qualityprofiles/search?project=${encodeURIComponent(PROJECT_KEY)}&language=${encodeURIComponent(language)}`,
        authHeader,
      );
      const profiles =
        /** @type {QualityProfileRecord[] | undefined} */ (
          profRes.data.profiles
        ) || [];
      if (!profRes.ok || !profiles.some((p) => p.name === PROFILE_NAME)) {
        throw new Error(
          `Project "${PROJECT_KEY}" is not assigned ${language.toUpperCase()} profile "${PROFILE_NAME}". Run "npm run sonar:rules" first.`,
        );
      }
    }

    const assignedRes = await sonarRequest(
      `/api/qualitygates/get_by_project?project=${encodeURIComponent(PROJECT_KEY)}`,
      authHeader,
    );
    const assignedGate = /** @type {{ name?: string } | undefined} */ (
      assignedRes.data.qualityGate
    );
    if (!assignedRes.ok || assignedGate?.name !== QUALITY_GATE_NAME) {
      throw new Error(
        `Project "${PROJECT_KEY}" is not governed by "${QUALITY_GATE_NAME}" (found: ${assignedGate?.name ?? assignedRes.status}). Run "npm run sonar:rules" first.`,
      );
    }

    const showRes = await sonarRequest(
      `/api/qualitygates/show?name=${encodeURIComponent(QUALITY_GATE_NAME)}`,
      authHeader,
    );
    const existingConditions =
      /** @type {GateConditionRecord[] | undefined} */ (
        showRes.data.conditions
      ) || [];
    if (!showRes.ok) {
      throw new Error(
        `Failed to verify "${QUALITY_GATE_NAME}" conditions: ${showRes.status}`,
      );
    }

    for (const cond of REQUIRED_GATE_CONDITIONS) {
      const match = existingConditions.find(
        (c) =>
          c.metric === cond.metric &&
          c.op === cond.op &&
          String(c.error) === cond.error,
      );
      if (!match) {
        throw new Error(
          `Quality gate "${QUALITY_GATE_NAME}" is missing or has mismatched condition for ${cond.metric}. Run "npm run sonar:rules" to reconcile.`,
        );
      }
    }
  } catch (error) {
    throw error instanceof Error ? error : new Error(String(error));
  }
};

/**
 * Entry point to verify SonarQube readiness and provision or verify project rules and quality gate.
 * @returns {Promise<void>}
 */
const main = async () => {
  try {
    const authHeader = resolveAuthHeader();
    const statusRes = await sonarRequest("/api/system/status", authHeader);
    if (!statusRes.ok || statusRes.data.status !== "UP") {
      throw new Error(
        `SonarQube at ${SONAR_URL} is not UP (status: ${String(statusRes.data.status ?? statusRes.status)}).`,
      );
    }

    if (process.argv.includes("--verify")) {
      await verifyProvisioning(authHeader);
      console.log(
        `Verified "${PROFILE_NAME}" and "${QUALITY_GATE_NAME}" assignment on ${PROJECT_KEY}.`,
      );
      return;
    }

    await ensureProject(authHeader);
    await configureLanguageProfile(authHeader, "ts", TYPESCRIPT_RULES);
    await configureLanguageProfile(authHeader, "js", JAVASCRIPT_RULES);
    await ensureQualityGate(authHeader);
    await verifyProvisioning(authHeader);
    console.log("SonarQube JS/TS Quality Profile & Quality Gate ready.");
  } catch (error) {
    console.error(
      "SonarQube rule configuration failed:",
      error instanceof Error ? error.message : String(error),
    );
    process.exit(1);
  }
};

void main();
