import { homeOffice } from '../homeData.js';

export const homeHandlers = {
  'home.office': (data, ctx, user) => homeOffice(ctx.store, ctx.platform, user),
};
