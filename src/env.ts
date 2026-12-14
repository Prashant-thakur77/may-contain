import { getAppContext } from '@forge/api';

/** True only in the development environment. Development-only switches and the dev trigger check this. */
export function isDevelopment(): boolean {
  try {
    return getAppContext().environmentType === 'DEVELOPMENT';
  } catch {
    return false;
  }
}
