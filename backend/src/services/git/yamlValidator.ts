import { parseDocument } from "yaml";
import type { DesiredState, GitCommitInfo, ServiceConfig } from "../../types/domain.js";
import { computeConfigHash } from "../state/diffEngine.js";

const MAX_YAML_BYTES = 64 * 1024;
const SAFE_VERSION = /^[0-9a-zA-Z._-]{1,32}$/;
const SAFE_NAME = /^[a-z][a-z0-9_-]{0,40}$/;
const SAFE_IMAGE = /^[a-zA-Z0-9._/-]+(:[0-9a-zA-Z._-]+)?$/;
const SAFE_ENV_KEY = /^[A-Z_][A-Z0-9_]{0,63}$/;
const SECRET_ENV_PATTERN = /(TOKEN|SECRET|PASSWORD|PASSWD|PRIVATE_KEY|API_KEY|CREDENTIAL|AUTH_KEY)/i;
const ALLOWED_COMPOSE_SERVICE_KEYS = new Set([
  "image",
  "ports",
  "environment",
  "restart",
  "depends_on",
  "deploy",
  "healthcheck",
]);
const ALLOWED_RESTART = new Set(["no", "always", "on-failure", "unless-stopped"]);

export class YamlValidationError extends Error {
  readonly file: string;
  readonly line?: number;
  readonly code = "VALIDATION_ERROR" as const;

  constructor(file: string, message: string, line?: number) {
    super(line ? `${file} (line ${line}): ${message}` : `${file}: ${message}`);
    this.file = file;
    if (line !== undefined) this.line = line;
  }
}

function parseStrictYaml(file: string, content: string): Record<string, unknown> {
  if (Buffer.byteLength(content, "utf8") > MAX_YAML_BYTES) {
    throw new YamlValidationError(file, "YAML file exceeds 64KB size limit.");
  }

  const doc = parseDocument(content, {
    strict: true,
    uniqueKeys: true,
    schema: "core",
  });

  if (doc.errors.length > 0) {
    const first = doc.errors[0]!;
    const line = first.linePos?.[0]?.line;
    throw new YamlValidationError(file, first.message, line);
  }

  let value: unknown;
  try {
    value = doc.toJS({ maxAliasCount: 0 });
  } catch (err) {
    throw new YamlValidationError(
      file,
      err instanceof Error ? err.message : "YAML alias limit exceeded."
    );
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new YamlValidationError(file, "Root YAML document must be a mapping object.");
  }
  return value as Record<string, unknown>;
}

function extractPort(file: string, portSpec: unknown, serviceName: string): number {
  if (typeof portSpec !== "string" && typeof portSpec !== "number") {
    throw new YamlValidationError(file, `Invalid port entry in service "${serviceName}".`);
  }
  const str = String(portSpec).trim();
  const match = str.match(/^(?:127\.0\.0\.1:)?(\d{1,5})(?::(\d{1,5}))?$/);
  if (!match) {
    throw new YamlValidationError(file, `Unsafe or invalid port format "${str}" in service "${serviceName}". Only localhost bindings are allowed.`);
  }
  const port = Number.parseInt(match[2] ?? match[1]!, 10);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new YamlValidationError(file, `Port out of range in service "${serviceName}".`);
  }
  return port;
}

function validateEnvMap(file: string, rawEnv: unknown, serviceName: string): Record<string, string> {
  if (rawEnv === undefined) return {};
  if (!rawEnv || typeof rawEnv !== "object" || Array.isArray(rawEnv)) {
    throw new YamlValidationError(file, `environment in service "${serviceName}" must be a key-value map.`);
  }
  const entries = Object.entries(rawEnv as Record<string, unknown>);
  if (entries.length > 20) {
    throw new YamlValidationError(file, `Too many environment variables in service "${serviceName}" (max 20).`);
  }
  const result: Record<string, string> = {};
  for (const [key, val] of entries) {
    if (!SAFE_ENV_KEY.test(key)) {
      throw new YamlValidationError(file, `Invalid environment variable name "${key}" in service "${serviceName}".`);
    }
    if (SECRET_ENV_PATTERN.test(key)) {
      throw new YamlValidationError(
        file,
        `Secret-like environment key "${key}" is not permitted in committed YAML (${serviceName}).`
      );
    }
    const strVal = String(val ?? "");
    if (strVal.length > 256) {
      throw new YamlValidationError(file, `Environment value for "${key}" exceeds 256 characters.`);
    }
    result[key] = strVal;
  }
  return result;
}

