import { Router, type Response } from 'express'
import { z } from 'zod'
import { PodServiceError } from '../config.js'
import { grantAccess, revokeAccess, listActiveGrants, getConsentLog } from '../solid/acl-manager.js'
import { authMiddleware } from '../middleware/auth.middleware.js'

export const consentRoutes = Router()

const GrantRequestSchema = z.object({
  userId: z.string().min(1),
  grantedTo: z.string().url(),
  grantedFields: z.array(z.string().min(1)).min(1),
  modes: z.array(z.enum(['Read', 'Write', 'Append'])).min(1),
  validForHours: z.number().positive().max(24 * 30).default(1),
  purpose: z.string().min(1).max(500),
})

function handleError(err: unknown, res: Response): void {
  if (err instanceof PodServiceError) {
    res.status(err.httpStatus).json({ error: err.message, code: err.code, details: err.details })
    return
  }
  // eslint-disable-next-line no-console
  console.error(err)
  res.status(500).json({ error: 'Internal server error', code: 'INTERNAL_ERROR' })
}

/** POST /api/consent/grant */
consentRoutes.post('/grant', authMiddleware, async (req, res) => {
  const parsed = GrantRequestSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid request body', code: 'VALIDATION_ERROR', details: parsed.error.flatten() })
    return
  }
  try {
    const expiresAt = new Date(Date.now() + parsed.data.validForHours * 60 * 60 * 1000)
    // grantAccess looks up the pod itself (and throws PodServiceError
    // POD_NOT_FOUND, handled below) — no need to pre-fetch it here too.
    const grant = await grantAccess({
      userId: parsed.data.userId,
      granteeWebId: parsed.data.grantedTo,
      resourcePaths: parsed.data.grantedFields,
      modes: parsed.data.modes,
      expiresAt,
      purpose: parsed.data.purpose,
    })
    res.status(201).json(grant)
  } catch (err) {
    handleError(err, res)
  }
})

/** DELETE /api/consent/:tokenId */
consentRoutes.delete('/:tokenId', authMiddleware, async (req, res) => {
  try {
    await revokeAccess(req.params.tokenId as string)
    res.status(204).send()
  } catch (err) {
    handleError(err, res)
  }
})

/** GET /api/consent/:userId/active */
consentRoutes.get('/:userId/active', authMiddleware, async (req, res) => {
  try {
    const grants = await listActiveGrants(req.params.userId as string)
    res.json({ grants })
  } catch (err) {
    handleError(err, res)
  }
})

/** GET /api/consent/:userId/log — paginated audit log. */
consentRoutes.get('/:userId/log', authMiddleware, async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 50, 200)
    const offset = Math.max(Number(req.query.offset) || 0, 0)
    const log = await getConsentLog(req.params.userId as string, { limit, offset })
    res.json(log)
  } catch (err) {
    handleError(err, res)
  }
})
