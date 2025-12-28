import "dotenv/config";
import { parseArgs } from "./cli/parseArgs";
import { PluginRegistry } from "./core/registry";
import { runAnalyst } from "./core/analyst";
import { AnalystConfig } from "./core/config";
import { validatePluginName } from "./core/config";
import { PharmaPlugin } from "./plugins/pharma";
import { BoePlugin } from "./plugins/boe";
import { BoePlugin } from "./plugins/boe";

async function bootstrap() {
  const args = parseArgs(process.argv.slice(2));
  const registry = new PluginRegistry();

  registry.register({
    name: "pharma",
    run: runPharmaPlugin
  });
  registry.register(BoePlugin);

  const config: AnalystConfig = { plugin: args.plugin };
  const exitCode = await runAnalyst(config, registry);
  process.exit(exitCode);
}

bootstrap().catch(err => {
  console.error(err);
  process.exit(4);
});

// Placeholder entry re-export for future core bootstrap
export {};

import { parseArgs } from "./cli/parseArgs";
import { PluginRegistry } from "./core/registry";
import { runAnalyst } from "./core/analyst";
import { AnalystConfig } from "./core/config";
import { runPharmaPlugin } from "./plugins/pharma";

async function bootstrap() {
  const args = parseArgs(process.argv.slice(2));
  const registry = new PluginRegistry();

  registry.register(PharmaPlugin);
  registry.register(BoePlugin);

  const config: AnalystConfig = { plugin: validatePluginName(args.plugin) };
  const exitCode = await runAnalyst(config, registry);
  process.exit(exitCode);
}

bootstrap().catch(err => {
  console.error(err);
  process.exit(4);
});


