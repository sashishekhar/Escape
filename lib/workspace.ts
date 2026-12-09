import type { PrismaClient } from "../generated/prisma/client";

/**
 * Workspace scoping. Every user-owned row (Item, Attempt, Review, Setting) belongs to a Workspace.
 * The live database has one per account (the original owner's is "owner"); the demo database has one per demo session.
 *
 * App code never queries user-owned models through a bare PrismaClient: it gets a client from
 * `scopedClient(base, workspaceId)` (via lib/identity.ts), which writes the trusted workspaceId into
 * every query's `where` and every created row, and refuses anything it doesn't know how to scope.
 * The workspaceId always comes from the server-side identity, never from the request.
 */

export const OWNER_WORKSPACE_ID = "owner";

/** Models that carry workspaceId. Workspace and DemoSession are not reachable through a scoped client. */
export const SCOPED_MODELS = ["Item", "Attempt", "Review", "Setting"] as const;

const WHERE_OPS = new Set([
  "findUnique",
  "findUniqueOrThrow",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "count",
  "aggregate",
  "groupBy",
  "delete",
  "deleteMany",
]);
const UPDATE_OPS = new Set(["update", "updateMany", "updateManyAndReturn"]);
const CREATE_MANY_OPS = new Set(["createMany", "createManyAndReturn"]);

export class ScopeError extends Error {}

type Args = Record<string, unknown> & { where?: Record<string, unknown>; data?: unknown; create?: unknown; update?: unknown };

function withWorkspace(where: unknown, workspaceId: string): Record<string, unknown> {
  // Spread last, so a workspaceId the caller passed (from anywhere) is overwritten by the trusted one.
  // Unique lookups stay valid: Prisma accepts extra filters next to a unique field in findUnique/update/delete.
  return { ...((where as Record<string, unknown>) ?? {}), workspaceId };
}

function assertNoWorkspaceChange(data: unknown) {
  if (data && typeof data === "object" && "workspaceId" in data) throw new ScopeError("Rows can't move between workspaces");
}

function stamp(data: unknown, workspaceId: string): Record<string, unknown> {
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new ScopeError("Unexpected create data");
  return { ...(data as Record<string, unknown>), workspaceId };
}

/**
 * Pure: the arguments a scoped query runs with. Exported for tests (lib/workspace.test.ts).
 * Throws ScopeError for unknown models/operations, so a new kind of query fails closed instead of leaking.
 */
export function scopeArgs(model: string, operation: string, args: Args | undefined, workspaceId: string): Args {
  if (!workspaceId) throw new ScopeError("Missing workspace");
  if (!(SCOPED_MODELS as readonly string[]).includes(model)) throw new ScopeError(`${model} isn't available in a workspace scope`);
  const a: Args = { ...(args ?? {}) };

  if (WHERE_OPS.has(operation)) {
    a.where = withWorkspace(a.where, workspaceId);
    return a;
  }
  if (UPDATE_OPS.has(operation)) {
    assertNoWorkspaceChange(a.data);
    a.where = withWorkspace(a.where, workspaceId);
    return a;
  }
  if (operation === "create") {
    a.data = stamp(a.data, workspaceId);
    return a;
  }
  if (CREATE_MANY_OPS.has(operation)) {
    const rows = Array.isArray(a.data) ? a.data : [a.data];
    a.data = rows.map((r) => stamp(r, workspaceId));
    return a;
  }
  if (operation === "upsert") {
    assertNoWorkspaceChange(a.update);
    a.where = withWorkspace(a.where, workspaceId);
    a.create = stamp(a.create, workspaceId);
    return a;
  }
  throw new ScopeError(`${model}.${operation} isn't supported in a workspace scope`);
}

/** A client whose Item/Attempt/Review/Setting queries only ever see and write `workspaceId`. */
export function scopedClient(base: PrismaClient, workspaceId: string) {
  return base.$extends({
    name: "workspace-scope",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          return query(scopeArgs(model, operation, args as Args, workspaceId) as typeof args);
        },
      },
    },
  });
}

export type ScopedClient = ReturnType<typeof scopedClient>;

/** What data functions need: the four scoped models. Both a ScopedClient and its transaction client satisfy it. */
export type Db = Pick<ScopedClient, "item" | "attempt" | "review" | "setting">;
