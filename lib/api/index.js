import { api, USE_MOCK } from './client';
import { reviewerApi } from './reviewer';
import { adminApi } from './admin';
import { accountApi } from './account';

export { api, USE_MOCK } from './client';
export { reviewerApi, adminApi, accountApi };

export const reviewer = reviewerApi;
export const admin = adminApi;
export const account = accountApi;
