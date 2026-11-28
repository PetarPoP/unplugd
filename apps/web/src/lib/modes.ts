// Game modes shown on /modes. Add a mode here, then add its texts under
// `modes.items.<id>` in every language file.
import type { ComponentType } from 'react'
import { BoltIcon, PhoneOffBigIcon } from '../components/icons'

export type ModeId = 'sot' | 'sotDuel'

export interface GameMode {
  id: ModeId
  /** `active` modes can be played now, `soon` modes are listed as coming soon. */
  status: 'active' | 'soon'
  Icon: ComponentType<{ size?: number }>
  /** Icon color for a `soon` card, as a token utility. */
  tint: string
  /** Where "Play" goes, for active modes. */
  play?: '/challenge/new'
}

export const gameModes: readonly GameMode[] = [
  { id: 'sot', status: 'active', Icon: PhoneOffBigIcon, tint: 'text-green', play: '/challenge/new' },
  { id: 'sotDuel', status: 'soon', Icon: BoltIcon, tint: 'text-violet' },
]
