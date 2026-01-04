import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

// Layout & UI
import DashboardLayout from '@/components/DashboardLayout';
import { Button } from "@/components/ui/button";

// Icons
import {
  LayoutDashboard, Truck, Package, Users, Settings, Plus, 
  Clock, CheckCircle2, Search, Filter, Trash2, RefreshCw, 
  Navigation, History, BarChart3, UserPlus, Image, X, MessageCircle
} from 'lucide-react';

// Components
import DeliveryMap from '@/components/DeliveryMap';
import AddDeliverySheet from '@/components/AddDeliverySheet';
import RealTimeTracking from '@/components/RealTimeTracking';
import DeliveryHistory from '@/components/DeliveryHistory';
import DeliveryStats from '@/components/DeliveryStats';
import DriverAffiliation from '@/components/DriverAffiliation';
import ChatComponent from '@/components/ChatComponent';

// --- Interfaces (Gardées identiques) ---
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

type TabType = 'overview' | 'deliveries' | 'tracking' | 'drivers' | 'history' | 'stats' | 'settings';

const CompanyDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { user, logout, companyId, session } = useAuth();

  // --- State ---
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [isAddSheetOpen, setIsAddSheetOpen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);
  const [assigningDelivery, setAssigningDelivery] = useState<string | null>(null);

  // --- Derived Data ---
  const pendingDeliveries = deliveries.filter(d => d.status === 'pending');
  const inProgressDeliveries = deliveries.filter(d => d.status === 'in_progress');
  const completedDeliveries = deliveries.filter(d => d.status === 'completed');

  const filteredDeliveries = deliveries.filter(d =>
    d.address.toLowerCase().includes(searchQuery.toLowerCase()) ||
    d.customer_name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const stats = [
    { label: 'En attente', value: pendingDeliveries.length, icon: Clock, color: 'text-warning', bgColor: 'bg-warning/10' },
    { label: 'En cours', value: inProgressDeliveries.length, icon: Truck, color: 'text-primary', bgColor: 'bg-primary/10' },
    { label: 'Terminées', value: completedDeliveries.length, icon: CheckCircle2, color: 'text-success', bgColor: 'bg-success/10' },
    { label: 'Livreurs actifs', value: drivers.filter(d => d.is_online).length, icon: Users, color: 'text-foreground', bgColor: 'bg-muted' },
  ];

  const navItems = [
    { id: 'overview' as TabType, label: 'Vue d\'ensemble', icon: LayoutDashboard },
    { id: 'deliveries' as TabType, label: 'Livraisons', icon: Package },
    { id: 'tracking' as TabType, label: 'Suivi temps réel', icon: Navigation },
    { id: 'drivers' as TabType, label: 'Livreurs', icon: Users },
    { id: 'history' as TabType, label: 'Historique', icon: History },
    { id: 'stats' as TabType, label: 'Statistiques', icon: BarChart3 },
    { id: 'settings' as TabType, label: 'Paramètres', icon: Settings },
  ];

  // --- Logic & API ---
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
        driverIds.map(async (driverId) => {
          const { data: profile } = await supabase.from('profiles').select('name, email').eq('user_id', driverId).single();
          const { data: location } = await supabase.from('driver_locations').select('is_online').eq('driver_id', driverId).single();
          const { count } = await supabase.from('deliveries').select('*', { count: 'exact', head: true }).eq('driver_id', driverId).in('status', ['pending', 'in_progress']);
          return { id: driverId, name: profile?.name || 'Livreur', email: profile?.email || '', is_online: location?.is_online || false, deliveries_count: count || 0 };
        })
      );
      setDrivers(driversWithInfo);
    } catch (error) { console.error(error); }
  };

  useEffect(() => {
    if (!companyId) return;
    const channel = supabase.channel('company-deliveries').on('postgres_changes', { event: '*', schema: 'public', table: 'deliveries', filter: `company_id=eq.${companyId}` }, () => fetchDeliveries()).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [companyId]);

  useEffect(() => { fetchDeliveries(); fetchDrivers(); }, [companyId]);

  const handleLogout = () => { logout(); navigate('/auth'); };
  const handleDeleteDelivery = async (id: string) => { try { await supabase.from('deliveries').delete().eq('id', id); toast.success('Supprimé'); fetchDeliveries(); } catch { toast.error('Erreur'); } };
  const handleAssignDriver = async (deliveryId: string, driverId: string) => { try { await supabase.from('deliveries').update({ driver_id: driverId, status: 'pending' }).eq('id', deliveryId); toast.success('Assigné'); setAssigningDelivery(null); fetchDeliveries(); } catch { toast.error("Erreur"); } };

  // --- Sidebar Content (Pour le Menu Hamburger) ---
  const SidebarContent = (
    <nav className="space-y-1">
      {navItems.map(item => (
        <Button
          key={item.id}
          variant={activeTab === item.id ? "secondary" : "ghost"}
          className={`w-full justify-start gap-3 ${activeTab === item.id ? 'bg-primary/10 text-primary hover:bg-primary/20' : ''}`}
          onClick={() => setActiveTab(item.id)}
        >
          <item.icon className="w-5 h-5" />
          {item.label}
        </Button>
      ))}
    </nav>
  );

  return (
    <DashboardLayout
      user={user}
      onLogout={handleLogout}
      title={navItems.find(n => n.id === activeTab)?.label || "Administration"}
      sidebarContent={SidebarContent}
    >
      <div className="flex flex-col h-full bg-background">
        
        {/* EN-TÊTE OPTIMISÉ */}
        {/* 'shrink-0' empêche l'en-tête de s'écraser. Sur mobile (md:hidden), on cache le titre et la date pour gagner de la place car le Layout affiche déjà le titre. */}
        <header className="bg-card border-b border-border px-4 py-3 sm:px-6 sm:py-4 flex items-center justify-between shrink-0">
          
          {/* Titre (Visible uniquement sur PC) */}
          <div className="hidden md:block">
            <h2 className="text-xl font-semibold text-foreground">
              {navItems.find(n => n.id === activeTab)?.label}
            </h2>
            <p className="text-sm text-muted-foreground">
              {new Date().toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
            </p>
          </div>

          {/* Sur Mobile, on affiche juste "Actions" ou rien à gauche pour laisser la place aux boutons */}
          <div className="md:hidden">
             {/* Espace vide ou petit texte si besoin */}
          </div>

          {/* Boutons d'action (Toujours visibles, compacts sur mobile) */}
          <div className="flex items-center gap-2 sm:gap-3">
            <Button variant="outline" size="sm" onClick={() => { fetchDeliveries(); fetchDrivers(); }} className="gap-2 h-9">
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Actualiser</span>
            </Button>
            <Button size="sm" onClick={() => setIsAddSheetOpen(true)} className="gap-2 h-9 bg-primary text-primary-foreground">
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Nouvelle livraison</span>
              <span className="sm:hidden">Ajouter</span>
            </Button>
          </div>
        </header>

        {/* ZONE DE CONTENU SCROLLABLE */}
        <div className="flex-1 overflow-auto p-3 sm:p-6 pb-24 sm:pb-6">
          
          {/* Contenu des onglets */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Stats : 2 par ligne sur mobile, 4 sur PC */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {stats.map((stat, index) => (
                  <motion.div
                    key={stat.label}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.1 }}
                    className="bg-card border border-border rounded-xl p-4 flex flex-col justify-between"
                  >
                    <div className="flex justify-between items-start mb-2">
                       <div className={`p-2 rounded-lg ${stat.bgColor}`}>
                          <stat.icon className={`w-4 h-4 ${stat.color}`} />
                       </div>
                       <span className="text-2xl font-bold">{stat.value}</span>
                    </div>
                    <p className="text-xs text-muted-foreground font-medium">{stat.label}</p>
                  </motion.div>
                ))}
              </div>

              {/* Map et Liste : Empilés sur mobile (grid-cols-1) */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <div className="bg-card border border-border rounded-2xl overflow-hidden h-64 sm:h-96">
                  <DeliveryMap deliveries={[...pendingDeliveries, ...inProgressDeliveries].map(d => ({ id: d.id, address: d.address, lat: d.lat, lng: d.lng, customerName: d.customer_name, customerPhone: d.customer_phone || undefined, status: d.status as any, order: d.order_index, estimatedTime: d.estimated_time || undefined, estimatedDistance: d.estimated_distance || undefined }))} showAllMarkers />
                </div>

                <div className="bg-card border border-border rounded-2xl">
                  <div className="p-4 border-b border-border flex items-center justify-between">
                    <h3 className="font-semibold text-foreground">Récent</h3>
                    <Button variant="link" onClick={() => setActiveTab('deliveries')} className="h-auto p-0">Voir tout</Button>
                  </div>
                  <div className="divide-y divide-border max-h-64 sm:max-h-80 overflow-y-auto">
                    {deliveries.slice(0, 5).map((delivery) => (
                      <div key={delivery.id} className="p-3 hover:bg-muted/50 transition-colors flex items-center gap-3">
                         <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${delivery.status === 'completed' ? 'bg-success/10 text-success' : 'bg-primary/10 text-primary'}`}>
                            {delivery.status === 'completed' ? <CheckCircle2 className="w-4 h-4" /> : delivery.order_index}
                         </div>
                         <div className="flex-1 min-w-0">
                            <p className="font-medium truncate text-sm">{delivery.customer_name}</p>
                            <p className="text-xs text-muted-foreground truncate">{delivery.address}</p>
                         </div>
                         <span className={`text-[10px] px-2 py-1 rounded-full ${delivery.status === 'completed' ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'}`}>
                            {delivery.status === 'completed' ? 'Fini' : 'En cours'}
                         </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'deliveries' && (
            <div className="space-y-4">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Rechercher..." className="w-full pl-9 pr-4 py-2 text-sm bg-background border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary" />
                </div>
                <Button variant="outline" size="icon"><Filter className="w-4 h-4" /></Button>
              </div>
              <div className="bg-card border border-border rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50 border-b">
                       <tr><th className="px-4 py-3 text-left">Client</th><th className="px-4 py-3 text-left">Statut</th><th className="px-4 py-3 text-right">Action</th></tr>
                    </thead>
                    <tbody className="divide-y">
                      {filteredDeliveries.map((delivery) => (
                        <tr key={delivery.id}>
                          <td className="px-4 py-3">
                            <div className="font-medium">{delivery.customer_name}</div>
                            <div className="text-xs text-muted-foreground truncate max-w-[150px]">{delivery.address}</div>
                          </td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${delivery.status === 'completed' ? 'bg-success/10 text-success' : 'bg-yellow-100 text-yellow-800'}`}>
                              {delivery.status === 'completed' ? 'Terminé' : 'En cours'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                             <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => handleDeleteDelivery(delivery.id)}><Trash2 className="w-4 h-4" /></Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'tracking' && <RealTimeTracking />}
          {activeTab === 'drivers' && <DriverAffiliation isDriver={false} />}
          {activeTab === 'history' && <DeliveryHistory />}
          {activeTab === 'stats' && <DeliveryStats />}
          {activeTab === 'settings' && (
            <div className="p-4 bg-card rounded-xl border">
               <h3 className="font-semibold mb-4">Mon Entreprise</h3>
               <div className="space-y-4">
                  <div><label className="text-xs font-medium text-muted-foreground">Nom</label><p>{user?.name}</p></div>
                  <div><label className="text-xs font-medium text-muted-foreground">Email</label><p>{user?.email}</p></div>
               </div>
            </div>
          )}
        </div>
      </div>

      {/* MODALES (Sheet, Chat, etc.) */}
      <AddDeliverySheet isOpen={isAddSheetOpen} onClose={() => { setIsAddSheetOpen(false); fetchDeliveries(); }} companyId={companyId || undefined} />
      <AnimatePresence>{selectedPhoto && (<motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSelectedPhoto(null)} className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"><img src={selectedPhoto} className="max-w-full max-h-full rounded" /></motion.div>)}</AnimatePresence>
      <AnimatePresence>{assigningDelivery && (<motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={() => setAssigningDelivery(null)} className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"><div onClick={e => e.stopPropagation()} className="bg-card p-6 rounded-xl w-full max-w-sm"><h3 className="font-bold mb-4">Choisir un livreur</h3><div className="space-y-2">{drivers.map(d => (<button key={d.id} onClick={() => handleAssignDriver(assigningDelivery, d.id)} className="w-full p-3 bg-muted rounded-lg flex items-center justify-between"><span>{d.name}</span>{d.is_online && <span className="w-2 h-2 bg-success rounded-full"/>}</button>))}</div><Button variant="outline" className="w-full mt-4" onClick={() => setAssigningDelivery(null)}>Annuler</Button></div></motion.div>)}</AnimatePresence>
      <Button className="fixed bottom-6 right-6 h-12 w-12 rounded-full shadow-lg z-50" onClick={() => setIsChatOpen(true)}><MessageCircle className="w-6 h-6" /></Button>
      <ChatComponent isOpen={isChatOpen} onClose={() => setIsChatOpen(false)} userType="company" companyId={companyId || undefined} />
    </DashboardLayout>
  );
};

export default CompanyDashboard;