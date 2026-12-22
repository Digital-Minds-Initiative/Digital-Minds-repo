// Client-side public surface of the points module.
// Contracts: src/shared/contracts/points.ts · Server: src/server/modules/points · Mocks: ./mocks/index.ts
export { PointsScreen } from './components/points-screen';
export { canWritePoints, seesWholeClub } from './lib/access';
