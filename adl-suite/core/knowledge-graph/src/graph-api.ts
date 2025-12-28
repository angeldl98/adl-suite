import { logger } from '../../shared/libs/logger';
import { GraphNode, GraphEdge } from './schema';

// CRUD de grafo (stub)
export class GraphApi {
  async createNode(_node: GraphNode): Promise<GraphNode> {
    logger.info('Creating node (placeholder)');
    return _node;
  }

  async linkNodes(_edge: GraphEdge): Promise<GraphEdge> {
    logger.info('Linking nodes (placeholder)');
    return _edge;
  }

  async getNeighbors(_id: string): Promise<GraphNode[]> {
    logger.debug('Fetching neighbors (placeholder)');
    return [];
  }
}
