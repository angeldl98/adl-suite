import type { Client } from "pg";

export type PluginResult = {
  processed: number;
  errors: number;
  notes?: string | null;
};

export type PluginRunContext = {
  client: Client;
  metaSchema: string;
  runId: string;
};

export interface AnalystPlugin {
  name: string;
  version: string;
  metaSchema: string;
  materialize(ctx: PluginRunContext): Promise<PluginResult>;
}

export type PluginResult = {
  processed: number;
  errors: number;
};

export interface AnalystPlugin {
  name: string;
  run(): Promise<PluginResult>;
}


