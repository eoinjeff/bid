import { Router, type Response } from 'express'
import { z } from 'zod'
import { VehicleSchema, DriverSchema, ClaimSchema } from '@datavault/shared'
import { PodServiceError } from '../config.js'
import { createPod, getPod, readPodResource, writePodResource, getSessionFetch } from '../solid/pod-provisioner.js'
import { checkAccess } from '../solid/acl-manager.js'
import { authMiddleware, type AuthenticatedRequest } from '../middleware/auth.middleware.js'

export const podRoutes = Router()

const CreatePodSchema = z.object({
  userId: z.string().min(1),
  email: z.string().email(),
  displayName: z.string().min(1).max(200),
})

/**
 * Solid pods otherwise hold arbitrary JSON-LD — pod-service is a generic
 * LDP proxy + consent gate, not a schema-validating ORM for every possible
 * resource. But the well-known DataVault insurance namespace is exactly
 * the data `rfq_builder`'s PII firewall depends on being well-formed
 * (see exchange-service/src/services/rfq_builder.py), so those specific
 * paths get real validation here rather than trusting the caller.
 * Anything outside this map passes through unvalidated.
 */
const KNOWN_PATH_SCHEMAS: Record<string, z.ZodTypeAny> = {
  'insurance/vehicle': VehicleSchema,
  'insurance/drivers': z.object({ drivers: z.array(DriverSchema).min(1) }),
  'insurance/claims': z.object({ claims: z.array(ClaimSchema) }),
}

function handleError(err: unknown, res: Response): void {
  if (err instanceof PodServiceError) {
    res.status(err.httpStatus).json({ error: err.message, code: err.code, details: err.details })
    return
  }
  // eslint-disable-next-line no-console
  console.error(err)
  res.status(500).json({ error: 'Internal server error', code: 'INTERNAL_ERROR' })
}

async function requirePod(userId: string) {
  const pod = await getPod(userId)
  if (!pod) throw new PodServiceError(`Pod not found for user ${userId}`, 'POD_NOT_FOUND', 404)
  return pod
}

/**
 * POST /api/pods — provision a new pod. Deliberately unauthenticated: this
 * is the self-service signup path, and a brand-new user cannot hold a
 * valid internal-service JWT for a pod that doesn't exist yet — there is
 * nothing to mint one against. Every other route in this file requires
 * auth once the pod (and therefore an identity to authenticate as) exists.
 */
podRoutes.post('/', async (req: AuthenticatedRequest, res: Response) => {
  const parsed = CreatePodSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid request body', code: 'VALIDATION_ERROR', details: parsed.error.flatten() })
    return
  }
  try {
    const pod = await createPod(parsed.data.userId, parsed.data.email, parsed.data.displayName)
    res.status(201).json(pod)
  } catch (err) {
    handleError(err, res)
  }
})

/** GET /api/pods/:userId — pod metadata and storage stats. */
podRoutes.get('/:userId', authMiddleware, async (req, res) => {
  try {
    const pod = await requirePod(req.params.userId as string)
    res.json(pod)
  } catch (err) {
    handleError(err, res)
  }
})

/** GET /api/pods/:userId/data/* — consent-gated proxy read to CSS. */
podRoutes.get('/:userId/data/*splat', authMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.params.userId as string
    const pod = await requirePod(userId)
    const path = (req.params.splat as unknown as string[]).join('/')
    const agentWebId = req.auth?.webId ?? pod.webId

    const allowed = await checkAccess(userId, pod.podUrl, pod.webId, path, agentWebId, 'Read')
    if (!allowed) {
      res.status(403).json({ error: 'No active read grant for this resource', code: 'CONSENT_DENIED' })
      return
    }

    const data = await readPodResource(userId, pod.podUrl, path)
    if (data === null) {
      res.status(404).json({ error: 'Resource not found', code: 'RESOURCE_NOT_FOUND' })
      return
    }
    res.json(data)
  } catch (err) {
    handleError(err, res)
  }
})

/** PUT /api/pods/:userId/data/* — consent-gated proxy write to CSS. */
podRoutes.put('/:userId/data/*splat', authMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.params.userId as string
    const pod = await requirePod(userId)
    const path = (req.params.splat as unknown as string[]).join('/')
    const agentWebId = req.auth?.webId ?? pod.webId

    const allowed = await checkAccess(userId, pod.podUrl, pod.webId, path, agentWebId, 'Write')
    if (!allowed) {
      res.status(403).json({ error: 'No active write grant for this resource', code: 'CONSENT_DENIED' })
      return
    }

    const schema = KNOWN_PATH_SCHEMAS[path]
    if (schema) {
      const parsed = schema.safeParse(req.body)
      if (!parsed.success) {
        res
          .status(400)
          .json({ error: 'Invalid request body', code: 'VALIDATION_ERROR', details: parsed.error.flatten() })
        return
      }
    }

    await writePodResource(userId, pod.podUrl, path, req.body as Record<string, unknown>)
    res.status(204).send()
  } catch (err) {
    handleError(err, res)
  }
})

/** DELETE /api/pods/:userId/data/* — owner-only resource delete. */
podRoutes.delete('/:userId/data/*splat', authMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.params.userId as string
    const pod = await requirePod(userId)
    const path = (req.params.splat as unknown as string[]).join('/')

    if (req.auth?.webId !== pod.webId && req.auth?.sub !== userId) {
      res.status(403).json({ error: 'Only the pod owner may delete a resource', code: 'OWNER_ONLY' })
      return
    }

    const authedFetch = await getSessionFetch(userId)
    const delRes = await authedFetch(`${pod.podUrl}${path}`, { method: 'DELETE' })
    if (!delRes.ok && delRes.status !== 404) {
      throw new PodServiceError(`Failed to delete resource: ${delRes.status}`, 'LDP_DELETE_FAILED', 502)
    }
    res.status(204).send()
  } catch (err) {
    handleError(err, res)
  }
})

/**
 * DELETE /api/pods/:userId — GDPR full-account erasure.
 *
 * Deliberately unimplemented at TRL 5 (see docs/trl-roadmap.md and the
 * "WHAT NOT TO BUILD YET" section of the build spec). Safely deleting a
 * pod requires cascading revocation of every outstanding ConsentGrant,
 * notifying any insurer holding an already-released data token, and
 * cancelling any in-flight ASTRA auction referencing this user — none of
 * which exists yet.
 */
podRoutes.delete('/:userId', authMiddleware, (_req, res) => {
  res.status(501).json({
    error: 'GDPR full-account deletion is not implemented at TRL 5',
    code: 'NOT_IMPLEMENTED',
    details: {
      todo:
        'Cascade-revoke all ConsentGrants, notify insurers holding released data tokens, ' +
        'and cancel in-flight ASTRA auctions before allowing pod deletion.',
    },
  })
})
