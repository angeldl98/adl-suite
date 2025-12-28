// V3 Data Cloud scaffold interfaces

export interface WarehouseAdapter {
  connect(): Promise<void>;
  listTables(): Promise<string[]>;
}

export interface DataLakeAdapter {
  listBuckets(): Promise<string[]>;
  getObject(_path: string): Promise<unknown>;
}

export interface StreamBusAdapter {
  publish(_topic: string, _payload: unknown): Promise<void>;
  subscribe(_topic: string): Promise<AsyncIterable<unknown>>;
}

export interface FeatureStoreAdapter {
  listFeatures(): Promise<string[]>;
  getFeature(_name: string): Promise<unknown>;
}

export interface ModelRegistryAdapter {
  listModels(): Promise<string[]>;
  getModel(_name: string): Promise<unknown>;
}









