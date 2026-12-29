/**
 * @format
 */

import { AppRegistry } from 'react-native';
import App from './App';
import { push } from './src/features/notifications/push';
import { name as appName } from './app.json';

// Before the app renders, so notifications that arrive in the background are handled.
push.registerBackgroundHandler();

AppRegistry.registerComponent(appName, () => App);
