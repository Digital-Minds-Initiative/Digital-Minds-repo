// Client-side public surface of the members module.
// Contracts: src/shared/contracts/members.ts · Server: src/server/modules/members · Mocks: ./mocks/index.ts
export { MembersPage } from './components/members-page';
export { useMembers } from './hooks/use-members';
export { clubsToAddTo, committeesToAddTo } from './lib/access';
