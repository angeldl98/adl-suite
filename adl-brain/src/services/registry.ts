export type ServiceInfo = { name: string; url: string; health: string };

const registry: ServiceInfo[] = [
  { name: 'adl-gateway', url: 'http://adl-gateway:4000', health: '/health' },
  { name: 'adl-executor', url: 'http://adl-executor:4002', health: '/health' },
  { name: 'adl-knowledge', url: 'http://adl-knowledge:4004', health: '/health' },
  { name: 'adl-monitor', url: 'http://adl-monitor:4003', health: '/health' }
];

export function listServices() {
  return registry;
}

export function registerService(info: ServiceInfo) {
  const existing = registry.find(s => s.name === info.name);
  if (existing) Object.assign(existing, info);
  else registry.push(info);
  return registry;
}
