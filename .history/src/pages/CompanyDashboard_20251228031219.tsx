import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

// UI Components
import DashboardLayout from '@/components/DashboardLayout';
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  LayoutDashboard, Truck, Package, Users, Settings, Plus, 
  Clock, CheckCircle2, Search, Filter, Trash2, RefreshCw, 
  Navigation, History, BarChart3, UserPlus, X, MessageCircle,
  Star, Loader2
} from 'lucide-react';

// Specialized Components
import DeliveryMap from '@/components/DeliveryMap';
import AddDeliverySheet from '@/components/AddDeliverySheet';
import RealTimeTracking from '@/components/RealTimeTracking';
import DeliveryHistory from '@/components/DeliveryHistory';
import DeliveryStats from '@/components/DeliveryStats';
import DriverAffiliation from '@/components/DriverAffiliation';
import ChatComponent from '@/components/ChatComponent';
import SettingsModal from '@/components/SettingsModal';
import FavoriteAddresses from '@/components/FavoriteAddresses';

// --- Interfaces ---
interface Delivery {
  id: string;
  address: string;
  lat: number;
  lng: number;
  customer_name: string;
  status: string;
  driver_id: string | null;
  created_at: string;
}

interface Driver {
  id: string;
  name: string;
  email: string;
  is_online: boolean;
  deliveries_count: number;
}

type TabType = 'overview' | 'deliveries' | 'tracking' | 'drivers' | 'history' | 'stats';

// --- Composant Interne : Formulaire d'ajout de Livreur ---
const AddDriverForm: React.FC<{ companyId: string; onDriverAdded: () => void }> = ({ companyId, onDriverAdded }) => {
  const [email, setEmail] = useState('');
  const [isAdding, setIsAdding] = useState(false);

  const handleAddDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setIsAdding(true);

    try {
      // 1. Chercher le livreur par email dans TA table profiles
      const { data: profile, error: searchError } = await supabase
        .from('profiles')
        .select('user_id, name')
        .eq('email', email.trim().toLowerCase())
        .maybeSingle();

      if (searchError || !profile) {
        throw new Error("Aucun compte trouvé avec cet email.");
      }

      // 2. Créer l'affiliation dans driver_affiliations
      const { error: linkError } = await supabase
        .from('driver_affiliations')
        .insert({
          company_id: companyId,
          driver_id: (profile as any).user_id, // On utilise user_id comme tu l'as précisé
          status: 'approved'
        });

      if (linkError) {
        if (linkError.code === '23505') throw new Error("Ce livreur est déjà affilié.");
        throw linkError;
      }

      toast.success(`Livreur ${(profile as any).name} ajouté !`);
      setEmail('');
      onDriverAdded();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <div className="bg-muted/30 p-4 rounded-xl border border-dashed border-border mb-6">
      <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
        <UserPlus className="w-4 h-4 text-primary" />
        Ajouter un livreur par email
      </h3>
      <form onSubmit={handleAddDriver} className="flex gap-2">
        <input
          type="email"
          placeholder="email@livreur.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="flex-1 px-3 py-2 bg-background border rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary"
          required
        />
        <Button type="submit" size="sm" disabled={isAdding}>
          {isAdding ? <Loader2 className="w-4 h-4 animate-spin" /> : "Affilier"}
        </Button>
      </form>
    </div>
  );
};

