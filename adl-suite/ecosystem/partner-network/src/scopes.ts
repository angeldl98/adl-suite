export const defaultScopes = ['read', 'write', 'admin'];

export interface ScopeAssignment {
  partnerId: string;
  scopes: string[];
}
