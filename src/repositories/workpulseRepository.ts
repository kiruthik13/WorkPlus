import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AppNotification,
  Employee,
  Project,
  StrategicApproval,
  Task,
  Team,
  WeeklyReportDraft,
} from '@/types/domain';
import { ThemeMode } from '@/theme/tokens';

export const STORAGE_KEY = 'workpulse_prototype_state_v1';

export interface PersistedAppData {
  version: number;
  activeUserId: string | null;
  rememberMe: boolean;
  themePreference: 'system' | ThemeMode;
  employees: Employee[];
  teams: Team[];
  projects: Project[];
  tasks: Task[];
  notifications: AppNotification[];
  strategicApprovals: StrategicApproval[];
  weeklyReports: WeeklyReportDraft[];
}

export interface WorkPulseRepository {
  loadState(): Promise<PersistedAppData | null>;
  saveState(data: PersistedAppData): Promise<void>;
  clearState(): Promise<void>;
}

/**
 * Local AsyncStorage implementation for the frontend prototype.
 * Replace with NestJS REST API repository implementation when backend is connected.
 */
export const localAsyncStorageRepository: WorkPulseRepository = {
  async loadState(): Promise<PersistedAppData | null> {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<PersistedAppData>;
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        parsed.version !== 1 ||
        !Array.isArray(parsed.employees) ||
        !Array.isArray(parsed.tasks) ||
        !Array.isArray(parsed.teams)
      ) {
        // Corrupted or incompatible local state — fall back safely
        await AsyncStorage.removeItem(STORAGE_KEY);
        return null;
      }
      return parsed as PersistedAppData;
    } catch {
      return null;
    }
  },

  async saveState(data: PersistedAppData): Promise<void> {
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Non-fatal in prototype; UI handles persistence errors gracefully
    }
  },

  async clearState(): Promise<void> {
    try {
      await AsyncStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore clear failure
    }
  },
};
