/**
 * Puerto: de dónde salen los roles de un usuario. Lo implementa el módulo identity
 * (fuente de verdad: identity.profiles), así el rol cambia sin esperar a que expire el JWT.
 */
export interface RoleResolver {
  rolesFor(userId: string): Promise<string[]>;
}
export const ROLE_RESOLVER = Symbol('ROLE_RESOLVER');
