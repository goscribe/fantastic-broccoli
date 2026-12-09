"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchStudySessions } from "@/lib/api/study";
import { studySessionApi } from "@/lib/api/study-session";
import { carryOnSessions, FOLLOW_ON_POLL_MS, wantsFollowOnPregen, type FollowOnPregen } from "@/lib/follow-on";

/** Shared by the session page (asks while the Quick 5 is answered) and its end screen (asks again until it is written). */
export const followOnKey = (sessionId: string) => ["follow-on", sessionId] as const;

/** Never in the way: an older server (no such call) or any failure is "nothing pregenerated". */
const askFollowOn = (sessionId: string): Promise<FollowOnPregen | null> =>
  studySessionApi.pregenerateFollowOn(sessionId).catch(() => null);

/**
 * On a Quick 5's page, once its questions are on screen: ask the server to
 * write the follow-on while the student answers (lib/follow-on.ts), unless
 * the subject already has an unfinished full session to carry on with.
 */
export function useFollowOnPregen(input: {
  sessionId: string;
  workspaceId: string;
  quickStart: boolean;
  studyOnly: boolean;
  planReady: boolean;
}): void {
  const relevant = input.quickStart && !input.studyOnly && input.planReady;
  const [now] = useState(() => Date.now());
  const { data: sessions } = useQuery({
    queryKey: ["study-sessions", input.workspaceId],
    queryFn: () => fetchStudySessions(input.workspaceId),
    enabled: relevant,
    staleTime: 60_000,
  });
  const want = wantsFollowOnPregen({
    ...input,
    hasOpenFullSession: sessions ? !!carryOnSessions(sessions, input.sessionId, now).resume : undefined,
  });
  useQuery({
    queryKey: followOnKey(input.sessionId),
    queryFn: () => askFollowOn(input.sessionId),
    enabled: want,
    staleTime: Infinity,
    retry: false,
  });
}

/**
 * The end screen's view of the follow-on: asked again on arrival (it may be
 * written by now) and every few seconds until it is. Undefined while asked;
 * null when nothing is pregenerated.
 */
export function useFollowOn(sessionId: string, enabled: boolean) {
  return useQuery({
    queryKey: followOnKey(sessionId),
    queryFn: () => askFollowOn(sessionId),
    enabled,
    staleTime: 0,
    retry: false,
    refetchInterval: (query) => (query.state.data && !query.state.data.ready ? FOLLOW_ON_POLL_MS : false),
  });
}
