/**
 * Pins the CSPRNG-backed generators: Permit2 nonces and session tokens must
 * never come from Math.random().
 */

import { describe, it, expect, vi, afterEach } from "vitest";
import { Permit2Service } from "../../../src/services/executor/permit2.js";

describe("Permit2Service.generateNonce", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const service = new Permit2Service({} as never, 1);

  it("returns 256-bit nonces that do not collide", () => {
    const seen = new Set<bigint>();
    for (let i = 0; i < 500; i++) {
      seen.add(service.generateNonce());
    }
    expect(seen.size).toBe(500);
    const max = 1n << 256n;
    for (const nonce of seen) {
      expect(nonce >= 0n && nonce < max).toBe(true);
    }
  });

  it("does not depend on Math.random or the clock", () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    vi.useFakeTimers();
    vi.setSystemTime(0);
    try {
      const a = service.generateNonce();
      const b = service.generateNonce();
      expect(a).not.toBe(b);
      expect(random).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("uses the high bits, not only a timestamp prefix", () => {
    const nonce = service.generateNonce();
    expect(nonce >> 64n).not.toBe(0n);
  });
});
