import { GroupField } from 'payload'
import { editorial } from '@/fields/editorial'
import { webUrlField } from '@/fields/webUrl'

/**
 * What a visit costs and where to buy it, shown on the museum's Info tab only
 * once the museum wrote it. Never required: the site's new-museum form doesn't
 * ask for it, and a required label made every creation fail.
 */
export const TicketInfo: GroupField = {
  name: 'ticketInfo',
  type: 'group',
  required: false,
  fields: [
    editorial({ name: 'label', type: 'text', required: false }),
    webUrlField({ name: 'url', required: false }),
  ],
}
