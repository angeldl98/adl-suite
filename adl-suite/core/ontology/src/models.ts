import { Entity } from '../../../shared/libs/types';

export interface OntologyEntity extends Entity {
  attributes?: string[];
}

export interface Relation {
  from: string;
  to: string;
  name: string;
}

export interface OntologyDefinition {
  version: string;
  entities: OntologyEntity[];
  relations: Relation[];
}









