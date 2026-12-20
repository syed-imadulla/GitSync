import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { ActualState, DesiredState, ObservedService } from "../../types/domain.js";
import { computeConfigHash } from "../state/diffEngine.js";
import { DockerCommandError, runDocker } from "./dockerCommandRunner.js";
import {
  CONTAINER_ID_RE,
  extractVersionFromImageOrLabel,
  mapContainerHealth,
  mapContainerStatus,
  parseComposePsJson,
  probeAppVersion,
} from "./dockerInspector.js";

export const COMPOSE_PROJECT = "gitsync-demo";
const SAFE_VERSION = /^[0-9a-zA-Z._-]{1,32}$/;
const APP_IMAGE_PREFIX = "gitsync-web-app";

export interface DockerServiceOptions {
  appRootDir: string;
  stagingDir?: string;
}

export class DockerService {
  private readonly appRootDir: string;
  private readonly sampleAppDir: string;
  private readonly stagingDir: string;
  private readonly stagedComposeFile: string;
  private readonly emptyEnvFile: string;

  constructor(options: DockerServiceOptions) {
    this.appRootDir = path.resolve(options.appRootDir);
    this.sampleAppDir = path.join(this.appRootDir, "examples", "sample-app");
    this.stagingDir = path.resolve(
      options.stagingDir ?? path.join(this.appRootDir, "backend", "data", "compose-deploy")
    );
    this.stagedComposeFile = path.join(this.stagingDir, "docker-compose.yml");
    this.emptyEnvFile = path.join(this.stagingDir, "empty.env");
  }

  async checkAvailability(): Promise<{ available: boolean; reason?: string }> {
    try {
      await runDocker(["info", "--format", "{{.ServerVersion}}"], { timeoutMs: 5000 });
      await runDocker(["compose", "version"], { timeoutMs: 5000 });
      return { available: true };
    } catch (err) {
      return {
        available: false,
        reason: err instanceof Error ? err.message : "Docker daemon is unavailable.",
      };
    }
  }

  async ensureSampleImage(version: string): Promise<string> {
    if (!SAFE_VERSION.test(version)) {
      throw new DockerCommandError(`Unsafe image version tag: ${version}`);
    }
    if (!existsSync(path.join(this.sampleAppDir, "Dockerfile"))) {
      throw new DockerCommandError("Trusted sample-app Dockerfile is missing.");
    }

    const imageRef = `${APP_IMAGE_PREFIX}:${version}`;
    try {
      const labelOut = await runDocker(
        ["image", "inspect", imageRef, "--format", '{{index .Config.Labels "io.gitsync.app-version"}}'],
        { timeoutMs: 5000 }
      );
      if (labelOut.trim() === version) {
        return imageRef;
      }
    } catch {
      // Image not present yet — build it below.
    }

    await runDocker(
      [
        "build",
        "--build-arg",
        `APP_VERSION=${version}`,
        "-t",
        imageRef,
        "-f",
        path.join(this.sampleAppDir, "Dockerfile"),
        this.sampleAppDir,
      ],
      { cwd: this.sampleAppDir, timeoutMs: 180000 }
    );
    return imageRef;
  }

  private stageCompose(composeYaml: string): void {
    mkdirSync(this.stagingDir, { recursive: true });
    writeFileSync(this.stagedComposeFile, composeYaml, "utf8");
    // Controlled empty env file prevents loading any untrusted .env from external repos.
    writeFileSync(this.emptyEnvFile, "", "utf8");
  }

  private composeBaseArgs(): string[] {
    return [
      "compose",
      "-p",
      COMPOSE_PROJECT,
      "--env-file",
      this.emptyEnvFile,
      "-f",
      this.stagedComposeFile,
    ];
  }

  async validateComposeConfig(composeYaml: string): Promise<void> {
    this.stageCompose(composeYaml);
    await runDocker([...this.composeBaseArgs(), "config", "--quiet"], {
      cwd: this.stagingDir,
      timeoutMs: 15000,
    });
  }

  async deploy(desired: DesiredState): Promise<ActualState> {
    const composeEntry = desired.rawConfigFiles.find((f) => f.path === "docker-compose.yml");
    if (!composeEntry) {
      throw new DockerCommandError("Validated docker-compose.yml is missing from Desired State.");
    }

    const appService = desired.services.find((s) => s.role === "app");
    if (appService && appService.image.startsWith(`${APP_IMAGE_PREFIX}:`)) {
      await this.ensureSampleImage(desired.appVersion);
    }

    // Mandatory validation gate before any container mutation.
    await this.validateComposeConfig(composeEntry.content);

    await runDocker([...this.composeBaseArgs(), "up", "-d", "--remove-orphans"], {
      cwd: this.stagingDir,
      timeoutMs: 120000,
    });

    // Wait briefly for HTTP readiness & container healthcheck to settle.
    const appPort = appService?.port ?? 8080;
    const deadline = Date.now() + 30000;
    let lastState = await this.inspectRuntime(desired);
    while (Date.now() < deadline) {
      const obsApp = lastState.services.find((s) => s.role === "app");
      const probed = await probeAppVersion(appPort, 1500);
      if (
        obsApp &&
        obsApp.containerStatus === "running" &&
        obsApp.health === "healthy" &&
        obsApp.version === desired.appVersion &&
        probed === desired.appVersion
      ) {
        return lastState;
      }
      await new Promise((r) => setTimeout(r, 1000));
      lastState = await this.inspectRuntime(desired);
    }

    return lastState;
  }

