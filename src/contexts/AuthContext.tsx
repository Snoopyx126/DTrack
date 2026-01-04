import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { User, Session } from '@supabase/supabase-js';
import { toast } from 'sonner';

export type UserRole = 'driver' | 'company';

export interface AppUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  phone?: string;
  avatar?: string;
}

export interface DriverSchedule {
  startTime: string;
  endTime: string;
  returnAddress: string;
  returnLat?: number;
  returnLng?: number;
  notificationsEnabled?: boolean;
}

interface AuthContextType {
  user: AppUser | null;
  session: Session | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  companyId: string | null;
  login: (email: string, password: string) => Promise<boolean>;
  register: (email: string, password: string, name: string, role: UserRole) => Promise<boolean>;
  logout: () => void;
  updateDriverSchedule: (schedule: DriverSchedule) => Promise<void>;
  driverSchedule: DriverSchedule | null;
  refreshDriverSchedule: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<AppUser | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [driverSchedule, setDriverSchedule] = useState<DriverSchedule | null>(null);
  const [companyId, setCompanyId] = useState<string | null>(null);

  const fetchUserProfile = async (userId: string) => {
    try {
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();

      if (error) throw error;
      
      if (profile) {
        setUser({
          id: userId,
          email: profile.email,
          name: profile.name,
          role: profile.role as UserRole,
        });

        // Fetch company ID if company
        if (profile.role === 'company') {
          const { data: company } = await supabase
            .from('companies')
            .select('id')
            .eq('user_id', userId)
            .maybeSingle();
          
          if (company) {
            setCompanyId(company.id);
          }
        }

        // Fetch driver schedule if driver
        if (profile.role === 'driver') {
          await refreshDriverScheduleInternal(userId);
        }
      }
    } catch (error) {
      console.error('Error fetching user profile:', error);
    }
  };

  const refreshDriverScheduleInternal = async (userId: string) => {
    try {
      const { data: schedule, error } = await supabase
        .from('driver_schedules')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();

      if (error) throw error;

      if (schedule) {
        setDriverSchedule({
          startTime: schedule.start_time,
          endTime: schedule.end_time,
          returnAddress: schedule.return_address || '',
          returnLat: schedule.return_lat || undefined,
          returnLng: schedule.return_lng || undefined,
          notificationsEnabled: schedule.notifications_enabled || false,
        });
      }
    } catch (error) {
      console.error('Error fetching driver schedule:', error);
    }
  };

  const refreshDriverSchedule = async () => {
    if (session?.user?.id) {
      await refreshDriverScheduleInternal(session.user.id);
    }
  };

  useEffect(() => {
    // Set up auth state listener FIRST
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setSession(session);
        
        if (session?.user) {
          // Defer profile fetch to avoid deadlock
          setTimeout(() => {
            fetchUserProfile(session.user.id);
          }, 0);
        } else {
          setUser(null);
          setDriverSchedule(null);
          setCompanyId(null);
        }
        setIsLoading(false);
      }
    );

    // THEN check for existing session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session?.user) {
        fetchUserProfile(session.user.id);
      }
      setIsLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const login = async (email: string, password: string): Promise<boolean> => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        toast.error(error.message);
        return false;
      }

      toast.success('Connexion réussie!');
      return true;
    } catch (error: any) {
      toast.error(error.message || 'Erreur de connexion');
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const register = async (email: string, password: string, name: string, role: UserRole): Promise<boolean> => {
    setIsLoading(true);
    try {
      const redirectUrl = `${window.location.origin}/`;
      
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: redirectUrl,
          data: {
            name,
            role,
          },
        },
      });

      if (error) {
        toast.error(error.message);
        return false;
      }

      toast.success('Inscription réussie!');
      return true;
    } catch (error: any) {
      toast.error(error.message || 'Erreur d\'inscription');
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
    setDriverSchedule(null);
    setCompanyId(null);
  };

  const updateDriverSchedule = async (schedule: DriverSchedule) => {
    if (!session?.user?.id) return;

    try {
      const { error } = await supabase
        .from('driver_schedules')
        .upsert({
          user_id: session.user.id,
          start_time: schedule.startTime,
          end_time: schedule.endTime,
          return_address: schedule.returnAddress,
          return_lat: schedule.returnLat,
          return_lng: schedule.returnLng,
          notifications_enabled: schedule.notificationsEnabled,
        });

      if (error) throw error;

      setDriverSchedule(schedule);
      toast.success('Horaires mis à jour!');
    } catch (error: any) {
      toast.error('Erreur lors de la mise à jour des horaires');
      console.error(error);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        isAuthenticated: !!user,
        isLoading,
        companyId,
        login,
        register,
        logout,
        updateDriverSchedule,
        driverSchedule,
        refreshDriverSchedule,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
