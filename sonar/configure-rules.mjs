import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const SONAR_URL = (process.env.SONAR_HOST_URL || "http://localhost:9000").replace(
  /\/+$/,
  "",
);
const PROJECT_KEY = "flownote-mern-ts";
const PROJECT_NAME = "FlowNote MERN App";
const PROFILE_NAME = "FlowNote JS-TS Standard";
const BASE_PROFILE_NAME = "Sonar way extended";
const QUALITY_GATE_NAME = "FlowNote Quality Gate";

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

const JAVASCRIPT_RULES = [
  { key: "javascript:S3776", severity: "CRITICAL", params: "threshold=15" },
  { key: "javascript:S2486", severity: "MAJOR" },
  { key: "javascript:S108", severity: "MAJOR" },
  { key: "javascript:S3358", severity: "MAJOR" },
  { key: "javascript:S5852", severity: "CRITICAL" },
];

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
    let data = {};
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = { raw: text };
      }
    }
    return { ok: response.ok, status: response.status, data };
  } catch (error) {
    throw error instanceof Error ? error : new Error(String(error));
  }
};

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

const ensureProject = async (authHeader) => {
  try {
    const search = await sonarRequest(
      `/api/projects/search?projects=${encodeURIComponent(PROJECT_KEY)}`,
      authHeader,
    );
    const exists = search.data.components?.some((c) => c.key === PROJECT_KEY);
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

const configureLanguageProfile = async (authHeader, language, rules) => {
  try {
    const listRes = await sonarRequest(
      `/api/qualityprofiles/search?language=${encodeURIComponent(language)}`,
      authHeader,
    );
    const profiles = listRes.data.profiles || [];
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
        target = copyRes.data;
      } else {
        const createRes = await sonarPostForm(
          "/api/qualityprofiles/create",
          authHeader,
          { language, name: PROFILE_NAME },
        );
        if (!createRes.ok) {
          throw new Error(
            `Failed to create ${language} profile: ${createRes.status} ${JSON.stringify(createRes.data)}`,
          );
        }
        target = createRes.data.profile;
      }
      console.log(`Created ${language} quality profile: ${PROFILE_NAME}`);
    }

    for (const rule of rules) {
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
        console.warn(
          `Warning: could not activate ${rule.key}: ${actRes.status} ${JSON.stringify(actRes.data)}`,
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
    console.log(
      `Configured ${rules.length} explicit ${language.toUpperCase()} rules on "${PROFILE_NAME}"`,
    );
  } catch (error) {
    throw error instanceof Error ? error : new Error(String(error));
  }
};

const ensureQualityGate = async (authHeader) => {
  try {
    const listRes = await sonarRequest("/api/qualitygates/list", authHeader);
    const existing = (listRes.data.qualitygates || []).find(
      (g) => g.name === QUALITY_GATE_NAME,
    );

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
      gateName = createRes.data.name || QUALITY_GATE_NAME;

      const conditions = [
        { metric: "coverage", op: "LT", error: "80" },
        { metric: "bugs", op: "GT", error: "0" },
        { metric: "vulnerabilities", op: "GT", error: "0" },
        { metric: "duplicated_lines_density", op: "GT", error: "3" },
      ];

      for (const cond of conditions) {
        const condRes = await sonarPostForm(
          "/api/qualitygates/create_condition",
          authHeader,
          { gateName, ...cond },
        );
        if (!condRes.ok) {
          console.warn(
            `Warning creating gate condition ${cond.metric}: ${condRes.status}`,
          );
        }
      }
      console.log(`Created Quality Gate: ${gateName}`);
    }

    const selectRes = await sonarPostForm(
      "/api/qualitygates/select",
      authHeader,
      { gateName, projectKey: PROJECT_KEY },
    );
    if (!selectRes.ok) {
      console.warn(
        `Warning assigning quality gate: ${selectRes.status} ${JSON.stringify(selectRes.data)}`,
      );
    } else {
      console.log(`Assigned Quality Gate "${gateName}" to ${PROJECT_KEY}`);
    }
  } catch (error) {
    throw error instanceof Error ? error : new Error(String(error));
  }
};

const main = async () => {
  try {
    const authHeader = resolveAuthHeader();
    const statusRes = await sonarRequest("/api/system/status", authHeader);
    if (!statusRes.ok || statusRes.data.status !== "UP") {
      throw new Error(
        `SonarQube at ${SONAR_URL} is not UP (status: ${statusRes.data.status ?? statusRes.status}).`,
      );
    }

    await ensureProject(authHeader);
    await configureLanguageProfile(authHeader, "ts", TYPESCRIPT_RULES);
    await configureLanguageProfile(authHeader, "js", JAVASCRIPT_RULES);
    await ensureQualityGate(authHeader);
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
