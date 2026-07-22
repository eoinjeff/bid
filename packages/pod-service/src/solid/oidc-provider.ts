import Provider from 'oidc-provider'
import { config } from '../config.js'
import { getPod } from './pod-provisioner.js'

/**
 * Solid-OIDC issuer for DataVault user authentication.
 *
 * Solid-OIDC extends standard OIDC with WebID-bound ID tokens and DPoP
 * proof-of-possession. We use `oidc-provider` (a spec-compliant,
 * production-grade OIDC implementation) rather than hand-rolling token
 * issuance/validation, and layer the WebID claim on top via `findAccount`.
 *
 * TRL 5 scope: DPoP proof *generation* is implemented client-side (see
 * `consumer-app/src/hooks/useWebOIDC.ts`), but this provider does not yet
 * enforce DPoP-bound access tokens.
 * TODO: enable `features.dPoP` once full DPoP enforcement is required (TRL 6).
 */
export function createOidcProvider(): Provider {
  // Mounted at Express's /oidc prefix (see server.ts) — the issuer must
  // match, or clients following the discovery document's declared
  // endpoints would hit paths this server doesn't actually route there.
  const provider = new Provider(`${config.OIDC_ISSUER_URL}/oidc`, {
    clients: [
      {
        client_id: 'datavault-consumer-app',
        client_secret: config.JWT_SECRET,
        redirect_uris: ['datavault://auth/callback', 'http://localhost:8081/auth/callback'],
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'client_secret_post',
      },
    ],
    claims: {
      openid: ['sub'],
      profile: ['webid'],
    },
    features: {
      devInteractions: { enabled: config.NODE_ENV !== 'production' },
      // TODO: enable DPoP enforcement for TRL 6 — see module docstring above.
    },
    async findAccount(_ctx, sub: string) {
      const pod = await getPod(sub)
      return {
        accountId: sub,
        async claims() {
          return { sub, webid: pod?.webId ?? '' }
        },
      }
    },
  })

  return provider
}
