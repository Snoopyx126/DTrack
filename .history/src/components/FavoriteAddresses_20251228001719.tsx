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
  Check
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
            className="fixed inset-0 bg-foreground/20 backdrop-blur-sm z-50"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            // MODIFICATION 1: Ajout de max-h-[85dvh] et flex flex-col pour gérer la hauteur
            className="fixed left-4 right-4 top-1/2 -translate-y-1/2 bg-card rounded-2xl shadow-xl z-50 max-w-md mx-auto flex flex-col max-h-[85dvh] border border-border"
          >
            {/* Header */}
            {/* MODIFICATION 2: shrink-0 pour empêcher l'écrasement du header */}
            <div className="flex items-center justify-between p-4 sm:p-6 border-b border-border shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-warning/10 rounded-xl flex items-center justify-center">
                  <Star className="w-5 h-5 text-warning" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-foreground">
                    {mode === 'select' ? 'Sélectionner un favori' : 'Mes favoris'}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {favorites.length} adresse{favorites.length > 1 ? 's' : ''} enregistrée{favorites.length > 1 ? 's' : ''}
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 hover:bg-muted rounded-xl transition-colors"
              >
                <X className="w-5 h-5 text-muted-foreground" />
              </button>
            </div>

            {/* Content */}
            {/* MODIFICATION 3: flex-1 et overflow-y-auto pour que seul le contenu défile */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              {/* Add new favorite button */}
              {mode === 'manage' && !isAdding && (
                <button
                  onClick={() => setIsAdding(true)}
                  className="w-full flex items-center justify-center gap-2 p-4 border-2 border-dashed border-border rounded-xl text-muted-foreground hover:text-foreground hover:border-primary/50 transition-colors mb-4"
                >
                  <Plus className="w-5 h-5" />
                  Ajouter un favori
                </button>
              )}

              {/* Add new favorite form */}
              <AnimatePresence>
                {isAdding && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="mb-4 p-4 bg-muted/50 rounded-xl space-y-3"
                  >
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-1">
                        Nom du favori (optionnel)
                      </label>
                      <input
                        type="text"
                        value={newLabel}
                        onChange={(e) => setNewLabel(e.target.value)}
                        className="input-field text-sm"
                        placeholder="Ex: Bureau, Maison..."
                      />
                    </div>
                    
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-1">
                        Adresse *
                      </label>
                      <PlacesAutocomplete
                        value={newAddress}
                        onChange={setNewAddress}
                        onSelect={handlePlaceSelect}
                        placeholder="Rechercher une adresse"
                        className="text-sm"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-sm font-medium text-foreground mb-1">
                          Client
                        </label>
                        <input
                          type="text"
                          value={newCustomerName}
                          onChange={(e) => setNewCustomerName(e.target.value)}
                          className="input-field text-sm"
                          placeholder="Nom"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-foreground mb-1">
                          Téléphone
                        </label>
                        <input
                          type="tel"
                          value={newCustomerPhone}
                          onChange={(e) => setNewCustomerPhone(e.target.value)}
                          className="input-field text-sm"
                          placeholder="Numéro"
                        />
                      </div>
                    </div>

                    <div className="flex gap-2 pt-2">
                      <button
                        onClick={resetForm}
                        className="flex-1 btn-secondary py-2"
                      >
                        Annuler
                      </button>
                      <button
                        onClick={handleAddFavorite}
                        disabled={isSaving || !newAddress}
                        className="flex-1 btn-primary py-2 flex items-center justify-center gap-2"
                      >
                        {isSaving ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <>
                            <Check className="w-4 h-4" />
                            Ajouter
                          </>
                        )}
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Favorites list */}
              {isLoading ? (
                <div className="py-8 text-center">
                  <Loader2 className="w-8 h-8 animate-spin text-primary mx-auto" />
                </div>
              ) : favorites.length === 0 ? (
                <div className="py-8 text-center">
                  <div className="w-16 h-16 bg-muted rounded-full flex items-center justify-center mx-auto mb-4">
                    <Star className="w-8 h-8 text-muted-foreground" />
                  </div>
                  <h3 className="font-medium text-foreground mb-1">Aucun favori</h3>
                  <p className="text-sm text-muted-foreground">
                    Ajoutez des adresses fréquentes pour gagner du temps
                  </p>
                </div>
              ) : (
                <div className="space-y-2 pb-6">
                  {favorites.map((favorite) => (
                    <motion.div
                      key={favorite.id}
                      layout
                      className={`p-3 sm:p-4 bg-muted/50 rounded-xl ${
                        mode === 'select' ? 'cursor-pointer hover:bg-muted' : ''
                      }`}
                      onClick={() => mode === 'select' && handleSelectFavorite(favorite)}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          {favorite.label && (
                            <span className="inline-block px-2 py-0.5 bg-warning/10 text-warning text-xs font-medium rounded-full mb-1.5">
                              {favorite.label}
                            </span>
                          )}
                          <div className="flex items-start gap-2 text-sm text-foreground">
                            <MapPin className="w-4 h-4 text-primary flex-shrink-0 mt-0.5" />
                            <span className="truncate">{favorite.address}</span>
                          </div>
                          {favorite.customer_name && (
                            <div className="flex items-center gap-2 text-xs text-muted-foreground mt-1.5 ml-6">
                              <User className="w-3 h-3" />
                              <span>{favorite.customer_name}</span>
                              {favorite.customer_phone && (
                                <>
                                  <Phone className="w-3 h-3 ml-2" />
                                  <span>{favorite.customer_phone}</span>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                        {mode === 'manage' && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteFavorite(favorite.id);
                            }}
                            className="p-2 text-destructive hover:bg-destructive/10 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                        {mode === 'select' && (
                          <div className="p-2 text-primary">
                            <Check className="w-4 h-4" />
                          </div>
                        )}
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

export default FavoriteAddresses;