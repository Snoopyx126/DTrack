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
  Building2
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

interface AddDeliverySheetProps {
  isOpen: boolean;
  onClose: () => void;
  companyId?: string; // Si passé en prop, on cache le sélecteur (cas du Manager)
}

const AddDeliverySheet: React.FC<AddDeliverySheetProps> = ({ isOpen, onClose, companyId: propCompanyId }) => {
  const { session } = useAuth();
  
  // États de l'entreprise
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>(propCompanyId || '');
  const [availableCompanies, setAvailableCompanies] = useState<CompanyOption[]>([]);
  const [isLoadingCompanies, setIsLoadingCompanies] = useState(false);

  // États du formulaire
  const [address, setAddress] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedLat, setSelectedLat] = useState<number | null>(null);
  const [selectedLng, setSelectedLng] = useState<number | null>(null);
  
  // États de statut
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [estimatedTime, setEstimatedTime] = useState<number | null>(null);
  const [estimatedDistance, setEstimatedDistance] = useState<number | null>(null);
  const [isCalculatingTime, setIsCalculatingTime] = useState(false);
  const [isFavoritesOpen, setIsFavoritesOpen] = useState(false);

  // 1. Charger les entreprises liées au chauffeur
  useEffect(() => {
    if (isOpen && session?.user?.id && !propCompanyId) {
      fetchAffiliatedCompanies();
    } else if (propCompanyId) {
      setSelectedCompanyId(propCompanyId);
    }
  }, [isOpen, session?.user?.id, propCompanyId]);

  const fetchAffiliatedCompanies = async () => {
    setIsLoadingCompanies(true);
    try {
      // On utilise 'as any' pour éviter les erreurs TypeScript sur les tables récentes
      const { data: links, error: linkError } = await supabase
        .from('company_drivers' as any)
        .select('company_id')
        .eq('driver_id', session!.user.id);

      if (linkError) throw linkError;

      const companyIds = (links as any[] || []).map((l) => l.company_id);
      
      if (companyIds.length === 0) {
        setAvailableCompanies([]);
        return;
      }

      // Récupérer les noms des entreprises (Vérifiez si votre table est 'companies' ou 'profiles')
      const { data: companies, error: companyError } = await supabase
        .from('companies') 
        .select('user_id, name')
        .in('user_id', companyIds);

      if (companyError) throw companyError;

      const formatted = (companies || []).map((c: any) => ({
        id: c.user_id,
        name: c.name || 'Entreprise sans nom'
      }));

      setAvailableCompanies(formatted);
      
      // Sélection auto si une seule entreprise
      if (formatted.length === 1) {
        setSelectedCompanyId(formatted[0].id);
      }
    } catch (error) {
      console.error('Erreur entreprises:', error);
      toast.error("Erreur lors du chargement des entreprises");
    } finally {
      setIsLoadingCompanies(false);
    }
  };

  // 2. Calculer le temps de trajet (Google Maps)
  useEffect(() => {
    if (!selectedLat || !selectedLng || !window.google) return;

    const calculateTime = async () => {
      setIsCalculatingTime(true);
      try {
        const directionsService = new google.maps.DirectionsService();
        const origin = { lat: 48.8566, lng: 2.3522 }; // Point de départ par défaut (Paris)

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
          driver_id: session?.user.id,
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

      toast.success('Livraison ajoutée !');
      // Reset formulaire
      setAddress('');
      setCustomerName('');
      setCustomerPhone('');
      setNotes('');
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
            {/* Barre de drag mobile */}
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

            {/* Formulaire scrollable */}
            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              
              {/* Sélecteur d'entreprise (si pas de propId) */}
              {!propCompanyId && (
                <div className="space-y-1.5">
                  <label className="text-sm font-medium flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-primary" />
                    Pour quel magasin ?
                  </label>
                  {isLoadingCompanies ? (
                    <div className="p-3 bg-muted/30 rounded-xl flex items-center gap-2 text-sm">
                      <Loader2 className="w-4 h-4 animate-spin" /> Chargement...
                    </div>
                  ) : (
                    <select
                      value={selectedCompanyId}
                      onChange={(e) => setSelectedCompanyId(e.target.value)}
                      className="w-full p-3 rounded-xl bg-background border border-input focus:ring-2 focus:ring-primary outline-none appearance-none"
                    >
                      <option value="" disabled>-- Choisir le magasin --</option>
                      {availableCompanies.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              {/* Adresse */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium">Adresse *</label>
                  <button type="button" onClick={() => setIsFavoritesOpen(true)} className="flex items-center gap-1 text-xs text-warning font-medium">
                    <Star className="w-3 h-3 fill-current" /> Favoris
                  </button>
                </div>
                <PlacesAutocomplete value={address} onChange={setAddress} onSelect={handlePlaceSelect} placeholder="Rechercher une adresse..." />
              </div>

              {/* Nom Client */}
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Nom du client *</label>
                <div className="relative">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                  <input type="text" value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Nom complet" className="input-field pl-12" required />
                </div>
              </div>

              {/* Téléphone */}
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Téléphone</label>
                <div className="relative">
                  <Phone className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                  <input type="tel" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="06..." className="input-field pl-12" />
                </div>
              </div>

              {/* Notes */}
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Notes (Code, étage...)</label>
                <div className="relative">
                  <FileText className="absolute left-4 top-3.5 w-5 h-5 text-muted-foreground" />
                  <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Instructions de livraison..." rows={2} className="input-field pl-12 resize-none" />
                </div>
              </div>

              {/* Estimation Visuelle */}
              {selectedLat && (
                <div className="bg-primary/5 border border-primary/20 rounded-2xl p-4 flex items-center gap-4">
                  <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center shrink-0">
                    {isCalculatingTime ? <Loader2 className="w-6 h-6 text-primary animate-spin" /> : <Route className="w-6 h-6 text-primary" />}
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Calcul de l'itinéraire</p>
                    {estimatedTime && <p className="text-xs text-muted-foreground">{estimatedTime} min estimées ({estimatedDistance} km)</p>}
                  </div>
                </div>
              )}
            </form>

            {/* Footer avec Bouton Valider */}
            <div className="p-6 border-t border-border bg-card shrink-0">
              <button 
                onClick={handleSubmit} 
                disabled={isSubmitting || !address || !customerName || !selectedLat || !selectedCompanyId} 
                className="btn-primary w-full flex items-center justify-center gap-2 py-4 text-base disabled:opacity-50 shadow-lg"
              >
                {isSubmitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <><MapPin className="w-5 h-5" />Ajouter la livraison</>}
              </button>
            </div>

            {/* Modale des Favoris */}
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