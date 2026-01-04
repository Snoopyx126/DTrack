import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useGoogleMaps } from '@/contexts/GoogleMapsContext';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import PlacesAutocomplete from '@/components/PlacesAutocomplete';
import FavoriteAddresses from '@/components/FavoriteAddresses';
import { 
  X, 
  User, 
  Phone, 
  FileText, 
  Loader2,
  MapPin,
  Route,
  Star,
  Building2,
  Truck // Import de l'icône Truck pour le livreur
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

interface CompanyOption {
  id: string;
  name: string;
}

// Interface pour les livreurs
interface DriverOption {
  id: string;
  name: string;
}

interface AddDeliverySheetProps {
  isOpen: boolean;
  onClose: () => void;
  companyId?: string; 
  drivers?: DriverOption[]; // AJOUT DE LA PROP DRIVERS
}

const AddDeliverySheet: React.FC<AddDeliverySheetProps> = ({ 
  isOpen, 
  onClose, 
  companyId: propCompanyId,
  drivers = [] // Valeur par défaut : tableau vide
}) => {
  const { session } = useAuth();
  
  // États pour la sélection du magasin
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>(propCompanyId || '');
  const [availableCompanies, setAvailableCompanies] = useState<CompanyOption[]>([]);
  const [isLoadingCompanies, setIsLoadingCompanies] = useState(false);

  // État pour le livreur assigné
  const [selectedDriverId, setSelectedDriverId] = useState<string>('');

  // États du formulaire de livraison
  const [address, setAddress] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedLat, setSelectedLat] = useState<number | null>(null);
  const [selectedLng, setSelectedLng] = useState<number | null>(null);
  
  // États de calcul et UI
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [estimatedTime, setEstimatedTime] = useState<number | null>(null);
  const [estimatedDistance, setEstimatedDistance] = useState<number | null>(null);
  const [isCalculatingTime, setIsCalculatingTime] = useState(false);
  const [isFavoritesOpen, setIsFavoritesOpen] = useState(false);

  // 1. Charger les magasins affiliés (depuis driver_affiliations)
  useEffect(() => {
    if (isOpen && session?.user?.id && !propCompanyId) {
      fetchAffiliatedCompanies();
    } else if (propCompanyId) {
      setSelectedCompanyId(propCompanyId);
    }
  }, [isOpen, session?.user?.id, propCompanyId]);

  const fetchAffiliatedCompanies = async () => {
    if (!session?.user?.id) return;
    setIsLoadingCompanies(true);
    
    try {
      const { data: affiliations, error: affError } = await supabase
        .from('driver_affiliations')
        .select('company_id')
        .eq('driver_id', session.user.id)
        .eq('status', 'approved');

      if (affError) throw affError;

      if (!affiliations || affiliations.length === 0) {
        setAvailableCompanies([]);
        return;
      }

      const companyIds = affiliations.map(a => a.company_id);
      
      const { data: companiesData, error: compError } = await supabase
        .from('companies')
        .select('user_id, name')
        .in('user_id', companyIds);

      if (compError) throw compError;

      const formatted = (companiesData || []).map((c: any) => ({
        id: c.user_id,
        name: c.name || 'Magasin sans nom'
      }));

      setAvailableCompanies(formatted);
      
      if (formatted.length === 1) {
        setSelectedCompanyId(formatted[0].id);
      }
    } catch (error) {
      console.error('Erreur chargement entreprises:', error);
      toast.error("Impossible de charger les magasins affiliés");
    } finally {
      setIsLoadingCompanies(false);
    }
  };

  // 2. Calculer l'itinéraire Google Maps
  useEffect(() => {
    if (!selectedLat || !selectedLng || !window.google) return;

    const calculateTime = async () => {
      setIsCalculatingTime(true);
      try {
        const directionsService = new google.maps.DirectionsService();
        const origin = { lat: 48.8566, lng: 2.3522 }; 

        const result = await directionsService.route({
          origin,
          destination: { lat: selectedLat, lng: selectedLng },
          travelMode: google.maps.TravelMode.DRIVING,
        });

        if (result.routes[0]?.legs[0]) {
          const leg = result.routes[0].legs[0];
          setEstimatedTime(Math.ceil((leg.duration?.value || 0) / 60));
          setEstimatedDistance(Math.round((leg.distance?.value || 0) / 1000 * 10) / 10);
        }
      } catch (error) {
        console.error('Error calculating time:', error);
      } finally {
        setIsCalculatingTime(false);
      }
    };

    calculateTime();
  }, [selectedLat, selectedLng]);

  const handlePlaceSelect = (place: { address: string; lat: number; lng: number }) => {
    setAddress(place.address);
    setSelectedLat(place.lat);
    setSelectedLng(place.lng);
  };

  const handleSelectFavorite = (favorite: FavoriteAddress) => {
    setAddress(favorite.address);
    setSelectedLat(favorite.lat);
    setSelectedLng(favorite.lng);
    if (favorite.customer_name) setCustomerName(favorite.customer_name);
    if (favorite.customer_phone) setCustomerPhone(favorite.customer_phone);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!address || !customerName || !selectedLat || !selectedLng || !selectedCompanyId) {
      toast.error('Veuillez remplir tous les champs obligatoires');
      return;
    }

    setIsSubmitting(true);

    try {
      const { error } = await supabase
        .from('deliveries')
        .insert({
          company_id: selectedCompanyId,
          driver_id: selectedDriverId || null, // Utilise le livreur choisi ou NULL
          address,
          lat: selectedLat,
          lng: selectedLng,
          customer_name: customerName,
          customer_phone: customerPhone || null,
          notes: notes || null,
          status: 'pending',
          order_index: 0,
          estimated_time: estimatedTime || 15,
          estimated_distance: estimatedDistance || 5,
        });

      if (error) throw error;

      toast.success('Livraison ajoutée avec succès !');
      // Reset
      setAddress('');
      setCustomerName('');
      setCustomerPhone('');
      setNotes('');
      setSelectedDriverId('');
      setSelectedLat(null);
      setSelectedLng(null);
      onClose();
    } catch (error: any) {
      toast.error(error.message || 'Erreur lors de l\'ajout');
    } finally {
      setIsSubmitting(false);
    }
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
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="fixed bottom-0 left-0 right-0 bg-card rounded-t-3xl z-50 max-h-[92vh] overflow-hidden flex flex-col border-t border-border shadow-2xl"
          >
            {/* Drag Bar */}
            <div className="flex justify-center pt-3 pb-2 shrink-0">
              <div className="w-12 h-1 bg-muted rounded-full" />
            </div>

            {/* Header */}
            <div className="flex items-center justify-between px-6 pb-4 border-b border-border shrink-0">
              <h2 className="text-lg font-semibold">Nouvelle livraison</h2>
              <button onClick={onClose} className="p-2 hover:bg-muted rounded-xl transition-colors">
                <X className="w-5 h-5 text-muted-foreground" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              
              {/* SÉLECTEUR DE MAGASIN AFFILIÉ */}
              {!propCompanyId && (
                <div className="space-y-1.5">
                  <label className="text-sm font-medium flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-primary" />
                    Magasin de destination *
                  </label>
                  {isLoadingCompanies ? (
                    <div className="p-3 bg-muted/30 rounded-xl flex items-center gap-2 text-sm text-muted-foreground">
                      <Loader2 className="w-4 h-4 animate-spin" /> Chargement des magasins...
                    </div>
                  ) : availableCompanies.length === 0 ? (
                    <div className="p-3 bg-destructive/5 border border-destructive/20 text-destructive rounded-xl text-xs">
                      Aucun magasin affilié "approuvé" trouvé.
                    </div>
                  ) : (
                    <select
                      value={selectedCompanyId}
                      onChange={(e) => setSelectedCompanyId(e.target.value)}
                      className="input-field appearance-none cursor-pointer"
                    >
                      <option value="" disabled>-- Sélectionner le magasin --</option>
                      {availableCompanies.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              {/* SÉLECTEUR DE LIVREUR (AFFICHÉ SEULEMENT SI LISTE NON VIDE) */}
              {drivers.length > 0 && (
                <div className="space-y-1.5">
                  <label className="text-sm font-medium flex items-center gap-2">
                    <Truck className="w-4 h-4 text-primary" />
                    Assigner un livreur (optionnel)
                  </label>
                  <select
                    value={selectedDriverId}
                    onChange={(e) => setSelectedDriverId(e.target.value)}
                    className="input-field appearance-none cursor-pointer"
                  >
                    <option value="">-- Non assigné --</option>
                    {drivers.map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1.5 pt-2">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium">Adresse de livraison *</label>
                  <button type="button" onClick={() => setIsFavoritesOpen(true)} className="flex items-center gap-1 text-xs text-warning font-medium">
                    <Star className="w-3 h-3 fill-current" /> Favoris
                  </button>
                </div>
                <PlacesAutocomplete value={address} onChange={setAddress} onSelect={handlePlaceSelect} placeholder="Rechercher l'adresse..." />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium">Nom du client *</label>
                <div className="relative">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                  <input type="text" value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Nom et prénom" className="input-field pl-12" required />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium">Téléphone</label>
                <div className="relative">
                  <Phone className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                  <input type="tel" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="06..." className="input-field pl-12" />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium">Notes (Bâtiment, Code, Étage...)</label>
                <div className="relative">
                  <FileText className="absolute left-4 top-3.5 w-5 h-5 text-muted-foreground" />
                  <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Détails importants..." rows={2} className="input-field pl-12 resize-none" />
                </div>
              </div>

              {selectedLat && (
                <div className="bg-primary/5 border border-primary/20 rounded-2xl p-4 flex items-center gap-4">
                  <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center shrink-0">
                    {isCalculatingTime ? <Loader2 className="w-6 h-6 text-primary animate-spin" /> : <Route className="w-6 h-6 text-primary" />}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground">Itinéraire calculé</p>
                    {estimatedTime && <p className="text-xs text-muted-foreground">{estimatedTime} min estimées • {estimatedDistance} km</p>}
                  </div>
                </div>
              )}
            </form>

            {/* Action Button */}
            <div className="p-6 border-t border-border bg-card shrink-0">
              <button 
                onClick={handleSubmit} 
                disabled={isSubmitting || !address || !customerName || !selectedLat || !selectedCompanyId} 
                className="btn-primary w-full flex items-center justify-center gap-2 py-4 text-base disabled:opacity-50"
              >
                {isSubmitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <><MapPin className="w-5 h-5" />Ajouter la livraison</>}
              </button>
            </div>

            {/* Favorite Modal */}
            <FavoriteAddresses
              isOpen={isFavoritesOpen}
              onClose={() => setIsFavoritesOpen(false)}
              onSelectFavorite={handleSelectFavorite}
              mode="select"
            />
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

export default AddDeliverySheet;