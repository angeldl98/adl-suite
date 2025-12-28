import { logger } from '../../shared/libs/logger';

export class CommandInterpreter {
  async parse(command: string): Promise<Record<string, unknown>> {
    logger.info('Parsing command (placeholder)', { command });
    // TODO: implementar parsing real
    return { command };
  }
}









