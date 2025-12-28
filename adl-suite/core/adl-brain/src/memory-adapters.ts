export interface MemorySnapshot { id: string; data: unknown; }

export class MemoryAdapters {
  async load(_id: string): Promise<MemorySnapshot | null> { return null; }
  async save(_snap: MemorySnapshot): Promise<void> { /* TODO */ }
}









