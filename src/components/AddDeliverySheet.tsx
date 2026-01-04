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
  Truck,
  Clock,
  AlertCircle // Icône pour la priorité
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

interface DriverOption {
  id: string;
  name: string;
}

interface AddDeliverySheetProps {
  isOpen: boolean;
  onClose: () => void;
  companyId?: string; 
  drivers?: DriverOption[]; 
  editData?: any; // AJOUT POUR LA MODIFICATION
}

const AddDeliverySheet: React.FC<AddDeliverySheetProps> = ({ 
  isOpen, 
  onClose, 
  companyId: propCompanyId,
  drivers = [],
  editData // RÉCUPÉRATION DES DONNÉES D'ÉDITION
}) => {
  const { session } = useAuth();
  
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>(propCompanyId || '');
  const [availableCompanies, setAvailableCompanies] = useState<CompanyOption[]>([]);
  const [isLoadingCompanies, setIsLoadingCompanies] = useState(false);
  const [selectedDriverId, setSelectedDriverId] = useState<string>('');

  const [deliveryDeadline, setDeliveryDeadline] = useState<string>('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium'); // ÉTAT PRIORITÉ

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

  // LOGIQUE DE REMPLISSAGE POUR ÉDITION
  useEffect(() => {
    if (isOpen && editData) {
      setAddress(editData.address || '');
      setCustomerName(editData.customerName || editData.customer_name || '');
      setCustomerPhone(editData.customerPhone || editData.customer_phone || '');
      setNotes(editData.notes || '');
      setSelectedLat(editData.lat);
      setSelectedLng(editData.lng);
      setSelectedDriverId(editData.driver_id || '');
      setDeliveryDeadline(editData.delivery_deadline || '');
      setPriority(editData.priority || 'medium');
      if (editData.company_id) setSelectedCompanyId(editData.company_id);
    }
  }, [isOpen, editData]);

  useEffect(() => {
    if (isOpen && session?.user?.id && !propCompanyId && !editData) {
      fetchAffiliatedCompanies();
    } else if (propCompanyId) {
      setSelectedCompanyId(propCompanyId);
    }
  }, [isOpen, session?.user?.id, propCompanyId, editData]);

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
      let { data: companiesData } = await supabase
        .from('companies')
        .select('user_id, name')
        .in('user_id', companyIds);

      if (!companiesData || companiesData.length === 0) {
        const { data: retryData } = await supabase
          .from('companies')
          .select('id, user_id, name')
          .in('id', companyIds);
        companiesData = retryData;
      }

      const formatted = (companiesData || []).map((c: any) => ({
        id: c.user_id || c.id,
        name: c.name || 'Magasin sans nom'
      }));

      setAvailableCompanies(formatted);
      if (formatted.length === 1) setSelectedCompanyId(formatted[0].id);
    } catch (error) {
      console.error('Erreur chargement entreprises:', error);
    } finally {
      setIsLoadingCompanies(false);
    }
  };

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
      } catch (error) { console.error('Error:', error); } finally { setIsCalculatingTime(false); }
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
      const deliveryPayload = {
        company_id: selectedCompanyId,
        driver_id: selectedDriverId || null, 
        address,
        lat: selectedLat,
        lng: selectedLng,
        customer_name: customerName,
        customer_phone: customerPhone || null,
        notes: notes || null,
        status: editData ? editData.status : 'pending',
        estimated_time: estimatedTime || 15,
        estimated_distance: estimatedDistance || 5,
        delivery_deadline: deliveryDeadline || null,
        priority: priority, // AJOUT PRIORITÉ
      };

      if (editData) {
        const { error } = await supabase
          .from('deliveries')
          .update(deliveryPayload)
          .eq('id', editData.id);
        if (error) throw error;
        toast.success('Livraison mise à jour !');
      } else {
        const { error } = await supabase
          .from('deliveries')
          .insert({ ...deliveryPayload, order_index: 0 });
        if (error) throw error;
        toast.success('Livraison ajoutée !');
      }

      onClose();
    } catch (error: any) {
      toast.error(error.message || 'Erreur');
    } finally { setIsSubmitting(false); }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="fixed inset-0 bg-foreground/20 backdrop-blur-sm z-50" />
          <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} className="fixed bottom-0 left-0 right-0 bg-card rounded-t-3xl z-50 max-h-[92vh] overflow-hidden flex flex-col border-t border-border shadow-2xl">
            <div className="flex justify-center pt-3 pb-2 shrink-0">
              <div className="w-12 h-1 bg-muted rounded-full" />
            </div>

            <div className="flex items-center justify-between px-6 pb-4 border-b border-border shrink-0">
              <h2 className="text-lg font-semibold">{editData ? "Modifier la livraison" : "Nouvelle livraison"}</h2>
              <button onClick={onClose} className="p-2 hover:bg-muted rounded-xl transition-colors">
                <X className="w-5 h-5 text-muted-foreground" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 pb-10">
              
              {!propCompanyId && (
                <div className="space-y-1.5">
                  <label className="text-sm font-medium flex items-center gap-2"><Building2 className="w-4 h-4 text-primary" /> Magasin de destination *</label>
                  <select value={selectedCompanyId} onChange={(e) => setSelectedCompanyId(e.target.value)} className="input-field appearance-none cursor-pointer">
                    <option value="" disabled>-- Sélectionner le magasin --</option>
                    {availableCompanies.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
                  </select>
                </div>
              )}

              {/* PRIORITÉ - NOUVEAU COMPOSANT */}
              <div className="space-y-2">
                <label className="text-sm font-medium flex items-center gap-2"><AlertCircle className="w-4 h-4 text-primary" /> Niveau de priorité</label>
                <div className="flex gap-2 p-1 bg-muted rounded-xl">
                  {(['low', 'medium', 'high'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPriority(p)}
                      className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all capitalize ${
                        priority === p ? 'bg-card shadow-sm text-primary' : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {p === 'low' ? 'Basse' : p === 'medium' ? 'Normale' : 'Haute'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium flex items-center gap-2"><Truck className="w-4 h-4 text-primary" /> Livreur</label>
                  <select value={selectedDriverId} onChange={(e) => setSelectedDriverId(e.target.value)} className="input-field text-sm">
                    <option value="">-- Aucun --</option>
                    {drivers.map((d) => (<option key={d.id} value={d.id}>{d.name}</option>))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-medium flex items-center gap-2 text-warning"><Clock className="w-4 h-4" /> Avant quelle heure ?</label>
                  <input 
                    type="time" 
                    value={deliveryDeadline} 
                    onChange={(e) => setDeliveryDeadline(e.target.value)} 
                    className="input-field text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium">Adresse de livraison *</label>
                  <button type="button" onClick={() => setIsFavoritesOpen(true)} className="flex items-center gap-1 text-xs text-warning font-medium"><Star className="w-3 h-3 fill-current" /> Favoris</button>
                </div>
                <PlacesAutocomplete value={address} onChange={setAddress} onSelect={handlePlaceSelect} placeholder="Rechercher l'adresse..." />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Nom client *</label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <input type="text" value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Nom" className="input-field pl-10 text-sm" required />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Téléphone</label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <input type="tel" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="06..." className="input-field pl-10 text-sm" />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium">Notes</label>
                <div className="relative">
                  <FileText className="absolute left-4 top-3.5 w-5 h-5 text-muted-foreground" />
                  <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Détails..." rows={2} className="input-field pl-12 resize-none" />
                </div>
              </div>

              {selectedLat && (
                <div className="bg-primary/5 border border-primary/20 rounded-2xl p-4 flex items-center gap-4">
                  <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center shrink-0">
                    {isCalculatingTime ? <Loader2 className="w-5 h-5 text-primary animate-spin" /> : <Route className="w-5 h-5 text-primary" />}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground">Itinéraire calculé</p>
                    {estimatedTime && <p className="text-xs text-muted-foreground">{estimatedTime} min • {estimatedDistance} km</p>}
                  </div>
                </div>
              )}
            </form>

            <div className="p-6 border-t border-border bg-card shrink-0">
              <button onClick={handleSubmit} disabled={isSubmitting || !address || !customerName || !selectedLat || !selectedCompanyId} className="btn-primary w-full flex items-center justify-center gap-2 py-4 text-base disabled:opacity-50">
                {isSubmitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <><MapPin className="w-5 h-5" />{editData ? "Enregistrer les modifications" : "Ajouter la livraison"}</>}
              </button>
            </div>

            <FavoriteAddresses isOpen={isFavoritesOpen} onClose={() => setIsFavoritesOpen(false)} onSelectFavorite={handleSelectFavorite} mode="select" />
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

export default AddDeliverySheet;