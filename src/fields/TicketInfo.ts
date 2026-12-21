import { GroupField } from 'payload'
import { editorial } from '@/fields/editorial'
import { webUrlField } from '@/fields/webUrl'

export const TicketInfo: GroupField = {
  name: 'ticketInfo',
  type: 'group',
  required: false,
  fields: [
    editorial({ name: 'label', type: 'text', required: true }),
    webUrlField({ name: 'url', required: false }),
  ],
}
