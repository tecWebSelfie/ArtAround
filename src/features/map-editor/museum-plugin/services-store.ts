import { create } from 'zustand'
import type { ServiceType } from './service-node'

type MuseumMarkersState = {
  /**
   * Service type the map-editor toolbar last asked the panel to scroll to
   * (the panel lists every type and clears this once scrolled). Kept in a tiny store because the toolbar
   * (`sceneOverlay`) and the panel (`sidebarTabs`) are mounted as siblings by
   * the Pascal editor and cannot share React state directly.
   */
  selectedService: ServiceType | null
  selectService: (service: ServiceType | null) => void
}

export const useMuseumMarkersStore = create<MuseumMarkersState>((set) => ({
  selectedService: null,
  selectService: (selectedService) => set({ selectedService }),
}))
