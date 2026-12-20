export type OperatingMode = "simulation" | "real";

export interface HealthResponse {
  status: "ok";
  mode: OperatingMode;
  dockerConnected: boolean;
  gitConnected: boolean;
  uptimeSec: number;
}
