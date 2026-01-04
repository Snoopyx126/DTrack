import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import PlacesAutocomplete from '@/components/PlacesAutocomplete';
import { 
  X, 
  Star,
  Plus,
  Trash2,
  MapPin,
  User,
  Phone,
  Loader2,
  Check,
  ChevronDown
} from 'lucide-react';
import { toast } from 'sonner';

interface FavoriteAddress {
  id: string;
  address: string;
  lat: number;
  lng: number;
  customer_name: string | null;
  customer_phone: string | null;
  notes: string | null;
  label: string | null;
}

interface FavoriteAddressesProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectFavorite?: (favorite: FavoriteAddress) => void;
  mode?: 'manage' | 'select';
}

const FavoriteAddresses: React.FC<FavoriteAddressesProps> = ({ 
  isOpen, 
  onClose,
  onSelectFavorite,
  mode = 'manage'
}) => {
  const { session } = useAuth();
  const [favorites, setFavorites] = useState<FavoriteAddress[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  
  // New favorite form
  const [newAddress, setNewAddress] = useState('');
  const [newLat, setNewLat] = useState<number | undefined>();
  const [newLng, setNewLng] = useState<number | undefined>();
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [newLabel, setNewLabel] = useState('');

  useEffect(() => {
    if (isOpen) {
      fetchFavorites();
    }
  }, [isOpen]);

  const fetchFavorites = async () => {
    if (!session?.user?.id) return;
    
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from('favorite_addresses')
        .select('*')
        .eq('user_id', session.user.id)
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      setFavorites(data || []);
    } catch (error) {
      console.error('Error fetching favorites:', error);
      toast.error('Erreur lors du chargement des favoris');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePlaceSelect = (place: { address: string; lat: number; lng: number }) => {
    setNewAddress(place.address);
    setNewLat(place.lat);
    setNewLng(place.lng);
  };

  const handleAddFavorite = async () => {
    if (!session?.user?.id || !newAddress || !newLat || !newLng) {
      toast.error('Veuillez sélectionner une adresse valide');
      return;
    }

    setIsSaving(true);
    try {
      const { error } = await supabase
        .from('favorite_addresses')
        .insert({
          user_id: session.user.id,
          address: newAddress,
          lat: newLat,
          lng: newLng,
          customer_name: newCustomerName || null,
          customer_phone: newCustomerPhone || null,
          label: newLabel || null,
        });

      if (error) throw error;
      
      toast.success('Favori ajouté!');
      resetForm();
      fetchFavorites();
    } catch (error: any) {
      toast.error('Erreur lors de l\'ajout');
      console.error(error);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteFavorite = async (id: string) => {
    try {
      const { error } = await supabase
        .from('favorite_addresses')
        .delete()
        .eq('id', id);

      if (error) throw error;
      
      toast.success('Favori supprimé');
      setFavorites(favorites.filter(f => f.id !== id));
    } catch (error) {
      toast.error('Erreur lors de la suppression');
      console.error(error);
    }
  };

  const handleSelectFavorite = (favorite: FavoriteAddress) => {
    if (onSelectFavorite) {
      onSelectFavorite(favorite);
      onClose();
    }
  };

  const resetForm = () => {
    setIsAdding(false);
    setNewAddress('');
    setNewLat(undefined);
    setNewLng(undefined);
    setNewCustomerName('');
    setNewCustomerPhone('');
    setNewLabel('');
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]"
          />

          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed bottom-0 left-0 right-0 bg-background rounded-t-[32px] z-[101] flex flex-col max-h-[92vh] shadow-2xl border-t border-border"
          >
            {/* Drawer Handle */}
            <div className="w-12 h-1.5 bg-muted rounded-full mx-auto mt-3 mb-2 shrink-0" />

            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-warning/10 rounded-full flex items-center justify-center">
                  <Star className="w-5 h-5 text-warning fill-current" />
                </div>
                <div>
                  <h2 className="text-xl font-bold tracking-tight">
                    {mode === 'select' ? 'Choisir un favori' : 'Mes favoris'}
                  </h2>
                  <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">
                    {favorites.length} adresse{favorites.length > 1 ? 's' : ''} enregistrée{favorites.length > 1 ? 's' : ''}
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 bg-muted rounded-full hover:bg-muted/80 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Content */}
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
              
              {/* Add Button / Form Toggle */}
              {mode === 'manage' && !isAdding && (
                <button
                  onClick={() => setIsAdding(true)}
                  className="w-full flex items-center justify-center gap-3 p-5 bg-primary/5 border-2 border-dashed border-primary/20 rounded-2xl text-primary font-bold hover:bg-primary/10 transition-all active:scale-[0.98]"
                >
                  <Plus className="w-6 h-6" />
                  Nouveau favori
                </button>
              )}

              {/* Add Form */}
              <AnimatePresence>
                {isAdding && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden bg-muted/30 border border-border rounded-2xl p-4 space-y-4 shadow-inner"
                  >
                    <div className="space-y-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-black uppercase text-muted-foreground ml-1">Nom (ex: Bureau)</label>
                        <input
                          type="text"
                          value={newLabel}
                          onChange={(e) => setNewLabel(e.target.value)}
                          className="w-full h-12 px-4 bg-background border-none rounded-xl shadow-sm outline-none focus:ring-2 focus:ring-primary"
                          placeholder="Étiquette du lieu"
                        />
                      </div>
                      
                      <div className="space-y-1.5">
                        <label className="text-xs font-black uppercase text-muted-foreground ml-1">Adresse *</label>
                        <PlacesAutocomplete
                          value={newAddress}
                          onChange={setNewAddress}
                          onSelect={handlePlaceSelect}
                          placeholder="Chercher l'adresse..."
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label className="text-xs font-black uppercase text-muted-foreground ml-1">Client</label>
                          <input
                            type="text"
                            value={newCustomerName}
                            onChange={(e) => setNewCustomerName(e.target.value)}
                            className="w-full h-12 px-4 bg-background border-none rounded-xl shadow-sm outline-none"
                            placeholder="Nom"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-black uppercase text-muted-foreground ml-1">Téléphone</label>
                          <input
                            type="tel"
                            value={newCustomerPhone}
                            onChange={(e) => setNewCustomerPhone(e.target.value)}
                            className="w-full h-12 px-4 bg-background border-none rounded-xl shadow-sm outline-none"
                            placeholder="06..."
                          />
                        </div>
                      </div>

                      <div className="flex gap-3 pt-2">
                        <button
                          onClick={resetForm}
                          className="flex-1 h-12 bg-muted rounded-xl font-bold text-sm"
                        >
                          Annuler
                        </button>
                        <button
                          onClick={handleAddFavorite}
                          disabled={isSaving || !newAddress}
                          className="flex-1 h-12 bg-primary text-primary-foreground rounded-xl font-bold text-sm flex items-center justify-center gap-2"
                        >
                          {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Check className="w-4 h-4" /> Enregistrer</>}
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Favorites List Container */}
              <div className="space-y-3 pb-12">
                {isLoading ? (
                  <div className="py-12 flex justify-center"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
                ) : favorites.length === 0 ? (
                  <div className="py-12 text-center space-y-4">
                    <div className="w-20 h-20 bg-muted rounded-full flex items-center justify-center mx-auto opacity-50">
                      <Star className="w-10 h-10 text-muted-foreground" />
                    </div>
                    <p className="text-muted-foreground font-medium italic">Aucun favori enregistré</p>
                  </div>
                ) : (
                  favorites.map((favorite) => (
                    <motion.div
                      key={favorite.id}
                      layout
                      onClick={() => mode === 'select' && handleSelectFavorite(favorite)}
                      className={`relative overflow-hidden p-5 bg-card border border-border rounded-2xl transition-all active:scale-[0.98] ${
                        mode === 'select' ? 'cursor-pointer hover:border-primary/50 hover:shadow-md' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-2">
                            {favorite.label ? (
                              <span className="px-2.5 py-1 bg-warning/10 text-warning text-[10px] font-black uppercase rounded-lg shadow-sm">
                                {favorite.label}
                              </span>
                            ) : (
                              <span className="px-2.5 py-1 bg-muted text-muted-foreground text-[10px] font-black uppercase rounded-lg">
                                Favori
                              </span>
                            )}
                          </div>
                          
                          <div className="flex items-start gap-3">
                            <MapPin className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                            <p className="text-sm font-bold leading-tight line-clamp-2">{favorite.address}</p>
                          </div>

                          {(favorite.customer_name || favorite.customer_phone) && (
                            <div className="mt-3 pt-3 border-t border-border/50 flex flex-wrap items-center gap-x-4 gap-y-1">
                              {favorite.customer_name && (
                                <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium">
                                  <User className="w-3.5 h-3.5" /> {favorite.customer_name}
                                </div>
                              )}
                              {favorite.customer_phone && (
                                <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium">
                                  <Phone className="w-3.5 h-3.5" /> {favorite.customer_phone}
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Actions */}
                        <div className="shrink-0 pt-1">
                          {mode === 'manage' ? (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteFavorite(favorite.id);
                              }}
                              className="w-10 h-10 flex items-center justify-center text-destructive bg-destructive/5 rounded-xl hover:bg-destructive/10 transition-colors"
                            >
                              <Trash2 className="w-5 h-5" />
                            </button>
                          ) : (
                            <div className="w-10 h-10 flex items-center justify-center text-primary bg-primary/10 rounded-xl">
                              <Check className="w-5 h-5" />
                            </div>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  ))
                )}
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

export default FavoriteAddresses;