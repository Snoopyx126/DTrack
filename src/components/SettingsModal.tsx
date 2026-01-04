import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import PlacesAutocomplete from '@/components/PlacesAutocomplete';
import { 
  X, 
  Store,
  Lock,
  Save,
  Loader2,
  Eye,
  EyeOff,
  MapPin
} from 'lucide-react';
import { toast } from 'sonner';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose }) => {
  const { session, user } = useAuth();
  const [activeTab, setActiveTab] = useState<'store' | 'password'>('store');
  
  // Store address state
  const [storeAddress, setStoreAddress] = useState('');
  const [storeLat, setStoreLat] = useState<number | undefined>();
  const [storeLng, setStoreLng] = useState<number | undefined>();
  const [isSavingStore, setIsSavingStore] = useState(false);
  
  // Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  useEffect(() => {
    if (isOpen && session?.user?.id) {
      fetchCompanyAddress();
    }
  }, [isOpen, session?.user?.id]);

  const fetchCompanyAddress = async () => {
    if (!session?.user?.id) return;
    
    try {
      const { data, error } = await supabase
        .from('companies')
        .select('address')
        .eq('user_id', session.user.id)
        .maybeSingle();
      
      if (data?.address) {
        setStoreAddress(data.address);
      }
    } catch (error) {
      console.error('Error fetching company address:', error);
    }
  };

  const handlePlaceSelect = (place: { address: string; lat: number; lng: number }) => {
    setStoreAddress(place.address);
    setStoreLat(place.lat);
    setStoreLng(place.lng);
  };

  const handleSaveStoreAddress = async () => {
    if (!session?.user?.id || !storeAddress) {
      toast.error('Veuillez entrer une adresse');
      return;
    }

    setIsSavingStore(true);
    try {
      const { error } = await supabase
        .from('companies')
        .update({ address: storeAddress })
        .eq('user_id', session.user.id);

      if (error) throw error;
      
      toast.success('Adresse du magasin mise à jour!');
    } catch (error: any) {
      toast.error('Erreur lors de la sauvegarde');
      console.error(error);
    } finally {
      setIsSavingStore(false);
    }
  };

  const handleChangePassword = async () => {
    if (!newPassword || !confirmPassword) {
      toast.error('Veuillez remplir tous les champs');
      return;
    }

    if (newPassword !== confirmPassword) {
      toast.error('Les mots de passe ne correspondent pas');
      return;
    }

    if (newPassword.length < 6) {
      toast.error('Le mot de passe doit contenir au moins 6 caractères');
      return;
    }

    setIsSavingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword
      });

      if (error) throw error;
      
      toast.success('Mot de passe mis à jour!');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (error: any) {
      toast.error(error.message || 'Erreur lors du changement de mot de passe');
      console.error(error);
    } finally {
      setIsSavingPassword(false);
    }
  };

  const tabs = [
    { id: 'store' as const, icon: Store, label: 'Magasin' },
    { id: 'password' as const, icon: Lock, label: 'Mot de passe' },
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50"
          />

          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed bottom-0 left-0 right-0 bg-background rounded-t-[32px] z-50 flex flex-col max-h-[92vh] shadow-2xl border-t border-border"
          >
            {/* Handle Bar */}
            <div className="w-12 h-1.5 bg-muted rounded-full mx-auto mt-3 mb-2 shrink-0" />

            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center">
                  <Store className="w-5 h-5 text-primary" />
                </div>
                <h2 className="text-xl font-bold">Paramètres</h2>
              </div>
              <button onClick={onClose} className="p-2 bg-muted rounded-full hover:bg-muted/80 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Tabs (Pill Style) */}
            <div className="px-6 py-4 shrink-0">
              <div className="flex p-1 bg-muted rounded-2xl">
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold transition-all ${
                      activeTab === tab.id
                        ? 'bg-card shadow-sm text-primary'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <tab.icon className="w-4 h-4" />
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Scrollable Content */}
            <div className="flex-1 overflow-y-auto px-6 pb-10 space-y-6">
              {activeTab === 'store' && (
                <div className="space-y-6">
                  <div className="space-y-2">
                    <label className="text-sm font-bold flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-primary" /> Adresse du magasin
                    </label>
                    <PlacesAutocomplete
                      value={storeAddress}
                      onChange={setStoreAddress}
                      onSelect={handlePlaceSelect}
                      placeholder="Entrez l'adresse de votre magasin"
                    />
                  </div>

                  <div className="bg-primary/5 border border-primary/20 rounded-2xl p-4 text-sm text-muted-foreground italic">
                    Cette adresse sert de point de départ pour optimiser vos tournées.
                  </div>

                  <button
                    onClick={handleSaveStoreAddress}
                    disabled={isSavingStore}
                    className="w-full h-14 bg-primary text-primary-foreground rounded-2xl font-bold flex items-center justify-center gap-2 shadow-lg shadow-primary/20 active:scale-[0.98] transition-transform"
                  >
                    {isSavingStore ? <Loader2 className="w-5 h-5 animate-spin" /> : <><Save className="w-5 h-5" /> Enregistrer</>}
                  </button>
                </div>
              )}

              {activeTab === 'password' && (
                <div className="space-y-6">
                  <div className="space-y-2">
                    <label className="text-sm font-bold flex items-center gap-2">
                      <Lock className="w-4 h-4 text-primary" /> Nouveau mot de passe
                    </label>
                    <div className="relative">
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="w-full h-14 px-4 bg-muted/50 border-none rounded-2xl focus:ring-2 focus:ring-primary outline-none"
                        placeholder="••••••••"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground"
                      >
                        {showNewPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-bold">Confirmer le mot de passe</label>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full h-14 px-4 bg-muted/50 border-none rounded-2xl focus:ring-2 focus:ring-primary outline-none"
                      placeholder="••••••••"
                    />
                  </div>

                  <button
                    onClick={handleChangePassword}
                    disabled={isSavingPassword}
                    className="w-full h-14 bg-primary text-primary-foreground rounded-2xl font-bold flex items-center justify-center gap-2 shadow-lg active:scale-[0.98] transition-transform"
                  >
                    {isSavingPassword ? <Loader2 className="w-5 h-5 animate-spin" /> : <><Lock className="w-5 h-5" /> Mettre à jour</>}
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

export default SettingsModal;