export function parseAndValidateGitConfig(params: {
  gitsyncYaml: string;
  composeYaml: string;
  repository: string;
  branch: string;
  commit: GitCommitInfo;
}): DesiredState {
  const gs = parseStrictYaml("gitsync.yaml", params.gitsyncYaml);

  if (gs.apiVersion !== "gitsync/v1") {
    throw new YamlValidationError("gitsync.yaml", `Unsupported apiVersion "${String(gs.apiVersion)}". Expected "gitsync/v1".`);
  }
  const application = gs.application;
  if (typeof application !== "string" || !SAFE_NAME.test(application)) {
    throw new YamlValidationError("gitsync.yaml", "Invalid or missing application name.");
  }
  const environment = gs.environment;
  if (typeof environment !== "string" || !SAFE_NAME.test(environment)) {
    throw new YamlValidationError("gitsync.yaml", "Invalid or missing environment name.");
  }
  const appVersion = gs.version;
  if (typeof appVersion !== "string" || !SAFE_VERSION.test(appVersion)) {
    throw new YamlValidationError("gitsync.yaml", "Invalid or missing application version.");
  }

  const gsServices = gs.services;
  if (!gsServices || typeof gsServices !== "object" || Array.isArray(gsServices)) {
    throw new YamlValidationError("gitsync.yaml", "Missing services mapping.");
  }

  const roles = new Map<string, "app" | "infra">();
  for (const [name, meta] of Object.entries(gsServices as Record<string, unknown>)) {
    if (!SAFE_NAME.test(name)) {
      throw new YamlValidationError("gitsync.yaml", `Invalid service name "${name}".`);
    }
    const role = (meta && typeof meta === "object" ? (meta as Record<string, unknown>).role : undefined);
    if (role !== "app" && role !== "infra") {
      throw new YamlValidationError("gitsync.yaml", `Service "${name}" must declare role "app" or "infra".`);
    }
    roles.set(name, role);
  }
  if (!roles.has(application) || roles.get(application) !== "app") {
    throw new YamlValidationError("gitsync.yaml", `Primary application "${application}" must be declared with role "app".`);
  }

  // Parse docker-compose.yml strictly with field allowlist
  const compose = parseStrictYaml("docker-compose.yml", params.composeYaml);
  for (const topKey of Object.keys(compose)) {
    if (topKey !== "services") {
      throw new YamlValidationError("docker-compose.yml", `Unsupported top-level key "${topKey}". Only "services" is allowed.`);
    }
  }
  const composeServices = compose.services;
  if (!composeServices || typeof composeServices !== "object" || Array.isArray(composeServices)) {
    throw new YamlValidationError("docker-compose.yml", "Missing services mapping.");
  }

  const services: ServiceConfig[] = [];
  for (const [name, rawDef] of Object.entries(composeServices as Record<string, unknown>)) {
    if (!SAFE_NAME.test(name)) {
      throw new YamlValidationError("docker-compose.yml", `Invalid service name "${name}".`);
    }
    if (!roles.has(name)) {
      throw new YamlValidationError("docker-compose.yml", `Service "${name}" is not declared in gitsync.yaml.`);
    }
    if (!rawDef || typeof rawDef !== "object" || Array.isArray(rawDef)) {
      throw new YamlValidationError("docker-compose.yml", `Service "${name}" must be a mapping object.`);
    }

    const def = rawDef as Record<string, unknown>;
    for (const key of Object.keys(def)) {
      if (!ALLOWED_COMPOSE_SERVICE_KEYS.has(key)) {
        throw new YamlValidationError(
          "docker-compose.yml",
          `Disallowed or unsupported directive "${key}" in service "${name}".`
        );
      }
    }

    const image = def.image;
    if (typeof image !== "string" || !SAFE_IMAGE.test(image) || image.includes("docker.sock")) {
      throw new YamlValidationError("docker-compose.yml", `Invalid image reference in service "${name}".`);
    }
    const imageTag = image.includes(":") ? image.slice(image.lastIndexOf(":") + 1) : "latest";

    const portsArr = Array.isArray(def.ports) ? def.ports : [];
    const port = portsArr.length > 0 ? extractPort("docker-compose.yml", portsArr[0], name) : 80;

    if (def.restart !== undefined && (typeof def.restart !== "string" || !ALLOWED_RESTART.has(def.restart))) {
      throw new YamlValidationError("docker-compose.yml", `Invalid restart policy in service "${name}".`);
    }

    let replicas = 1;
    if (def.deploy !== undefined) {
      if (!def.deploy || typeof def.deploy !== "object" || Array.isArray(def.deploy)) {
        throw new YamlValidationError("docker-compose.yml", `deploy in service "${name}" must be a mapping.`);
      }
      const deployObj = def.deploy as Record<string, unknown>;
      if (deployObj.replicas !== undefined) {
        const r = deployObj.replicas;
        if (typeof r !== "number" || !Number.isInteger(r) || r < 1 || r > 5) {
          throw new YamlValidationError("docker-compose.yml", `deploy.replicas in service "${name}" must be integer 1..5.`);
        }
        replicas = r;
      }
    }

    const env = validateEnvMap("docker-compose.yml", def.environment, name);

    // Cross-file version consistency check for primary app service
    if (name === application) {
      if (imageTag !== appVersion) {
        throw new YamlValidationError(
          "docker-compose.yml",
          `Version mismatch for "${name}": gitsync.yaml specifies "${appVersion}", compose image tag is "${imageTag}".`
        );
      }
      if (env.APP_VERSION !== undefined && env.APP_VERSION !== appVersion) {
        throw new YamlValidationError(
          "docker-compose.yml",
          `APP_VERSION mismatch for "${name}": gitsync.yaml specifies "${appVersion}", env APP_VERSION is "${env.APP_VERSION}".`
        );
      }
    }

    services.push({
      name,
      image,
      version: imageTag,
      replicas,
      port,
      env,
      role: roles.get(name)!,
    });
  }

  for (const name of roles.keys()) {
    if (!services.some((s) => s.name === name)) {
      throw new YamlValidationError("docker-compose.yml", `Service "${name}" declared in gitsync.yaml is missing.`);
    }
  }

  return {
    source: "git",
    repository: params.repository,
    branch: params.branch,
    environment,
    commit: params.commit,
    appVersion,
    configHash: computeConfigHash(services),
    services,
    rawConfigFiles: [
      { path: "gitsync.yaml", content: params.gitsyncYaml },
      { path: "docker-compose.yml", content: params.composeYaml },
    ],
  };
}
