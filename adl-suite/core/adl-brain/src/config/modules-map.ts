export interface ModuleRef { name: string; plannedUrl: string; description: string; }

// Registry only; no runtime calls to these services yet.
export const modulesMap: ModuleRef[] = [
  // Core
  { name: 'adl-brain', plannedUrl: 'http://localhost:7000', description: 'Brain V3 core (planner/exec)' },
  { name: 'ontology', plannedUrl: 'http://localhost:7001', description: 'Global ontology service' },
  { name: 'data-cloud', plannedUrl: 'http://localhost:7002', description: 'Data platform adapters' },
  { name: 'prediction-engine', plannedUrl: 'http://localhost:7003', description: 'Predictive pipelines' },
  { name: 'evolution-engine', plannedUrl: 'http://localhost:7004', description: 'World scanner & sandbox' },
  { name: 'knowledge-graph', plannedUrl: 'http://localhost:7005', description: 'Graph API' },

  // Ecosystem
  { name: 'billing-engine', plannedUrl: 'http://localhost:7101', description: 'Billing and usage' },
  { name: 'partner-network', plannedUrl: 'http://localhost:7102', description: 'Partner registry & scopes' },
  { name: 'marketplace', plannedUrl: 'http://localhost:7103', description: 'Apps marketplace' },
  { name: 'data-exchange', plannedUrl: 'http://localhost:7104', description: 'Dataset exchange' },
  { name: 'monetization-ai', plannedUrl: 'http://localhost:7105', description: 'Monetization models' },

  // Infrastructure
  { name: 'adl-cloud', plannedUrl: 'http://localhost:7201', description: 'ADL Cloud control-plane' },
  { name: 'compute-layer', plannedUrl: 'http://localhost:7202', description: 'GPU jobs & serving' },
  { name: 'edge-nodes', plannedUrl: 'http://localhost:7203', description: 'Edge node sync' },
  { name: 'hardware-integration', plannedUrl: 'http://localhost:7204', description: 'Hardware adapters' },

  // Meta-intelligence
  { name: 'meta-intelligence-layer', plannedUrl: 'http://localhost:7301', description: 'Self-evaluation & coherence' },
  { name: 'meta-optimizer', plannedUrl: 'http://localhost:7302', description: 'HP/architecture optimizer' },
  { name: 'meta-simulator', plannedUrl: 'http://localhost:7303', description: 'Scenario simulator' },
  { name: 'meta-safety', plannedUrl: 'http://localhost:7304', description: 'Global safety policies' },

  // Services (logical layer)
  { name: 'solvencia', plannedUrl: 'http://localhost:7401', description: 'Solvency service' },
  { name: 'trading', plannedUrl: 'http://localhost:7402', description: 'Trading service' },
  { name: 'scraper', plannedUrl: 'http://localhost:7403', description: 'Scraper service' },
  { name: 'flow-engine', plannedUrl: 'http://localhost:7404', description: 'Flow engine orchestrator' },
  { name: 'executors', plannedUrl: 'http://localhost:7405', description: 'Executor layer' },
  { name: 'recommender', plannedUrl: 'http://localhost:7406', description: 'Recommender service' },
  { name: 'notify', plannedUrl: 'http://localhost:7407', description: 'Notifications service' },
  { name: 'crm', plannedUrl: 'http://localhost:7408', description: 'CRM service' },
  { name: 'shield', plannedUrl: 'http://localhost:7409', description: 'Shield/security service' },
  { name: 'devops', plannedUrl: 'http://localhost:7410', description: 'DevOps automation' },
  { name: 'mission-control', plannedUrl: 'http://localhost:7411', description: 'Mission control dashboards' }
];







