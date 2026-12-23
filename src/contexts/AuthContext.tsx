import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { UserProfile, UserRole } from '../types/database';

export interface AuthActionResult {
  error: string | null;
  role?: UserRole;
  needsEmailConfirmation?: boolean;
}

export interface SignUpInput {
  email: string;
  password: string;
  fullName: string;
  role: 'buyer' | 'seller';
  phone?: string;
  rw?: string;
  rt?: string;
  address?: string;
}

export interface UpdateProfileInput {
  full_name: string;
  phone?: string | null;
  rw?: string | null;
  rt?: string | null;
  address?: string | null;
}

export interface UseAuthResult {
  user: User | null;
  profile: UserProfile | null;
  role: UserRole | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<AuthActionResult>;
  signUp: (input: SignUpInput) => Promise<AuthActionResult>;
  signOut: () => Promise<AuthActionResult>;
  updateProfile: (input: UpdateProfileInput) => Promise<AuthActionResult>;
  refreshProfile: () => Promise<UserProfile | null>;
}

export function getHomePathForRole(role: UserRole | null | undefined): string {
  if (role === 'admin') return '/admin';
  if (role === 'seller') return '/toko';
  return '/pembeli';
}

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  buyer: 'Pembeli',
  seller: 'Penjual UMKM',
  admin: 'Admin Pengelola',
};

function translateAuthError(message?: string): string {
  if (!message) {
    return 'Gagal memproses autentikasi. Silakan coba beberapa saat lagi.';
  }

  const lower = message.toLowerCase();
  if (
    lower.includes('invalid login credentials') ||
    lower.includes('invalid_credentials')
  ) {
    return 'Email atau kata sandi salah. Silakan periksa kembali.';
  }

  if (lower.includes('email not confirmed')) {
    return 'Email Anda belum dikonfirmasi. Cek kotak masuk email Anda atau matikan konfirmasi email di pengaturan Supabase.';
  }

  if (lower.includes('already registered') || lower.includes('user already exists')) {
    return 'Email ini sudah terdaftar. Silakan masuk menggunakan tab Masuk.';
  }

  if (lower.includes('password should be at least') || lower.includes('weak password')) {
    return 'Kata sandi minimal 6 karakter agar akun Anda aman.';
  }

  if (lower.includes('too many requests') || lower.includes('rate limit')) {
    return 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.';
  }

  return 'Gagal menghubungi server autentikasi. Periksa koneksi internet Anda.';
}

function buildFallbackProfile(user: User): UserProfile {
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const metaRole = typeof meta.role === 'string' ? meta.role.toLowerCase() : '';
  const inferredRole: UserRole =
    metaRole === 'buyer' || metaRole === 'seller' || metaRole === 'admin'
      ? metaRole
      : 'buyer';

  return {
    id: user.id,
    email: user.email ?? '',
    role: inferredRole,
    full_name:
      typeof meta.full_name === 'string' && meta.full_name.trim()
        ? meta.full_name.trim()
        : (user.email?.split('@')[0] ?? 'Pengguna'),
    phone: typeof meta.phone === 'string' ? meta.phone : null,
    rw: typeof meta.rw === 'string' ? meta.rw : null,
    rt: typeof meta.rt === 'string' ? meta.rt : null,
    address: typeof meta.address === 'string' ? meta.address : null,
  };
}

async function fetchUserProfile(user: User): Promise<UserProfile> {
  try {
    const { data, error } = await supabase
      .from('user_profiles')
      .select('id, email, role, full_name, phone, rw, rt, address, created_at, updated_at')
      .eq('id', user.id)
      .maybeSingle();

    if (!error && data) {
      return data as UserProfile;
    }
  } catch {
    // Fallback aman sebelum migrasi SQL v2.0 dijalankan
  }
  return buildFallbackProfile(user);
}

