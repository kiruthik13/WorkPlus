import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';
import { useAppStore } from '@/stores/useAppStore';
import { NetworkAccessService } from './NetworkAccessService';
import { createNetworkAccessService } from './BackendNetworkAccessService';
import { clearAllProtectedCaches } from '@/services/api/queryClient';
import { NetworkAccessState, NetworkSimulationScenario, NetworkVerificationResult } from './types';

interface NetworkAccessContextValue {
  state: NetworkAccessState;
  result: NetworkVerificationResult | null;
  scenario: NetworkSimulationScenario;
  isAuthorized: boolean;
  isChecking: boolean;
  isSimulatorEnabled: boolean;
  revalidate: () => Promise<NetworkVerificationResult>;
  setScenario: (scenario: NetworkSimulationScenario) => Promise<void>;
  triggerPermissionDenied: (denied: boolean) => Promise<void>;
  triggerSessionExpired: (expired: boolean) => Promise<void>;
  openNetworkSettings: () => void;
}

const NetworkAccessContext = createContext<NetworkAccessContextValue | null>(null);

export function NetworkAccessProvider({
  children,
  service: providedService,
}: {
  children: React.ReactNode;
  service?: NetworkAccessService;
}) {
  const [defaultService] = useState(createNetworkAccessService);
  const service = providedService ?? defaultService;
  const activeUserId = useAppStore((s) => s.activeUserId);
  const setNetworkAuthorized = useAppStore((s) => s.setNetworkAuthorized);
  const hydrate = useAppStore((s) => s.hydrate);

  const [state, setState] = useState<NetworkAccessState>('CHECKING_NETWORK');
  const [scenario, setScenarioState] = useState<NetworkSimulationScenario>(service.getScenario());
  const [result, setResult] = useState<NetworkVerificationResult | null>(null);

  const applyVerificationResult = useCallback(
    async (res: NetworkVerificationResult) => {
      setResult(res);
      setState(res.state);
      setNetworkAuthorized(res.isAuthorized);
      if (res.isAuthorized) {
        await hydrate();
      } else {
        clearAllProtectedCaches();
      }
    },
    [setNetworkAuthorized, hydrate],
  );

  const revalidate = useCallback(async (): Promise<NetworkVerificationResult> => {
    setState('CHECKING_NETWORK');
    const hasSession = Boolean(useAppStore.getState().activeUserId);
    const res = await service.verifyAccess(hasSession);
    await applyVerificationResult(res);
    return res;
  }, [service, applyVerificationResult]);

  useEffect(() => {
    let active = true;
    const hasSession = Boolean(useAppStore.getState().activeUserId);
    service.verifyAccess(hasSession).then((res) => {
      if (active) {
        void applyVerificationResult(res);
      }
    });
    return () => {
      active = false;
    };
  }, [service, applyVerificationResult]);

  useEffect(() => {
    if (result?.state !== 'SESSION_EXPIRED' || activeUserId) return;
    let active = true;
    service.setSessionExpired(false);
    service.verifyAccess(false).then((res) => {
      if (active) {
        void applyVerificationResult(res);
      }
    });
    return () => {
      active = false;
    };
  }, [activeUserId, result?.state, service, applyVerificationResult]);

  useEffect(() => {
    if (service.isSimulatorEnabled || state !== 'SERVER_UNREACHABLE') return;
    const timer = setTimeout(() => { void revalidate(); }, 15000);
    return () => clearTimeout(timer);
  }, [state, service, revalidate]);

  const setScenario = useCallback(
    async (nextScenario: NetworkSimulationScenario) => {
      service.setScenario(nextScenario);
      setScenarioState(service.getScenario());
      await revalidate();
    },
    [service, revalidate],
  );

  const triggerPermissionDenied = useCallback(
    async (denied: boolean) => {
      service.setPermissionDenied(denied);
      await revalidate();
    },
    [service, revalidate],
  );

  const triggerSessionExpired = useCallback(
    async (expired: boolean) => {
      service.setSessionExpired(expired);
      await revalidate();
    },
    [service, revalidate],
  );

  const openNetworkSettings = useCallback(() => {
    if (Platform.OS !== 'web') {
      Linking.openSettings().catch(() => {});
    }
  }, []);

  const isAuthorized = service.isAuthorizedState(state);

  return (
    <NetworkAccessContext.Provider
      value={{
        state,
        result,
        scenario,
        isAuthorized,
        isChecking: state === 'CHECKING_NETWORK',
        isSimulatorEnabled: service.isSimulatorEnabled,
        revalidate,
        setScenario,
        triggerPermissionDenied,
        triggerSessionExpired,
        openNetworkSettings,
      }}>
      {children}
    </NetworkAccessContext.Provider>
  );
}

export function useNetworkAccess(): NetworkAccessContextValue {
  const ctx = useContext(NetworkAccessContext);
  if (!ctx) {
    throw new Error('useNetworkAccess must be used within a NetworkAccessProvider');
  }
  return ctx;
}
