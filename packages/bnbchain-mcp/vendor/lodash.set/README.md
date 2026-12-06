# lodash.set (patched shim)

`@bnb-chain/greenfield-js-sdk` depends on `lodash.set@^4.3.2`. That package was
abandoned at 4.3.2, which is vulnerable to prototype pollution
(GHSA-p6mc-m468-83gw) and has no patched release. The root `overrides` entry in
`packages/bnbchain-mcp/package.json` resolves `lodash.set` to this directory
instead. It exports `set` from `lodash` (4.17.19 and later carry the fix), so the
SDK keeps the same function signature.

`src/lodash-set.test.ts` pins the behavior: `__proto__` and
`constructor.prototype` paths are ignored, and normal nested sets still work.

Remove this directory and the override when the Greenfield SDK stops depending
on `lodash.set`.
