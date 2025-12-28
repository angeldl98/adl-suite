export const serviceName = 'core-adlscript';
export const servicePort = Number(process.env.PORT) || 4213;
export const dataDir = '/opt/adl-suite/data/adl-scripts';
export const registryFile = `${dataDir}/registry.json`;
export const diagnosticsFile = '/opt/adl-suite/diagnostics/adl-scripts-status.json';
export const defaultTimeoutMs = 8000;
export const maxRetries = 3;

