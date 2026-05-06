import { NOTIFICATIONS, ACTIVITY_LOGS } from './constants.js';

export function initNotifications() {
  console.info('Initialized module: notifications', { NOTIFICATIONS, ACTIVITY_LOGS });
}

document.addEventListener('DOMContentLoaded', () => {
  initNotifications();
});