const AuthContext = createContext<UseAuthResult | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const hydrateSession = useCallback(async (sessionUser: User | null) => {
    if (!sessionUser) {
      setUser(null);
      setProfile(null);
      setLoading(false);
      return;
    }
    setUser(sessionUser);
    const loaded = await fetchUserProfile(sessionUser);
    setProfile(loaded);
    setLoading(false);
  }, []);

  useEffect(() => {
    let isMounted = true;

    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!isMounted) return;
        const sessionUser = data.session?.user ?? null;
        if (!sessionUser) {
          setUser(null);
          setProfile(null);
          return;
        }
        setUser(sessionUser);
        const loaded = await fetchUserProfile(sessionUser);
        if (isMounted) setProfile(loaded);
      })
      .catch(() => {
        if (!isMounted) return;
        setUser(null);
        setProfile(null);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!isMounted) return;
      void hydrateSession(session?.user ?? null);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [hydrateSession]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (error || !data.user) {
          return { error: translateAuthError(error?.message) };
        }

        const loaded = await fetchUserProfile(data.user);
        setUser(data.user);
        setProfile(loaded);
        return { error: null, role: loaded.role };
      } catch {
        return { error: translateAuthError() };
      }
    },
    []
  );

  const signUp = useCallback(async (input: SignUpInput): Promise<AuthActionResult> => {
    try {
      const { data, error } = await supabase.auth.signUp({
        email: input.email.trim(),
        password: input.password,
        options: {
          data: {
            role: input.role,
            full_name: input.fullName.trim(),
            phone: input.phone?.trim() || null,
            rw: input.rw || null,
            rt: input.rt || null,
            address: input.address?.trim() || null,
          },
        },
      });

      if (error) {
        return { error: translateAuthError(error.message) };
      }

      if (!data.session || !data.user) {
        return {
          error: null,
          role: input.role,
          needsEmailConfirmation: true,
        };
      }

      const loaded = await fetchUserProfile(data.user);
      setUser(data.user);
      setProfile(loaded);
      return { error: null, role: loaded.role, needsEmailConfirmation: false };
    } catch {
      return { error: translateAuthError() };
    }
  }, []);

  const signOut = useCallback(async (): Promise<AuthActionResult> => {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        return { error: 'Gagal keluar dari akun. Silakan coba lagi.' };
      }
      setUser(null);
      setProfile(null);
      return { error: null };
    } catch {
      return { error: 'Gagal keluar dari akun. Silakan coba lagi.' };
    }
  }, []);

  const updateProfile = useCallback(
    async (input: UpdateProfileInput): Promise<AuthActionResult> => {
      if (!user) return { error: 'Anda belum masuk ke akun.' };
      try {
        const patch = {
          full_name: input.full_name.trim(),
          phone: input.phone?.trim() || null,
          rw: input.rw || null,
          rt: input.rt || null,
          address: input.address?.trim() || null,
          updated_at: new Date().toISOString(),
        };
        const { error } = await supabase
          .from('user_profiles')
          .update(patch)
          .eq('id', user.id);

        if (error) {
          return { error: 'Gagal memperbarui profil di database.' };
        }

        setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
        return { error: null };
      } catch {
        return { error: 'Gagal memperbarui profil di database.' };
      }
    },
    [user]
  );

  const refreshProfile = useCallback(async (): Promise<UserProfile | null> => {
    if (!user) return null;
    const loaded = await fetchUserProfile(user);
    setProfile(loaded);
    return loaded;
  }, [user]);

  const value = useMemo<UseAuthResult>(
    () => ({
      user,
      profile,
      role: profile?.role ?? null,
      loading,
      signIn,
      signUp,
      signOut,
      updateProfile,
      refreshProfile,
    }),
    [user, profile, loading, signIn, signUp, signOut, updateProfile, refreshProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuthContext(): UseAuthResult {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth harus digunakan di dalam <AuthProvider>.');
  }
  return ctx;
}