// --- Composant Principal ---
const CompanyDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { user, logout, companyId } = useAuth();

  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [isAddSheetOpen, setIsAddSheetOpen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isFavoritesOpen, setIsFavoritesOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [assigningDelivery, setAssigningDelivery] = useState<string | null>(null);

  // --- Fetching ---
  const fetchDeliveries = async () => {
    if (!companyId) return;
    try {
      const { data, error } = await supabase.from('deliveries').select('*').eq('company_id', companyId).order('created_at', { ascending: false });
      if (error) throw error;
      setDeliveries(data || []);
    } catch (error) { console.error(error); } finally { setIsLoading(false); }
  };

  const fetchDrivers = async () => {
    if (!companyId) return;
    try {
      const { data: affiliations } = await supabase.from('driver_affiliations').select('driver_id').eq('company_id', companyId).eq('status', 'approved');
      const driverIds = (affiliations || []).map(a => a.driver_id);
      if (driverIds.length === 0) { setDrivers([]); return; }

      const driversWithInfo = await Promise.all(
        driverIds.map(async (dId) => {
          const { data: p } = await supabase.from('profiles').select('name, email').eq('user_id', dId).single();
          const { data: loc } = await supabase.from('driver_locations').select('lat').eq('driver_id', dId).maybeSingle();
          const { count } = await supabase.from('deliveries').select('*', { count: 'exact', head: true }).eq('driver_id', dId).in('status', ['pending', 'in_progress']);
          return { 
            id: dId, 
            name: (p as any)?.name || 'Livreur', 
            email: (p as any)?.email || '', 
            is_online: !!loc, 
            deliveries_count: count || 0 
          };
        })
      );
      setDrivers(driversWithInfo);
    } catch (error) { console.error(error); }
  };

  useEffect(() => {
    fetchDeliveries();
    fetchDrivers();
  }, [companyId]);

  const handleLogout = () => { logout(); navigate('/auth'); };
  
  const handleAssignDriver = async (deliveryId: string, driverId: string) => { 
    try { 
      await supabase.from('deliveries').update({ driver_id: driverId, status: 'pending' }).eq('id', deliveryId); 
      toast.success('Chauffeur assigné'); 
      setAssigningDelivery(null); 
      fetchDeliveries(); 
    } catch { toast.error("Erreur d'assignation"); } 
  };

  // --- Stats ---
  const statsCards = [
    { label: 'Attente', value: deliveries.filter(d => d.status === 'pending').length, icon: Clock, color: 'text-warning', bgColor: 'bg-warning/10' },
    { label: 'En cours', value: deliveries.filter(d => d.status === 'in_progress').length, icon: Truck, color: 'text-primary', bgColor: 'bg-primary/10' },
    { label: 'Terminées', value: deliveries.filter(d => d.status === 'completed').length, icon: CheckCircle2, color: 'text-success', bgColor: 'bg-success/10' },
    { label: 'Équipe', value: drivers.length, icon: Users, color: 'text-foreground', bgColor: 'bg-muted' },
  ];

  return (
    <DashboardLayout user={user} onLogout={handleLogout} title="Manager" sidebarContent={
      <div className="space-y-4 pt-4">
        <Button variant={activeTab === 'overview' ? "secondary" : "ghost"} className="w-full justify-start gap-3" onClick={() => setActiveTab('overview')}><LayoutDashboard className="w-4 h-4" /> Dashboard</Button>
        <Button variant={activeTab === 'deliveries' ? "secondary" : "ghost"} className="w-full justify-start gap-3" onClick={() => setActiveTab('deliveries')}><Package className="w-4 h-4" /> Courses</Button>
        <Button variant={activeTab === 'drivers' ? "secondary" : "ghost"} className="w-full justify-start gap-3" onClick={() => setActiveTab('drivers')}><Users className="w-4 h-4" /> Équipe</Button>
        <Separator />
        <Button variant={activeTab === 'history' ? "secondary" : "ghost"} className="w-full justify-start gap-3" onClick={() => setActiveTab('history')}><History className="w-4 h-4" /> Archives</Button>
      </div>
    }>
      <div className="flex flex-col h-full bg-background">
        <header className="bg-card border-b px-6 py-4 flex items-center justify-between">
          <h2 className="text-xl font-bold">Panel Administration</h2>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => { fetchDeliveries(); fetchDrivers(); }}><RefreshCw className={`w-4 h-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} /> Sync</Button>
            <Button size="sm" onClick={() => setIsAddSheetOpen(true)}><Plus className="w-4 h-4 mr-2" /> Livraison</Button>
          </div>
        </header>

        <div className="flex-1 overflow-auto p-6">
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {statsCards.map((s) => (
                  <div key={s.label} className="bg-card border rounded-xl p-4">
                    <div className="flex justify-between items-start">
                      <div className={`p-2 rounded-lg ${s.bgColor}`}><s.icon className={`w-4 h-4 ${s.color}`} /></div>
                      <span className="text-2xl font-bold">{s.value}</span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-2">{s.label}</p>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <div className="bg-card border rounded-2xl h-80 overflow-hidden shadow-sm">
                  <DeliveryMap deliveries={deliveries.filter(d => d.status !== 'completed').map(d => ({ 
                    id: d.id, address: d.address, lat: d.lat, lng: d.lng, customerName: d.customer_name, status: d.status as any, order: 0 
                  }))} showAllMarkers />
                </div>
                <div className="bg-card border rounded-2xl p-4">
                  <h3 className="font-bold mb-4">Dernières activités</h3>
                  <div className="space-y-3">
                    {deliveries.slice(0, 5).map(d => (
                      <div key={d.id} className="flex items-center justify-between p-2 hover:bg-muted/50 rounded-lg">
                        <div className="truncate pr-4">
                          <p className="text-sm font-semibold">{d.customer_name}</p>
                          <p className="text-[10px] text-muted-foreground truncate">{d.address}</p>
                        </div>
                        {!d.driver_id && <Button size="sm" onClick={() => setAssigningDelivery(d.id)} className="h-7 text-[10px]">Assigner</Button>}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'drivers' && (
            <div className="max-w-3xl mx-auto space-y-6">
              {companyId && <AddDriverForm companyId={companyId} onDriverAdded={fetchDrivers} />}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {drivers.map(d => (
                  <div key={d.id} className="bg-card border p-4 rounded-xl flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-primary/10 text-primary rounded-full flex items-center justify-center font-bold">{d.name.charAt(0)}</div>
                      <div>
                        <p className="text-sm font-bold">{d.name}</p>
                        <p className="text-[10px] text-muted-foreground">{d.email}</p>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold bg-muted px-2 py-1 rounded-full">{d.deliveries_count} packs</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'deliveries' && (
            <div className="space-y-4">
              <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Rechercher..." className="w-full p-2 bg-card border rounded-xl" />
              <div className="bg-card border rounded-xl overflow-hidden">
                <table className="w-full text-sm text-left">
                  <thead className="bg-muted/50 border-b">
                    <tr><th className="p-4">Client</th><th className="p-4">Livreur</th><th className="p-4">Statut</th></tr>
                  </thead>
                  <tbody>
                    {deliveries.filter(d => d.customer_name.toLowerCase().includes(searchQuery.toLowerCase())).map(d => (
                      <tr key={d.id} className="border-b">
                        <td className="p-4"><p className="font-bold">{d.customer_name}</p></td>
                        <td className="p-4">{d.driver_id ? 'Assigné' : <Button variant="link" size="sm" onClick={() => setAssigningDelivery(d.id)}>+ Assigner</Button>}</td>
                        <td className="p-4"><span className="text-[10px] font-bold p-1 bg-muted rounded">{d.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      <AddDeliverySheet isOpen={isAddSheetOpen} onClose={() => { setIsAddSheetOpen(false); fetchDeliveries(); }} companyId={companyId || undefined} />
      <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />

      {/* MODALE D'ASSIGNATION */}
      <AnimatePresence>
        {assigningDelivery && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
            <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }} className="bg-card p-6 rounded-2xl w-full max-w-xs shadow-2xl">
              <h3 className="font-bold mb-4">Assigner à :</h3>
              <div className="space-y-2">
                {drivers.map(d => (
                  <Button key={d.id} variant="outline" className="w-full justify-start" onClick={() => handleAssignDriver(assigningDelivery, d.id)}>{d.name}</Button>
                ))}
              </div>
              <Button variant="ghost" className="w-full mt-4" onClick={() => setAssigningDelivery(null)}>Annuler</Button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </DashboardLayout>
  );
};

export default CompanyDashboard;