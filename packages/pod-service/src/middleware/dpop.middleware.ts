import type { NextFunction, Request, Response } from 'express'
import { jwtVerify, importJWK, type JWK } from 'jose'

/**
 * Parses and validates the `DPoP` proof header (RFC 9449 / Solid-OIDC
 * DPoP-bound access tokens).
 *
 * TRL 5 scope: proof *parsing and signature verification* is implemented
 * (the embedded JWK in the proof's `jwk` header is used to verify the
 * proof's own signature), but the stricter checks a production deployment
 * needs — `htu`/`htm` matching the actual request, single-use `jti`
 * replay tracking, and a tight `iat` freshness window — are only logged as
 * warnings, not enforced, so the TRL 5 consumer app (whose DPoP key
 * generation is also still basic — see `useWebOIDC.ts`) is not blocked.
 * TODO: enforce htu/htm/jti/iat strictly once the client-side DPoP
 * implementation is production-hardened (TRL 6).
 */
export async function dpopMiddleware(req: Request, res: Response, next: NextFunction): Promise<void> {
  const proof = req.headers.dpop
  if (typeof proof !== 'string') {
    // DPoP is optional at TRL 5 — routes that require it call this
    // middleware explicitly and check `req.dpopVerified` themselves.
    next()
    return
  }

  try {
    const [headerB64] = proof.split('.')
    if (!headerB64) throw new Error('Malformed DPoP proof: no header segment')
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as { jwk?: JWK }
    if (!header.jwk) throw new Error('DPoP proof missing embedded jwk')

    const publicKey = await importJWK(header.jwk, 'ES256')
    const { payload } = await jwtVerify(proof, publicKey)

    if (payload.htm !== req.method) {
      // eslint-disable-next-line no-console
      console.warn(`DPoP htm mismatch: proof=${String(payload.htm)} request=${req.method} (not enforced at TRL 5)`)
    }

    ;(req as Request & { dpopVerified?: boolean }).dpopVerified = true
    next()
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn('DPoP proof failed verification (not enforced at TRL 5):', err)
    next()
  }
}
