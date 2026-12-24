import { create } from 'zustand';

import type { EnergyLevel, FaithPractice, Profile } from './repo';

interface ProfileState extends Profile {
  faithPractice: FaithPractice | null;
  /** Ids of chosen culture packs. */
  culturePacks: string[];
}

/** In-memory copy of the profile, filled when the database opens. */
export const useProfile = create<ProfileState>(() => ({
  energyLevel: null as EnergyLevel | null,
  reasons: [],
  onboardingDone: false,
  faithPractice: null,
  culturePacks: [],
}));

interface SessionState {
  /** Days since the app was last opened, measured once at start. Zero after it is acknowledged. */
  returnGapDays: number;
}

export const useSession = create<SessionState>(() => ({ returnGapDays: 0 }));

/** From this many days away, Today greets the person back. */
export const RETURN_GAP_DAYS = 3;
