import { createNavigationContainerRef } from '@react-navigation/native';
import type { SignedInStackParamList } from './types';

/** For navigating from outside a screen, e.g. when a notification is tapped. */
export const navigationRef =
  createNavigationContainerRef<SignedInStackParamList>();
