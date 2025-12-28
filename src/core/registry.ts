import type { AnalystPlugin } from "./plugin";

/**
 * Registry of analyst plugins. Each vertical must register a plugin that follows
 * the AnalystPlugin contract (name, version, metaSchema, materialize()).
 * No dynamic loading is allowed; all plugins are explicitly registered at startup.
 */
export class PluginRegistry {
  private plugins: Map<string, AnalystPlugin> = new Map();

  register(plugin: AnalystPlugin) {
    this.plugins.set(plugin.name, plugin);
  }

  get(name: string): AnalystPlugin | undefined {
    return this.plugins.get(name);
  }
}

import type { AnalystPlugin } from "./plugin";

export class PluginRegistry {
  private plugins: Map<string, AnalystPlugin> = new Map();

  register(plugin: AnalystPlugin) {
    this.plugins.set(plugin.name, plugin);
  }

  get(name: string): AnalystPlugin | undefined {
    return this.plugins.get(name);
  }
}


