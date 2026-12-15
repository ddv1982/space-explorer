import type { SaveSlotId, SaveSlotViewModel } from '@/systems/SaveSlotStorage';
import type { GameplayDifficultyTier } from '@/config/gameplayDifficulty';
import type { VisualQualityTier } from '@/config/visualQuality';
import type { ShipSystems, ShipSystemSlot } from '@/config/shipSystems';
import type { FlightActions } from '@/ui/checkpoints';

export interface PauseOverlayHandlers extends FlightActions {
  onResume: () => void;
  onMainMenu: () => void;
  onSaveSlot: (slotId: SaveSlotId, savedAt: string | null) => void;
  onSelectDifficulty: (tier: GameplayDifficultyTier) => boolean;
  onSelectQuality: (tier: VisualQualityTier) => boolean;
  onCycleSystem: (slot: ShipSystemSlot) => void;
}

export interface PauseOverlayState {
  visible: boolean;
  canResume: boolean;
  canSave: boolean;
  storageAvailable: boolean;
  saveSlots: SaveSlotViewModel[];
  /** The run's ship systems; the SYSTEMS tab shows only when one is picked. */
  systems: ShipSystems;
  campaign: boolean;
  /** From sector 3 the swap key borrows a special gun; the controls hint names it. */
  specialGuns: boolean;
  statusMessage: string;
  statusOk?: boolean;
}

export type PauseSubview = 'checkpoints' | 'systems' | 'settings';
