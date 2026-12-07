import { describe, expect, it } from "vitest";
import { ScopeError, scopeArgs } from "./workspace";

const A = "ws-a";

describe("scopeArgs", () => {
  it.each(["findUnique", "findUniqueOrThrow", "findFirst", "findFirstOrThrow", "findMany", "count", "aggregate", "groupBy", "delete", "deleteMany"])(
    "adds the workspace to %s",
    (op) => {
      expect(scopeArgs("Item", op, { where: { id: "x" } }, A).where).toEqual({ id: "x", workspaceId: A });
    }
  );

  it("scopes queries with no where at all", () => {
    expect(scopeArgs("Setting", "findFirst", undefined, A)).toEqual({ where: { workspaceId: A } });
    expect(scopeArgs("Attempt", "findMany", { select: { id: true } }, A)).toEqual({ select: { id: true }, where: { workspaceId: A } });
  });

  it("overwrites a workspaceId the caller supplied (it can't come from the request)", () => {
    expect(scopeArgs("Item", "findMany", { where: { workspaceId: "ws-b" } }, A).where).toEqual({ workspaceId: A });
    expect(scopeArgs("Item", "create", { data: { title: "t", workspaceId: "ws-b" } }, A).data).toEqual({ title: "t", workspaceId: A });
  });

  it("stamps created rows", () => {
    expect(scopeArgs("Attempt", "create", { data: { itemId: "i" } }, A).data).toEqual({ itemId: "i", workspaceId: A });
    expect(scopeArgs("Item", "createMany", { data: [{ key: "a" }, { key: "b" }] }, A).data).toEqual([
      { key: "a", workspaceId: A },
      { key: "b", workspaceId: A },
    ]);
    const up = scopeArgs("Setting", "upsert", { where: { id: 1 }, create: { startDate: "d" }, update: {} }, A);
    expect(up.where).toEqual({ id: 1, workspaceId: A });
    expect(up.create).toEqual({ startDate: "d", workspaceId: A });
  });

  it("scopes updates and refuses to move rows between workspaces", () => {
    expect(scopeArgs("Item", "update", { where: { id: "x" }, data: { title: "t" } }, A).where).toEqual({ id: "x", workspaceId: A });
    expect(scopeArgs("Review", "updateMany", { where: { status: "PENDING" }, data: { step: 1 } }, A).where).toEqual({ status: "PENDING", workspaceId: A });
    expect(() => scopeArgs("Item", "update", { where: { id: "x" }, data: { workspaceId: "ws-b" } }, A)).toThrow(ScopeError);
    expect(() => scopeArgs("Item", "updateMany", { data: { workspaceId: "ws-b" } }, A)).toThrow(ScopeError);
    expect(() => scopeArgs("Setting", "upsert", { where: {}, create: {}, update: { workspaceId: "ws-b" } }, A)).toThrow(ScopeError);
  });

  it("fails closed for models and operations it doesn't know", () => {
    expect(() => scopeArgs("Workspace", "findMany", {}, A)).toThrow(ScopeError);
    expect(() => scopeArgs("DemoSession", "findFirst", {}, A)).toThrow(ScopeError);
    expect(() => scopeArgs("Item", "findRaw", {}, A)).toThrow(ScopeError);
    expect(() => scopeArgs("Item", "somethingNew", {}, A)).toThrow(ScopeError);
    expect(() => scopeArgs("Item", "findMany", {}, "")).toThrow(ScopeError);
  });

  it("doesn't mutate the caller's arguments", () => {
    const args = { where: { id: "x" } };
    scopeArgs("Item", "findMany", args, A);
    expect(args).toEqual({ where: { id: "x" } });
  });
});
