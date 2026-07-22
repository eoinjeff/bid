import { Router } from 'express'
import { getPod } from '../solid/pod-provisioner.js'
import { fetchWebIdDocument } from '../solid/webid-provider.js'

export const identityRoutes = Router()

/**
 * GET /api/identity/:userId/webid — public, unauthenticated. WebID
 * documents MUST be publicly dereferenceable per the Solid spec (any agent
 * needs to be able to resolve a WebID to discover a user's OIDC issuer and
 * storage location), so this route deliberately has no auth middleware.
 */
identityRoutes.get('/:userId/webid', async (req, res) => {
  const pod = await getPod(req.params.userId)
  if (!pod) {
    res.status(404).json({ error: 'Pod not found', code: 'POD_NOT_FOUND' })
    return
  }
  try {
    const turtle = await fetchWebIdDocument(pod.webId)
    res.type('text/turtle').send(turtle)
  } catch {
    res.status(404).json({ error: 'WebID document not found', code: 'WEBID_NOT_FOUND' })
  }
})
