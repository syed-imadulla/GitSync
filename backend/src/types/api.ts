export type OperatingMode = "simulation" | "real";

export interface HealthResponse {
  status: "ok";
  mode: OperatingMode;
  dockerConnected: boolean;
  gitConnected: boolean;
  uptimeSec: number;
}

export type ApiErrorCode =
  | "NOT_FOUND"
  | "CONFLICT"
  | "VALIDATION_ERROR"
  | "MODE_ERROR"
  | "GIT_ERROR"
  | "DOCKER_ERROR"
  | "INTERNAL_ERROR";

export interface ApiErrorResponse {
  error: string;
  code: ApiErrorCode;
}
