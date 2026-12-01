// Shift check-in/out and staff alerts for /pult/ (docs/staff-notifications.md).
import type { Router } from '../http';
import { getCurrentUser } from '../security';
import * as alerts from '../services/staff_alerts';

export function register(api: Router) {
  api.get('/staff/shift', async (c) => alerts.state(c, (await getCurrentUser(c)).id));
  api.post('/staff/shift', async (c) => {
    const user = await getCurrentUser(c), b = (await c.json()) ?? {};
    return b.on === false ? alerts.checkOut(c, user.id) : alerts.checkIn(c, user as any, b.subscription);
  });
  api.post('/staff/push-test', async (c) => alerts.testPush(c, (await getCurrentUser(c)).id));
}
