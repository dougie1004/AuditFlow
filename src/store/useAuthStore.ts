import { create } from 'zustand';
import { safeInvoke } from '../lib/tauri-bridge';

interface User { name: string; email: string; tier: string; }
interface AuthState {
    isRegistered: boolean;
    user: User | null;
    isLoading: boolean;
    isChecking: boolean;
    checkError: string | null;
    checkRegistration: () => Promise<void>;
    register: (name: string, email: string, company: string, tier: string) => Promise<void>;
}
async function authRequest<T>(command: string, args?: Record<string, unknown>): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        return await Promise.race([
            safeInvoke<T>(command, args),
            new Promise<never>((_, reject) => {
                timer = setTimeout(() => reject(new Error('연결이 지연되고 있습니다. 다시 시도해 주세요.')), 10000);
            }),
        ]);
    } finally { if (timer !== undefined) clearTimeout(timer); }
}
function cachedUser(): User | null {
    try { return JSON.parse(localStorage.getItem('auditflow_user') || 'null'); }
    catch { return null; }
}
let latestCheck = 0;
export const useAuthStore = create<AuthState>((set) => ({
    isRegistered: false,
    user: null,
    isLoading: false,
    isChecking: true,
    checkError: null,
    checkRegistration: async () => {
        const version = ++latestCheck;
        set({ isChecking: true, checkError: null });
        try {
            const status = await authRequest<{ is_registered: boolean; user?: User }>('get_auth_status');
            if (version !== latestCheck) return;
            if (typeof status?.is_registered !== 'boolean') throw new Error('Invalid auth response');
            set({ isRegistered: status.is_registered, user: status.is_registered ? (status.user || cachedUser()) : null });
        } catch (error) {
            console.error('Failed to check auth status:', error);
            if (version === latestCheck) set({ checkError: '앱에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.' });
        } finally { if (version === latestCheck) set({ isChecking: false }); }
    },
    register: async (name, email, company, tier) => {
        set({ isLoading: true });
        try {
            await authRequest('register_user', { name, email, company, tier });
            // The backend is authoritative; an unavailable browser cache must not undo registration.
            try { localStorage.setItem('auditflow_user', JSON.stringify({ name, email, company, tier })); }
            catch (error) { console.warn('User cache unavailable', error); }
            set({ isRegistered: true, user: { name, email, tier } });
        } catch (error) {
            console.error('Registration failed:', error);
            throw error;
        } finally { set({ isLoading: false }); }
    }
}));
