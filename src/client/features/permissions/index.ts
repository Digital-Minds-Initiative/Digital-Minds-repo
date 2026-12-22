// Client-side public surface of the permissions module (club officers, committee leads, history).
// Contracts: src/shared/contracts/permissions.ts · Server: src/server/modules/permissions · Mocks: ./mocks/index.ts
export { PermissionsScreen } from './components/permissions-screen';
export { manageableClubs, roleAccess } from './lib/access';
