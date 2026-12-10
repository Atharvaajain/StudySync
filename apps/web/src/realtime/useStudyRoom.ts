/**
 * Presence in the Phase 0 prototype room on the app's shared socket.
 *
 * - Joins on mount and after every reconnect (presence is per socket).
 * - Leaving the room SCREEN ends this socket's presence only (ARCHITECTURE §11.3: the room stays
 *   live while it is open on another tab or device): the shared socket reconnects without a
 *   room. The explicit "Exit room" button sends `leave_room` (all of my sockets). Neither
 *   changes membership: leaving a room for good is the dashboard's "Leave" (D-8), which
 *   arrives here as `member_removed`.
 * - Member statuses are each member's OWN timer status. There is no room timer (R1/R2).
 * - Stale member pushes are dropped by version (§12.5).
 */
import { useCallback, useEffect, useReducer, useRef } from 'react';
import type { MemberStatusDto, RoomDto } from '@studysync/shared';
import { useAuth } from '../auth/AuthContext';
import { serverClock } from '../lib/serverClock';
import { useRealtime } from './RealtimeProvider';

export interface RoomState {
  inRoom: boolean;
  room: RoomDto | null;
  members: Record<string, MemberStatusDto>;
  error: string | null;
  /** Code of the last join error (NOT_FOUND = not a member / no such room). */
  errorCode: string | null;
  /** I left this room for good (D-8), here or on another device. */
  removed: boolean;
}

type Action =
  | { type: 'joined'; room: RoomDto; members: MemberStatusDto[] }
  | { type: 'left' }
  | { type: 'member'; member: MemberStatusDto }
  | { type: 'member_offline'; userId: string }
  | { type: 'member_removed'; userId: string }
  | { type: 'removed' }
  | { type: 'error'; error: string | null; code?: string | null };

const initialState: RoomState = {
  inRoom: false,
  room: null,
  members: {},
  error: null,
  errorCode: null,
  removed: false,
};

function mergeMember(
  members: Record<string, MemberStatusDto>,
  member: MemberStatusDto,
): Record<string, MemberStatusDto> {
  const existing = members[member.user.id];
  if (existing && existing.version > member.version) return members;
  return { ...members, [member.user.id]: member };
}

function reducer(state: RoomState, action: Action): RoomState {
  switch (action.type) {
    case 'joined': {
      let members: Record<string, MemberStatusDto> = {};
      for (const m of action.members) members = mergeMember(members, m);
      // Keep any newer pushes that arrived before the snapshot.
      for (const m of Object.values(state.members)) members = mergeMember(members, m);
      return { ...state, inRoom: true, room: action.room, members, error: null, errorCode: null };
    }
    case 'left':
      return { ...state, inRoom: false };
    case 'member':
      return { ...state, members: mergeMember(state.members, action.member) };
    case 'member_offline': {
      const existing = state.members[action.userId];
      if (!existing) return state;
      return {
        ...state,
        members: {
          ...state.members,
          [action.userId]: {
            ...existing,
            status: 'OFFLINE',
            breakEndsAt: null,
            reconnecting: false,
          },
        },
      };
    }
    case 'member_removed': {
      if (!state.members[action.userId]) return state;
      const members = { ...state.members };
      delete members[action.userId];
      return { ...state, members };
    }
    case 'removed':
      return { ...state, inRoom: false, removed: true };
    case 'error':
      return { ...state, error: action.error, errorCode: action.code ?? null };
  }
}

export function useStudyRoom(roomId: string) {
  const { socket, call, applySession } = useRealtime();
  const myId = useAuth().user?.id ?? null;
  const [state, dispatch] = useReducer(reducer, initialState);
  const wantInRoom = useRef(true);

  const join = useCallback(async () => {
    wantInRoom.current = true;
    const sentAt = Date.now();
    const res = await call('join_room', { roomId });
    if (res.ok) {
      serverClock.sampleRoundTrip(sentAt, res.data.serverNow, Date.now());
      dispatch({ type: 'joined', room: res.data.room, members: res.data.members });
      applySession(res.data.session);
    } else {
      dispatch({ type: 'error', error: res.error.message, code: res.error.code });
    }
  }, [call, roomId, applySession]);

  useEffect(() => {
    if (!socket) return;
    const onConnect = () => {
      if (wantInRoom.current) void join();
    };
    const onMember = ({ roomId: r, member }: { roomId: string; member: MemberStatusDto }) => {
      if (r === roomId) dispatch({ type: 'member', member });
    };
    const onLeft = ({ roomId: r, userId }: { roomId: string; userId: string }) => {
      if (r === roomId) dispatch({ type: 'member_offline', userId });
    };
    const onRemoved = ({ roomId: r, userId }: { roomId: string; userId: string }) => {
      if (r !== roomId) return;
      if (userId === myId) {
        wantInRoom.current = false; // the server already ended this socket's presence
        dispatch({ type: 'removed' });
      } else {
        dispatch({ type: 'member_removed', userId });
      }
    };
    socket.on('connect', onConnect);
    socket.on('member_joined', onMember);
    socket.on('status_changed', onMember);
    socket.on('member_left', onLeft);
    socket.on('member_removed', onRemoved);
    if (socket.connected) onConnect();
    return () => {
      socket.off('connect', onConnect);
      socket.off('member_joined', onMember);
      socket.off('status_changed', onMember);
      socket.off('member_left', onLeft);
      socket.off('member_removed', onRemoved);
      // Leaving the screen: this socket stops showing the room (reconnect without a room).
      if (socket.connected && wantInRoom.current) {
        socket.disconnect();
        socket.connect();
      }
    };
  }, [socket, roomId, join, myId]);

  const leave = useCallback(async () => {
    wantInRoom.current = false;
    const res = await call('leave_room', { roomId });
    if (res.ok) dispatch({ type: 'left' });
  }, [call, roomId]);

  return {
    state,
    join,
    leave,
    dismissError: () => dispatch({ type: 'error', error: null }),
  };
}
