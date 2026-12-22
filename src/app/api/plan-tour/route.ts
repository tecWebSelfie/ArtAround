/**
 * `POST /api/plan-tour`: "Plan my visit", the model picks contents from the
 * museum's free catalog and the result is saved as a normal generated tour.
 * Feature: Planned visit (docs/planned-visits.md), called by
 * `features/plan-visit/hooks/use-plan-visit.ts`.
 */

import { toMinutes } from '@/lib/duration'
import config from '@/payload.config'
import { ambiguousRoomFloor, museumRooms, roomAt } from '@/features/museums/lib/museum-rooms'
import { getT } from '@/i18n.server'
import { lockedMuseumId } from '@/features/museums/lib/museum-mode'
import {
  collectMuseumMarkers,
  mapNodes,
  placedEntrances,
} from '@/features/map-editor/museum-plugin/markers-in-map'
import { isLocked } from '@/features/checkout/lib/price'
import { allowRequest } from '@/lib/rate-limit'
import { asViewer, getSession } from '@/features/auth/lib/session'
import { orderStops } from '@/features/tours/lib/tour-order'
import {
  clipText,
  fitTimeBudget,
  PlanRequest,
  planPrompt,
  planRequestKey,
  WALK_MINUTES_PER_STOP,
  type PlanCandidate,
  type PlannedTour,
} from '@/features/plan-visit/lib/tour-plan'
import { languageName, normalizeLocale } from '@/features/translation/lib/localized'
import type { Content, Object as MuseumObject, Tour } from '@/payload-types'
import { textModel } from '@/features/ai/lib/ai-models'
