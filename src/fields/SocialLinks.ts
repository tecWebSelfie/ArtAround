import { ArrayField } from 'payload'
import { webUrlField } from '@/fields/webUrl'

export const SocialLinks: ArrayField = {
  name: 'socials',
  type: 'array',
  required: false,
  fields: [
    {
      name: 'platform',
      type: 'text',
      required: true,
    },
    webUrlField({ name: 'url', required: true }),
  ],
}
