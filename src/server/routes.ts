import { resourceRoutes } from '@/modules/admin/resources';
import { authRoutes } from '@/modules/auth/routes';
import { guestRoutes } from '@/modules/guest/routes';
import { menuRoutes } from '@/modules/menu/routes';
import { orderRoutes } from '@/modules/orders/routes';
import { reportRoutes } from '@/modules/reports/routes';
import { settingsRoutes } from '@/modules/settings/routes';
import { tableRoutes } from '@/modules/tables/routes';

export const routes = [...guestRoutes, ...authRoutes, ...orderRoutes, ...menuRoutes, ...resourceRoutes, ...reportRoutes, ...settingsRoutes, ...tableRoutes];
