import type { AnyNodeDefinition, Plugin } from '@pascal-app/core'
import { ExitEntranceDefinition } from './exit-entrance-definition'
import { MUSEUM_PLUGIN_ID } from './plugin-id'
import { ServiceDefinition } from './service-definition'

export const museumPlugin: Plugin = {
  id: MUSEUM_PLUGIN_ID,
  apiVersion: 1,
  // Plugin registration erases each node's concrete schema type; ParametricDescriptor callbacks make NodeDefinition invariant.
  nodes: [ServiceDefinition as AnyNodeDefinition, ExitEntranceDefinition as AnyNodeDefinition],
}
