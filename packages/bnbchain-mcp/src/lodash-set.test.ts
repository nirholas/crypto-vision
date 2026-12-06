import { afterEach, describe, expect, it } from "vitest";
import set from "lodash.set";

describe("lodash.set resolution (GHSA-p6mc-m468-83gw)", () => {
  afterEach(() => {
    delete (Object.prototype as Record<string, unknown>).polluted;
  });

  it("does not write through __proto__ paths", () => {
    set({}, "__proto__.polluted", "yes");
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("does not write through constructor.prototype paths", () => {
    set({}, "constructor.prototype.polluted", "yes");
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("still sets nested values and creates arrays for index paths", () => {
    const target: Record<string, unknown> = {};
    set(target, "a.b[1].c", 5);
    expect(target).toEqual({ a: { b: [undefined, { c: 5 }] } });
  });
});
