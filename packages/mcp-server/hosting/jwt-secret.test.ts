import { describe, it, expect, vi } from "vitest"
import { resolveJwtSecret, MIN_JWT_SECRET_LENGTH } from "./jwt-secret"

const logger = () => ({ warn: vi.fn(), error: vi.fn() })

describe("resolveJwtSecret", () => {
  it("uses JWT_SECRET when it is at least 32 characters", () => {
    const log = logger()
    const secret = "a".repeat(MIN_JWT_SECRET_LENGTH)
    expect(resolveJwtSecret({ JWT_SECRET: secret }, log)).toBe(secret)
    expect(log.warn).not.toHaveBeenCalled()
    expect(log.error).not.toHaveBeenCalled()
  })

  it("keeps a short configured secret but warns", () => {
    const log = logger()
    expect(resolveJwtSecret({ JWT_SECRET: "short" }, log)).toBe("short")
    expect(log.warn).toHaveBeenCalledOnce()
  })

  it("never returns the old published default when nothing is configured", () => {
    const log = logger()
    const secret = resolveJwtSecret({}, log)
    expect(secret).not.toBe("agenti-mcp-hosting-secret-change-in-production")
    expect(secret.length).toBeGreaterThanOrEqual(MIN_JWT_SECRET_LENGTH)
    expect(log.warn).toHaveBeenCalledOnce()
  })

  it("generates a different random secret per call and logs an error in production", () => {
    const log = logger()
    const a = resolveJwtSecret({ NODE_ENV: "production" }, log)
    const b = resolveJwtSecret({ NODE_ENV: "production" }, log)
    expect(a).not.toBe(b)
    expect(log.error).toHaveBeenCalledTimes(2)
  })
})
