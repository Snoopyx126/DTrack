import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { format, startOfWeek, endOfWeek, startOfMonth, endOfMonth, subDays } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Package, Clock, Route, TrendingUp, Calendar, BarChart3 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

type Period = 'week' | 'month' | 'all';

interface Stats {
  totalDeliveries: number;
  totalDistance: number;
  totalDuration: number;
  avgDeliveriesPerDay: number;
  avgDistancePerDelivery: number;
  avgDurationPerDelivery: number;
}

const DeliveryStats: React.FC = () => {
  const { user, companyId } = useAuth();
  const [period, setPeriod] = useState<Period>('week');
  const [stats, setStats] = useState<Stats>({
    totalDeliveries: 0,
    totalDistance: 0,
    totalDuration: 0,
    avgDeliveriesPerDay: 0,
    avgDistancePerDelivery: 0,
    avgDurationPerDelivery: 0,
  });
  const [dailyData, setDailyData] = useState<{ date: string; count: number }[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchStats = async () => {
    if (!user) return;

    setIsLoading(true);
    try {
      let startDate: Date;
      const endDate = new Date();

      switch (period) {
        case 'week':
          startDate = startOfWeek(new Date(), { weekStartsOn: 1 });
          break;
        case 'month':
          startDate = startOfMonth(new Date());
          break;
        default:
          startDate = subDays(new Date(), 365);
      }

      let query = supabase
        .from('delivery_history')
        .select('*')
        .gte('completed_at', startDate.toISOString())
        .lte('completed_at', endDate.toISOString());

      if (user.role === 'driver') {
        query = query.eq('driver_id', user.id);
      } else if (companyId) {
        query = query.eq('company_id', companyId);
      }

      const { data, error } = await query;

      if (error) throw error;

      const entries = data || [];
      const totalDeliveries = entries.length;
      const totalDistance = entries.reduce((sum, e) => sum + (e.distance || 0), 0);
      const totalDuration = entries.reduce((sum, e) => sum + (e.duration || 0), 0);

      const daysDiff = Math.max(1, Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)));

      setStats({
        totalDeliveries,
        totalDistance,
        totalDuration,
        avgDeliveriesPerDay: totalDeliveries / daysDiff,
        avgDistancePerDelivery: totalDeliveries > 0 ? totalDistance / totalDeliveries : 0,
        avgDurationPerDelivery: totalDeliveries > 0 ? totalDuration / totalDeliveries : 0,
      });

      // Group by day for chart
      const grouped: { [key: string]: number } = {};
      entries.forEach((entry) => {
        const dayKey = format(new Date(entry.completed_at), 'yyyy-MM-dd');
        grouped[dayKey] = (grouped[dayKey] || 0) + 1;
      });

      // Fill in missing days
      const days: { date: string; count: number }[] = [];
      for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
        const key = format(d, 'yyyy-MM-dd');
        days.push({ date: key, count: grouped[key] || 0 });
      }

      setDailyData(days);
    } catch (error) {
      console.error('Error fetching stats:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, [user, companyId, period]);

  const formatTime = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = Math.round(minutes % 60);
    if (hours > 0) {
      return `${hours}h${mins > 0 ? ` ${mins}min` : ''}`;
    }
    return `${mins}min`;
  };

  const formatDistance = (km: number) => {
    if (km >= 1) {
      return `${km.toFixed(1)} km`;
    }
    return `${Math.round(km * 1000)} m`;
  };

  const maxCount = Math.max(...dailyData.map(d => d.count), 1);

  const periods: { id: Period; label: string }[] = [
    { id: 'week', label: 'Semaine' },
    { id: 'month', label: 'Mois' },
    { id: 'all', label: 'Tout' },
  ];

  return (
    <div className="space-y-6">
      {/* Period Selector */}
      <div className="flex items-center gap-2 p-1 bg-muted rounded-xl">
        {periods.map((p) => (
          <button
            key={p.id}
            onClick={() => setPeriod(p.id)}
            className={`flex-1 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              period === p.id
                ? 'bg-card text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 gap-3">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-primary/10 rounded-xl p-4"
        >
          <Package className="w-6 h-6 text-primary mb-2" />
          <p className="text-2xl font-bold text-primary">{stats.totalDeliveries}</p>
          <p className="text-xs text-muted-foreground">Livraisons totales</p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-success/10 rounded-xl p-4"
        >
          <Route className="w-6 h-6 text-success mb-2" />
          <p className="text-2xl font-bold text-success">{formatDistance(stats.totalDistance)}</p>
          <p className="text-xs text-muted-foreground">Distance parcourue</p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-warning/10 rounded-xl p-4"
        >
          <Clock className="w-6 h-6 text-warning mb-2" />
          <p className="text-2xl font-bold text-warning">{formatTime(stats.totalDuration)}</p>
          <p className="text-xs text-muted-foreground">Temps total</p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="bg-muted rounded-xl p-4"
        >
          <TrendingUp className="w-6 h-6 text-foreground mb-2" />
          <p className="text-2xl font-bold text-foreground">{stats.avgDeliveriesPerDay.toFixed(1)}</p>
          <p className="text-xs text-muted-foreground">Moyenne/jour</p>
        </motion.div>
      </div>

      {/* Averages */}
      <div className="bg-card border border-border rounded-xl p-4">
        <h4 className="font-semibold mb-3 flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-primary" />
          Moyennes par livraison
        </h4>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="text-sm text-muted-foreground">Distance moyenne</p>
            <p className="text-lg font-semibold">{formatDistance(stats.avgDistancePerDelivery)}</p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Durée moyenne</p>
            <p className="text-lg font-semibold">{formatTime(stats.avgDurationPerDelivery)}</p>
          </div>
        </div>
      </div>

      {/* Daily Chart */}
      <div className="bg-card border border-border rounded-xl p-4">
        <h4 className="font-semibold mb-4 flex items-center gap-2">
          <Calendar className="w-5 h-5 text-primary" />
          Livraisons par jour
        </h4>
        
        {isLoading ? (
          <div className="h-32 flex items-center justify-center text-muted-foreground">
            Chargement...
          </div>
        ) : dailyData.length === 0 ? (
          <div className="h-32 flex items-center justify-center text-muted-foreground">
            Aucune donnée
          </div>
        ) : (
          <div className="flex items-end gap-1 h-32">
            {dailyData.slice(-14).map((day, index) => (
              <div
                key={day.date}
                className="flex-1 flex flex-col items-center gap-1"
              >
                <motion.div
                  initial={{ height: 0 }}
                  animate={{ height: `${(day.count / maxCount) * 100}%` }}
                  transition={{ delay: index * 0.03 }}
                  className="w-full bg-primary rounded-t min-h-[4px]"
                  style={{ minHeight: day.count > 0 ? '8px' : '4px' }}
                />
                <span className="text-[10px] text-muted-foreground">
                  {format(new Date(day.date), 'd')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default DeliveryStats;
