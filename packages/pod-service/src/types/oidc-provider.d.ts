/**
 * `oidc-provider` ships no bundled type declarations and there is no
 * `@types/oidc-provider` package. This is a minimal ambient declaration
 * covering the surface `solid/oidc-provider.ts` actually uses — expand it
 * if more of the library's API is needed later.
 */
declare module 'oidc-provider' {
  export interface AccountClaims {
    sub: string
    [claim: string]: unknown
  }

  export interface Account {
    accountId: string
    claims(): Promise<AccountClaims> | AccountClaims
  }

  export interface ClientMetadata {
    client_id: string
    client_secret?: string
    redirect_uris: string[]
    grant_types?: string[]
    response_types?: string[]
    token_endpoint_auth_method?: string
  }

  export interface Configuration {
    clients?: ClientMetadata[]
    claims?: Record<string, string[]>
    features?: Record<string, { enabled: boolean } | Record<string, unknown>>
    findAccount?(ctx: unknown, sub: string): Promise<Account | undefined> | Account | undefined
  }

  export default class Provider {
    constructor(issuer: string, configuration?: Configuration)
    callback(): (req: unknown, res: unknown, next?: unknown) => void
  }
}
