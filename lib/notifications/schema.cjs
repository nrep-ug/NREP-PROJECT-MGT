/**
 * In-app notifications (the bell in the top bar).
 *
 * Additive-only: deployed with
 *   npm run schema:notifications              (read-only plan)
 *   npm run schema:notifications -- --apply   (create what is missing)
 *
 * Private collection (document security on, no permissions): read and
 * written only by the server API under /api/notifications.
 */
const collectionId = (envKey, fallback) => process.env[envKey] || fallback;

const NOTIFICATION_COLLECTION_IDS = Object.freeze({
  NOTIFICATIONS: collectionId('NEXT_PUBLIC_APPWRITE_COL_NOTIFICATIONS', 'pms_notifications'),
});

const NOTIFICATION_COLLECTION_DEFINITIONS = Object.freeze([
  {
    id: NOTIFICATION_COLLECTION_IDS.NOTIFICATIONS,
    name: 'Notifications',
    attrs: [
      { key: 'organizationId', type: 'string', size: 64, required: true },
      { key: 'recipientId', type: 'string', size: 64, required: true },
      { key: 'kind', type: 'string', size: 40, required: true },
      { key: 'title', type: 'string', size: 200, required: true },
      { key: 'body', type: 'string', size: 600 },
      { key: 'link', type: 'string', size: 300 },
      { key: 'projectId', type: 'string', size: 64 },
      { key: 'recordId', type: 'string', size: 64 },
      { key: 'actorId', type: 'string', size: 64 },
      { key: 'readAt', type: 'datetime' },
    ],
    indexes: [
      { key: 'idx_recipient', type: 'key', attrs: ['recipientId'] },
      { key: 'idx_recipient_read', type: 'key', attrs: ['recipientId', 'readAt'] },
    ],
  },
]);

module.exports = { NOTIFICATION_COLLECTION_IDS, NOTIFICATION_COLLECTION_DEFINITIONS };
