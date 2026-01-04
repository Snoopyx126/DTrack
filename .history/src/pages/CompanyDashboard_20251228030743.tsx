import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

// Layout & UI
import DashboardLayout from '@/components/DashboardLayout';
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

// Icons
import {
  LayoutDashboard, Truck, Package, Users, Settings, Plus, 
  Clock, CheckCircle2, Search, Filter, Trash2, RefreshCw, 
  Navigation, History, BarChart3, UserPlus, Image, X, MessageCircle,
  Star, Loader2
} from 'lucide-react';

// Components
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
  customer_phone: string | null;
  notes: string | null;
  status: string;
  order_index: number;
  estimated_time: number | null;
  estimated_distance: number | null;
  photo_url: string | null;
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
      // 1. Chercher le livreur dans les profils
      const { data: profile, error: searchError } = await supabase
        .from('profiles')
        .select('id, full_name')
        .eq('email', email.trim().toLowerCase())
        .maybeSingle();

      if (searchError || !profile) {
        throw new Error("Aucun utilisateur trouvé avec cet email. Le livreur doit d'abord créer son compte.");
      }

      // 2. Créer l'affiliation approuvée directement
      const { error: linkError } = await supabase
        .from('driver_affiliations')
        .insert({
          company_id: companyId,
          driver_id: profile.id,
          status: 'approved'
        });

      if (linkError) {
        if (linkError.code === '23505') throw new Error("Ce livreur est déjà affilié à votre magasin.");
        throw linkError;
      }

      toast.success(`Livreur ${profile.full_name || email} ajouté avec succès !`);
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
        Ajouter un livreur à l'équipe
      </h3>
      <form onSubmit={handleAddDriver} className="flex gap-2">
        <input
          type="email"
          placeholder="Email du livreur (ex: paul@mail.com)"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="flex-1 px-3 py-2 bg-background border rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary"
          required
        />
        <Button type="submit" size="sm" disabled={isAdding} className="gap-2">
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

  // --- State ---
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

  // --- Logic : Fetch Data ---
  const fetchDeliveries = async () => {
    if (!companyId) return;
    try {
      const { data, error } = await supabase
        .from('deliveries')
        .select('*')
        .eq('company_id', companyId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      setDeliveries(data || []);
    } catch (error) { console.error(error); } finally { setIsLoading(false); }
  };

  const fetchDrivers = async () => {
    if (!companyId) return;
    try {
      const { data: affiliations } = await supabase
        .from('driver_affiliations')
        .select('driver_id')
        .eq('company_id', companyId)
        .eq('status', 'approved');
      
      const driverIds = (affiliations || []).map(a => a.driver_id);
      if (driverIds.length === 0) { setDrivers([]); return; }

      const driversWithInfo = await Promise.all(
        driverIds.map(async (driverId) => {
          const { data: profile } = await supabase.from('profiles').select('full_name, email').eq('id', driverId).single();
          const { data: location } = await supabase.from('driver_locations').select('lat, lng').eq('driver_id', driverId).maybeSingle();
          const { count } = await supabase.from('deliveries').select('*', { count: 'exact', head: true }).eq('driver_id', driverId).in('status', ['pending', 'in_progress']);
          return { 
            id: driverId, 
            name: profile?.full_name || 'Livreur', 
            email: profile?.email || '', 
            is_online: !!location, 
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

  // --- Handlers ---
  const handleLogout = () => { logout(); navigate('/auth'); };
  const handleDeleteDelivery = async (id: string) => { 
    try { 
      await supabase.from('deliveries').delete().eq('id', id); 
      toast.success('Livraison supprimée'); 
      fetchDeliveries(); 
    } catch { toast.error('Erreur'); } 
  };

  const handleAssignDriver = async (deliveryId: string, driverId: string) => { 
    try { 
      await supabase.from('deliveries').update({ driver_id: driverId, status: 'pending' }).eq('id', deliveryId); 
      toast.success('Chauffeur assigné'); 
      setAssigningDelivery(null); 
      fetchDeliveries(); 
    } catch { toast.error("Erreur lors de l'assignation"); } 
  };

  // --- Stats Helpers ---
  const pendingDeliveries = deliveries.filter(d => d.status === 'pending');
  const inProgressDeliveries = deliveries.filter(d => d.status === 'in_progress');
  const completedDeliveries = deliveries.filter(d => d.status === 'completed');
  const filteredDeliveries = deliveries.filter(d =>
    d.customer_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    d.address.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const statsCards = [
    { label: 'Attente', value: pendingDeliveries.length, icon: Clock, color: 'text-warning', bgColor: 'bg-warning/10' },
    { label: 'En cours', value: inProgressDeliveries.length, icon: Truck, color: 'text-primary', bgColor: 'bg-primary/10' },
    { label: 'Finies', value: completedDeliveries.length, icon: CheckCircle2, color: 'text-success', bgColor: 'bg-success/10' },
    { label: 'Livreurs', value: drivers.length, icon: Users, color: 'text-foreground', bgColor: 'bg-muted' },
  ];

  // --- Sidebar ---
  const SidebarContent = (
    <div className="space-y-6">
      <div className="space-y-1">
        <p className="px-2 text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-2">Opérations</p>
        <Button variant={activeTab === 'overview' ? "secondary" : "ghost"} className="w-full justify-start gap-3" onClick={() => setActiveTab('overview')}>
          <LayoutDashboard className="w-4 h-4" /> Vue d'ensemble
        </Button>
        <Button variant={activeTab === 'deliveries' ? "secondary" : "ghost"} className="w-full justify-start gap-3" onClick={() => setActiveTab('deliveries')}>
          <Package className="w-4 h-4" /> Livraisons
        </Button>
        <Button variant={activeTab === 'tracking' ? "secondary" : "ghost"} className="w-full justify-start gap-3" onClick={() => setActiveTab('tracking')}>
          <Navigation className="w-4 h-4" /> Suivi Live
        </Button>
        <Button variant={activeTab === 'drivers' ? "secondary" : "ghost"} className="w-full justify-start gap-3" onClick={() => setActiveTab('drivers')}>
          <Users className="w-4 h-4" /> Équipe Livreurs
        </Button>
      </div>
      <Separator />
      <div className="space-y-1">
        <p className="px-2 text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-2">Archives</p>
        <Button variant={activeTab === 'history' ? "secondary" : "ghost"} className="w-full justify-start gap-3" onClick={() => setActiveTab('history')}>
          <History className="w-4 h-4" /> Historique
        </Button>
        <Button variant={activeTab === 'stats' ? "secondary" : "ghost"} className="w-full justify-start gap-3" onClick={() => setActiveTab('stats')}>
          <BarChart3 className="w-4 h-4" /> Stats
        </Button>
      </div>
    </div>
  );

  return (
    <DashboardLayout user={user} onLogout={handleLogout} title="Manager" sidebarContent={SidebarContent}>
      <div className="flex flex-col h-full bg-background">
        
        {/* HEADER */}
        <header className="bg-card border-b px-4 py-4 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-xl font-bold">
              {activeTab === 'overview' ? 'Tableau de bord' : activeTab === 'drivers' ? 'Mon Équipe' : 'Gestion'}
            </h2>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => { fetchDeliveries(); fetchDrivers(); }} className="h-9">
              <RefreshCw className={`w-4 h-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} /> Actualiser
            </Button>
            <Button size="sm" onClick={() => setIsAddSheetOpen(true)} className="h-9 gap-2">
              <Plus className="w-4 h-4" /> Nouvelle course
            </Button>
          </div>
        </header>

        {/* CONTENT */}
        <div className="flex-1 overflow-auto p-4 sm:p-6 pb-20">
          
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {statsCards.map((stat) => (
                  <div key={stat.label} className="bg-card border rounded-xl p-4">
                    <div className="flex justify-between items-start">
                      <div className={`p-2 rounded-lg ${stat.bgColor}`}><stat.icon className={`w-4 h-4 ${stat.color}`} /></div>
                      <span className="text-2xl font-bold">{stat.value}</span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-2">{stat.label}</p>
                  </div>
                ))}
              </div>
              
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <div className="bg-card border rounded-2xl h-80 overflow-hidden shadow-sm">
                  <DeliveryMap deliveries={deliveries.filter(d => d.status !== 'completed').map(d => ({ 
                    id: d.id, address: d.address, lat: d.lat, lng: d.lng, customerName: d.customer_name, status: d.status as any, order: d.order_index 
                  }))} showAllMarkers />
                </div>
                <div className="bg-card border rounded-2xl shadow-sm overflow-hidden">
                  <div className="p-4 border-b font-bold">Livraisons récentes</div>
                  <div className="divide-y overflow-y-auto max-h-64">
                    {deliveries.slice(0, 6).map(d => (
                      <div key={d.id} className="p-3 flex items-center gap-3 hover:bg-muted/50">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${d.status === 'completed' ? 'bg-success/20 text-success' : 'bg-primary/20 text-primary'}`}>
                          {d.status === 'completed' ? <CheckCircle2 className="w-4 h-4" /> : '•'}
                        </div>
                        <div className="flex-1 truncate">
                          <p className="text-sm font-semibold truncate">{d.customer_name}</p>
                          <p className="text-[10px] text-muted-foreground truncate">{d.address}</p>
                        </div>
                        {!d.driver_id && d.status !== 'completed' && (
                          <Button size="icon" variant="ghost" className="h-8 w-8 text-primary" onClick={() => setAssigningDelivery(d.id)}>
                            <UserPlus className="w-4 h-4" />
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'drivers' && (
            <div className="max-w-3xl mx-auto space-y-6">
              {/* FORMULAIRE D'AJOUT RÉEL */}
              {companyId && <AddDriverForm companyId={companyId} onDriverAdded={fetchDrivers} />}
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {drivers.map(d => (
                  <div key={d.id} className="bg-card border p-4 rounded-xl flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-muted rounded-full flex items-center justify-center font-bold relative">
                        {d.name.charAt(0)}
                        <span className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-card ${d.is_online ? 'bg-success' : 'bg-muted-foreground'}`} />
                      </div>
                      <div>
                        <p className="text-sm font-bold">{d.name}</p>
                        <p className="text-[10px] text-muted-foreground">{d.email}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] font-bold bg-primary/10 text-primary px-2 py-1 rounded-full">
                        {d.deliveries_count} courses
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'deliveries' && (
            <div className="space-y-4">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Chercher un client ou une rue..." className="w-full pl-10 pr-4 py-2 bg-card border rounded-xl outline-none" />
                </div>
              </div>
              <div className="bg-card border rounded-xl overflow-hidden shadow-sm">
                <table className="w-full text-sm text-left">
                  <thead className="bg-muted/50 border-b">
                    <tr><th className="p-4 font-bold">Client / Adresse</th><th className="p-4 font-bold">Livreur</th><th className="p-4 font-bold">Statut</th><th className="p-4"></th></tr>
                  </thead>
                  <tbody className="divide-y">
                    {filteredDeliveries.map(d => (
                      <tr key={d.id} className="hover:bg-muted/30">
                        <td className="p-4">
                          <p className="font-bold">{d.customer_name}</p>
                          <p className="text-xs text-muted-foreground truncate max-w-xs">{d.address}</p>
                        </td>
                        <td className="p-4">
                          {d.driver_id ? (
                            <span className="text-xs font-medium">{drivers.find(dr => dr.id === d.driver_id)?.name || 'Assigné'}</span>
                          ) : (
                            <Button size="sm" variant="link" className="p-0 text-primary h-auto" onClick={() => setAssigningDelivery(d.id)}>+ Assigner</Button>
                          )}
                        </td>
                        <td className="p-4">
                          <span className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase ${d.status === 'completed' ? 'bg-success/20 text-success' : 'bg-warning/20 text-warning'}`}>
                            {d.status === 'completed' ? 'Livré' : 'Attente'}
                          </span>
                        </td>
                        <td className="p-4 text-right">
                          <Button size="icon" variant="ghost" className="text-destructive h-8 w-8" onClick={() => handleDeleteDelivery(d.id)}><Trash2 className="w-4 h-4" /></Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Autres onglets */}
          {activeTab === 'tracking' && <RealTimeTracking />}
          {activeTab === 'history' && <DeliveryHistory />}
          {activeTab === 'stats' && <DeliveryStats />}
        </div>
      </div>

      {/* MODALES */}
      <AddDeliverySheet isOpen={isAddSheetOpen} onClose={() => { setIsAddSheetOpen(false); fetchDeliveries(); }} companyId={companyId || undefined} />
      <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
      <FavoriteAddresses isOpen={isFavoritesOpen} onClose={() => setIsFavoritesOpen(false)} mode="manage" />
      <ChatComponent isOpen={isChatOpen} onClose={() => setIsChatOpen(false)} userType="company" companyId={companyId || undefined} />

      {/* BOUTON CHAT FLOTTANT */}
      <Button className="fixed bottom-6 right-6 h-12 w-12 rounded-full shadow-2xl z-50" onClick={() => setIsChatOpen(true)}><MessageCircle className="w-6 h-6" /></Button>

      {/* POPUP ASSIGNATION */}
      <AnimatePresence>
        {assigningDelivery && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setAssigningDelivery(null)} className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
            <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="relative bg-card p-6 rounded-2xl w-full max-w-sm shadow-2xl border">
              <h3 className="text-lg font-bold mb-4">Assigner à quel livreur ?</h3>
              <div className="space-y-2 max-h-60 overflow-y-auto pr-2">
                {drivers.map(d => (
                  <button key={d.id} onClick={() => handleAssignDriver(assigningDelivery, d.id)} className="w-full p-4 bg-muted hover:bg-primary/10 rounded-xl flex items-center justify-between transition-colors border border-transparent hover:border-primary/30">
                    <span className="font-semibold">{d.name}</span>
                    <Truck className="w-4 h-4 text-muted-foreground" />
                  </button>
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