  async inspectRuntime(desired: DesiredState): Promise<ActualState> {
    const nowIso = new Date().toISOString();
    const composeEntry = desired.rawConfigFiles.find((f) => f.path === "docker-compose.yml");
    if (composeEntry && !existsSync(this.stagedComposeFile)) {
      this.stageCompose(composeEntry.content);
    }

    if (!existsSync(this.stagedComposeFile)) {
      return {
        source: "docker",
        observedAt: nowIso,
        appVersion: "unknown",
        configHash: "sha256:00000000",
        services: desired.services.map((s) => ({
          ...s,
          env: {},
          containerStatus: "missing",
          health: "unknown",
        })),
        dockerAvailable: true,
        driftDetected: true,
        driftReasons: ["Managed Compose stack has not been deployed yet."],
      };
    }

    const psOut = await runDocker(
      [...this.composeBaseArgs(), "ps", "--all", "--format", "json"],
      { cwd: this.stagingDir, timeoutMs: 10000 }
    );
    const psEntries = parseComposePsJson(psOut);
    const byService = new Map(psEntries.map((e) => [e.Service, e]));

    const observedServices: ObservedService[] = [];
    for (const d of desired.services) {
      const entry = byService.get(d.name);
      if (!entry || !CONTAINER_ID_RE.test(entry.ID)) {
        observedServices.push({
          ...d,
          version: "missing",
          env: {},
          containerStatus: "missing",
          health: "unknown",
        });
        continue;
      }

      // Narrowly scoped inspection: never dump container env vars/secrets.
      let labelVersion: string | undefined;
      let inspectProject: string | undefined;
      let inspectState = entry.State;
      let inspectHealth = entry.Health;
      try {
        const inspectOut = await runDocker(
          [
            "inspect",
            entry.ID,
            "--format",
            '{{index .Config.Labels "com.docker.compose.project"}}|{{index .Config.Labels "io.gitsync.app-version"}}|{{.State.Status}}|{{if .State.Health}}{{.State.Health.Status}}{{end}}',
          ],
          { timeoutMs: 5000 }
        );
        const [proj, ver, state, health] = inspectOut.trim().split("|");
        inspectProject = proj || undefined;
        labelVersion = ver || undefined;
        inspectState = state || entry.State;
        inspectHealth = health || entry.Health;
      } catch {
        // Fall back to compose ps metadata.
      }

      if (inspectProject && inspectProject !== COMPOSE_PROJECT) {
        continue;
      }

      const containerStatus = mapContainerStatus(inspectState);
      const health = mapContainerHealth(inspectHealth, containerStatus);
      const version = extractVersionFromImageOrLabel(labelVersion, entry.Image);

      observedServices.push({
        name: d.name,
        image: entry.Image ?? d.image,
        version,
        replicas: containerStatus === "running" ? 1 : 0,
        port: d.port,
        containerStatus,
        health,
        env: {},
        role: d.role,
      });
    }

    const appObs = observedServices.find((s) => s.role === "app");
    const actualAppVersion = appObs?.version ?? "unknown";
    const driftReasons: string[] = [];
    for (const obs of observedServices) {
      const target = desired.services.find((s) => s.name === obs.name);
      if (!target) continue;
      if (obs.containerStatus !== "running") {
        driftReasons.push(`Service "${obs.name}" is ${obs.containerStatus}.`);
      } else if (obs.health === "unhealthy") {
        driftReasons.push(`Service "${obs.name}" is unhealthy.`);
      } else if (obs.version !== target.version) {
        driftReasons.push(`Service "${obs.name}" running v${obs.version}, Git expects v${target.version}.`);
      }
    }

    return {
      source: "docker",
      observedAt: nowIso,
      appVersion: actualAppVersion,
      configHash: computeConfigHash(
        observedServices.map((s) => ({
          name: s.name,
          image: s.image,
          version: s.version,
          replicas: s.replicas,
          port: s.port,
          env: s.role === "app" ? { APP_VERSION: s.version } : {},
          role: s.role,
        }))
      ),
      services: observedServices,
      dockerAvailable: true,
      driftDetected: driftReasons.length > 0,
      driftReasons,
    };
  }
}
