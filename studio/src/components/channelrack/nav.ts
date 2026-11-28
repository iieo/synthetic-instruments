import { useSession } from '@/lib/store/session';
import { useWindows } from '../shell/windows';

export const openInPianoRoll = (channelId: string) => {
  useSession.getState().selectChannel(channelId);
  useWindows.getState().open('pianoRoll');
};
