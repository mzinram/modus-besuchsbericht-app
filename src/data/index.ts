import { getContext } from '@microsoft/power-apps/app';
import { appConfig } from '../config/appConfig';
import type { DataProvider } from './provider';
import { demoProvider } from './demoProvider';
import { dataverseProvider } from './dataverse/dataverseProvider';

export interface HostInfo {
  inPowerApps: boolean;
  userName?: string;
  environmentId?: string;
}

/** Prüft, ob die App im Power-Apps-Host läuft (mit Timeout, damit lokal nichts hängt). */
export async function detectHost(): Promise<HostInfo> {
  try {
    const ctx = await Promise.race([
      getContext(),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), 2500)),
    ]);
    return { inPowerApps: true, userName: ctx.user.fullName, environmentId: ctx.app.environmentId };
  } catch {
    return { inPowerApps: false };
  }
}

export function selectProvider(host: HostInfo): DataProvider {
  return appConfig.dataMode === 'dataverse' && host.inPowerApps ? dataverseProvider : demoProvider;
}
