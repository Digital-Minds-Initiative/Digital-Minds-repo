import { defineRoute } from '@/server/http';
import { getMyHome } from '@/server/modules/wallet';
import { myHomeEndpoint } from '@/shared/contracts/wallet';

export const GET = defineRoute(myHomeEndpoint, ({ actor }) => getMyHome(actor));
