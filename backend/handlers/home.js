import { homeOffice, homeTeacher } from '../homeData.js';

export const homeHandlers = {
  'home.office': (data, ctx, user) => homeOffice(ctx.store, ctx.platform, user),
  'home.teacher': (data, ctx, user) => homeTeacher(ctx.store, ctx.platform, user),
};
