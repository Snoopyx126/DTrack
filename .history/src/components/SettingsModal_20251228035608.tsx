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
            className="fixed inset-0 bg-foreground/20 backdrop-blur-sm z-50"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="fixed left-4 right-4 top-1/2 -translate-y-1/2 bg-card rounded-2xl shadow-xl z-50 max-w-md mx-auto flex flex-col border border-border"
            style={{ maxHeight: '85vh', overflow: 'hidden' }} // CORRECTION ICI
          >
            <div className="flex items-center justify-between p-6 border-b border-border shrink-0 bg-card rounded-t-2xl">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center">
                  <Store className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-foreground">Paramètres</h2>
                  <p className="text-sm text-muted-foreground">Gérez vos préférences</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 hover:bg-muted rounded-xl transition-colors"
              >
                <X className="w-5 h-5 text-muted-foreground" />
              </button>
            </div>

            <div className="flex border-b border-border shrink-0">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex-1 flex items-center justify-center gap-2 py-3 text-sm font-medium transition-colors ${
                    activeTab === tab.id
                      ? 'text-primary border-b-2 border-primary'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <tab.icon className="w-4 h-4" />
                  {tab.label}
                </button>
              ))}
            </div>

            {/* CONTENU SCROLLABLE ICI */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {activeTab === 'store' && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1.5">
                      Adresse du magasin
                    </label>
                    <PlacesAutocomplete
                      value={storeAddress}
                      onChange={setStoreAddress}
                      onSelect={handlePlaceSelect}
                      placeholder="Entrez l'adresse de votre magasin"
                    />
                  </div>

                  <div className="bg-primary/5 border border-primary/20 rounded-xl p-4">
                    <div className="flex items-start gap-2">
                      <MapPin className="w-4 h-4 text-primary mt-0.5" />
                      <p className="text-sm text-muted-foreground">
                        Cette adresse sera utilisée comme point de départ pour le calcul des itinéraires de livraison.
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={handleSaveStoreAddress}
                    disabled={isSavingStore}
                    className="btn-primary w-full flex items-center justify-center gap-2"
                  >
                    {isSavingStore ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <>
                        <Save className="w-5 h-5" />
                        Enregistrer
                      </>
                    )}
                  </button>
                </div>
              )}

              {activeTab === 'password' && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1.5">
                      Nouveau mot de passe
                    </label>
                    <div className="relative">
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="input-field pr-10"
                        placeholder="Nouveau mot de passe"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                      >
                        {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1.5">
                      Confirmer le mot de passe
                    </label>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="input-field"
                      placeholder="Confirmez le nouveau mot de passe"
                    />
                  </div>

                  <div className="bg-warning/10 border border-warning/20 rounded-xl p-4">
                    <p className="text-sm text-muted-foreground">
                      Le mot de passe doit contenir au moins 6 caractères.
                    </p>
                  </div>

                  <button
                    onClick={handleChangePassword}
                    disabled={isSavingPassword}
                    className="btn-primary w-full flex items-center justify-center gap-2"
                  >
                    {isSavingPassword ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <>
                        <Lock className="w-5 h-5" />
                        Changer le mot de passe
                      </>
                    )}
                  </button>
                </div>
              )}
              {/* Padding de fin pour assurer que rien n'est collé en bas */}
              <div className="h-4 shrink-0" />
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

export default SettingsModal;