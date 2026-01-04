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
  Clock,
  Loader2,
  MapPin,
  Route,
  Star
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

interface AddDeliverySheetProps {
  isOpen: boolean;
  onClose: () => void;
  companyId?: string;
}

const AddDeliverySheet: React.FC<AddDeliverySheetProps> = ({ isOpen, onClose, companyId: propCompanyId }) => {
  const { apiKey } = useGoogleMaps();
  const { companyId: authCompanyId, session } = useAuth();
  const companyId = propCompanyId || authCompanyId;

  const [address, setAddress] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedLat, setSelectedLat] = useState<number | null>(null);
  const [selectedLng, setSelectedLng] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [estimatedTime, setEstimatedTime] = useState<number | null>(null);
  const [estimatedDistance, setEstimatedDistance] = useState<number | null>(null);
  const [isCalculatingTime, setIsCalculatingTime] = useState(false);
  const [isFavoritesOpen, setIsFavoritesOpen] = useState(false);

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

  const handlePlaceSelect = (place: { address: string; lat: number; lng: number; placeId?: string }) => {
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
    
    if (!address || !customerName || !selectedLat || !selectedLng) {
      toast.error('Veuillez remplir tous les champs obligatoires');
      return;
    }

    if (!companyId) {
      toast.error('Entreprise non trouvée');
      return;
    }

    setIsSubmitting(true);

    try {
      const { error } = await supabase
        .from('deliveries')
        .insert({
          company_id: companyId,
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

      toast.success('Livraison ajoutée!');
      setAddress('');
      setCustomerName('');
      setCustomerPhone('');
      setNotes('');
      setSelectedLat(null);
      setSelectedLng(null);
      setEstimatedTime(null);
      setEstimatedDistance(null);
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
            className="fixed bottom-0 left-0 right-0 bg-card rounded-t-3xl z-50 max-h-[90vh] overflow-hidden flex flex-col"
          >
            <div className="flex justify-center pt-3 pb-2">
              <div className="w-12 h-1 bg-muted rounded-full" />
            </div>
            <div className="flex items-center justify-between px-6 pb-4 border-b border-border">
              <h2 className="text-lg font-semibold text-foreground">Nouvelle livraison</h2>
              <button onClick={onClose} className="p-2 hover:bg-muted rounded-xl transition-colors">
                <X className="w-5 h-5 text-muted-foreground" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 sm:space-y-5">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm font-medium text-foreground">Adresse *</label>
                  <button
                    type="button"
                    onClick={() => setIsFavoritesOpen(true)}
                    className="flex items-center gap-1 text-xs text-warning hover:text-warning/80 font-medium"
                  >
                    <Star className="w-3 h-3" />
                    Favoris
                  </button>
                </div>
                <PlacesAutocomplete value={address} onChange={setAddress} onSelect={handlePlaceSelect} placeholder="Rechercher..." />
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5">Nom du client *</label>
                <div className="relative">
                  <User className="absolute left-4 top-3.5 w-5 h-5 text-muted-foreground" />
                  <input type="text" value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Nom complet" className="input-field pl-12" required />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5">Téléphone</label>
                <div className="relative">
                  <Phone className="absolute left-4 top-3.5 w-5 h-5 text-muted-foreground" />
                  <input type="tel" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="+33 6 12 34 56 78" className="input-field pl-12" />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5">Notes</label>
                <div className="relative">
                  <FileText className="absolute left-4 top-3.5 w-5 h-5 text-muted-foreground" />
                  <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Instructions..." rows={2} className="input-field pl-12 resize-none" />
                </div>
              </div>
              {selectedLat && (
                <div className="bg-primary/5 border border-primary/20 rounded-xl p-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center">
                      {isCalculatingTime ? <Loader2 className="w-5 h-5 text-primary animate-spin" /> : <Route className="w-5 h-5 text-primary" />}
                    </div>
                    <div>
                      <p className="text-sm font-medium">Estimation</p>
                      {estimatedTime && <p className="text-xs text-muted-foreground">{estimatedTime} min • {estimatedDistance} km</p>}
                    </div>
                  </div>
                </div>
              )}
              <button type="submit" disabled={isSubmitting || !address || !customerName || !selectedLat} className="btn-primary w-full flex items-center justify-center gap-2 disabled:opacity-50">
                {isSubmitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <><MapPin className="w-5 h-5" />Ajouter</>}
              </button>
            </form>

            {/* Favorites Modal */}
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
