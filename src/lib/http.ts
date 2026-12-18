import { NextResponse } from "next/server";
import { requireUserId, Unauthorized } from "./auth";
export const json = (data: unknown, status = 200) => NextResponse.json(data, { status });
export const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Wrap a route handler so it receives the signed-in user id (email); 401 otherwise. */
export function withUser<A extends unknown[]>(fn: (userId: string, ...args: A) => Promise<Response> | Response) {
  return async (...args: A): Promise<Response> => {
    let uid: string;
    try {
      uid = await requireUserId();
    } catch (e) {
      if (e instanceof Unauthorized) return bad("sign in required", 401);
      throw e;
    }
    return fn(uid, ...args);
  };
}
