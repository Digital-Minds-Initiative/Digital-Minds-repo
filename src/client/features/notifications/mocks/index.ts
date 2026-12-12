import { findMockActor, getMockDb } from '@/client/mocks/db';
import { mockEndpoint, mockError } from '@/client/mocks/endpoint';
import { DEV_ACTOR_COOKIE } from '@/shared/contracts/auth';
import {
  listNotificationsEndpoint,
  markNotificationsReadEndpoint,
  type Notification,
} from '@/shared/contracts/notifications';

/** Notes per person, kept for the life of the page. A first visit starts with one so the bell shows. */
const notesByUser = new Map<string, Notification[]>();

function notesOf(userId: string): Notification[] {
  let notes = notesByUser.get(userId);
  if (!notes) {
    notes = [
      {
        id: `00000000-0000-7000-8000-${userId.slice(-12).padStart(12, '0')}`,
        kind: 'POINTS_ADDED',
        params: { club: 'نادي العقول الرقمية', amount: 20, reason: 'حضور ورشة التعريف' },
        createdAt: new Date().toISOString(),
        readAt: null,
      },
    ];
    notesByUser.set(userId, notes);
  }
  return notes;
}

function actorOf(cookies: Record<string, string>) {
  return findMockActor(getMockDb(), cookies[DEV_ACTOR_COOKIE]);
}

export const notificationsHandlers = [
  mockEndpoint(listNotificationsEndpoint, ({ cookies, query }) => {
    const actor = actorOf(cookies);
    if (!actor) return mockError('UNAUTHENTICATED');
    const notes = notesOf(actor.user.id);
    return {
      items: notes.slice(0, query.limit),
      unreadCount: notes.filter((note) => note.readAt === null).length,
    };
  }),

  mockEndpoint(markNotificationsReadEndpoint, ({ cookies, body }) => {
    const actor = actorOf(cookies);
    if (!actor) return mockError('UNAUTHENTICATED');
    const notes = notesOf(actor.user.id);
    const ids = body.ids === undefined ? null : new Set(body.ids);
    const now = new Date().toISOString();
    for (const note of notes) {
      if (note.readAt === null && (ids === null || ids.has(note.id))) note.readAt = now;
    }
    return { unreadCount: notes.filter((note) => note.readAt === null).length };
  }),
];
