import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Building2, UserPlus, Check, X, Clock, Search, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';

interface Company {
  id: string;
  name: string;
  address: string | null;
}

interface Affiliation {
  id: string;
  company_id: string;
  status: string;
  created_at: string;
  company?: Company;
}

interface DriverAffiliationProps {
  isDriver?: boolean;
}

const DriverAffiliation: React.FC<DriverAffiliationProps> = ({ isDriver = true }) => {
  const { user, companyId } = useAuth();
  const [affiliations, setAffiliations] = useState<Affiliation[]>([]);
  const [pendingDrivers, setPendingDrivers] = useState<any[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSearching, setIsSearching] = useState(false);

  const fetchDriverAffiliations = async () => {
    if (!user) return;

    try {
      const { data, error } = await supabase
        .from('driver_affiliations')
        .select(`
          id,
          company_id,
          status,
          created_at
        `)
        .eq('driver_id', user.id);

      if (error) throw error;

      // Fetch company details for each affiliation
      const affiliationsWithCompanies = await Promise.all(
        (data || []).map(async (aff) => {
          const { data: company } = await supabase
            .from('companies')
            .select('id, name, address')
            .eq('id', aff.company_id)
            .single();
          
          return { ...aff, company };
        })
      );

      setAffiliations(affiliationsWithCompanies);
    } catch (error) {
      console.error('Error fetching affiliations:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchCompanyAffiliations = async () => {
    if (!companyId) return;

    try {
      const { data, error } = await supabase
        .from('driver_affiliations')
        .select(`
          id,
          driver_id,
          status,
          created_at
        `)
        .eq('company_id', companyId);

      if (error) throw error;

      // Fetch driver profiles
      const driversWithProfiles = await Promise.all(
        (data || []).map(async (aff) => {
          const { data: profile } = await supabase
            .from('profiles')
            .select('name, email')
            .eq('user_id', aff.driver_id)
            .single();
          
          return { ...aff, profile };
        })
      );

      setPendingDrivers(driversWithProfiles);
    } catch (error) {
      console.error('Error fetching company affiliations:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const searchCompanies = async () => {
    if (searchQuery.length < 2) {
      setCompanies([]);
      return;
    }

    setIsSearching(true);
    try {
      const { data, error } = await supabase
        .from('companies')
        .select('id, name, address')
        .ilike('name', `%${searchQuery}%`)
        .limit(10);

      if (error) throw error;

      // Filter out companies already affiliated
      const affiliatedIds = affiliations.map(a => a.company_id);
      setCompanies((data || []).filter(c => !affiliatedIds.includes(c.id)));
    } catch (error) {
      console.error('Error searching companies:', error);
    } finally {
      setIsSearching(false);
    }
  };

  const requestAffiliation = async (companyId: string) => {
    if (!user) return;

    try {
      const { error } = await supabase
        .from('driver_affiliations')
        .insert({
          driver_id: user.id,
          company_id: companyId,
          status: 'pending',
        });

      if (error) throw error;

      toast.success('Demande d\'affiliation envoyée!');
      setSearchQuery('');
      setCompanies([]);
      fetchDriverAffiliations();
    } catch (error: any) {
      toast.error(error.message || 'Erreur lors de la demande');
    }
  };

  const updateAffiliationStatus = async (affiliationId: string, status: 'approved' | 'rejected') => {
    try {
      const { error } = await supabase
        .from('driver_affiliations')
        .update({ status })
        .eq('id', affiliationId);

      if (error) throw error;

      toast.success(status === 'approved' ? 'Livreur accepté!' : 'Demande refusée');
      fetchCompanyAffiliations();
    } catch (error: any) {
      toast.error(error.message || 'Erreur lors de la mise à jour');
    }
  };

  useEffect(() => {
    if (isDriver) {
      fetchDriverAffiliations();
    } else {
      fetchCompanyAffiliations();
    }
  }, [user, companyId, isDriver]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (isDriver) {
        searchCompanies();
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'approved':
        return (
          <span className="flex items-center gap-1 text-xs bg-success/10 text-success px-2 py-1 rounded-full">
            <Check className="w-3 h-3" />
            Approuvé
          </span>
        );
      case 'rejected':
        return (
          <span className="flex items-center gap-1 text-xs bg-destructive/10 text-destructive px-2 py-1 rounded-full">
            <X className="w-3 h-3" />
            Refusé
          </span>
        );
      default:
        return (
          <span className="flex items-center gap-1 text-xs bg-warning/10 text-warning px-2 py-1 rounded-full">
            <Clock className="w-3 h-3" />
            En attente
          </span>
        );
    }
  };

  if (isDriver) {
    return (
      <div className="space-y-6">
        {/* Search Company */}
        <div className="space-y-3">
          <h4 className="font-semibold flex items-center gap-2">
            <Building2 className="w-5 h-5 text-primary" />
            Rejoindre une entreprise
          </h4>
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher une entreprise..."
              className="input-field pl-12"
            />
            {isSearching && (
              <Loader2 className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground animate-spin" />
            )}
          </div>

          <AnimatePresence>
            {companies.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="bg-card border border-border rounded-xl overflow-hidden"
              >
                {companies.map((company) => (
                  <div
                    key={company.id}
                    className="flex items-center justify-between p-4 hover:bg-muted/50 transition-colors border-b border-border last:border-0"
                  >
                    <div>
                      <p className="font-medium">{company.name}</p>
                      {company.address && (
                        <p className="text-sm text-muted-foreground">{company.address}</p>
                      )}
                    </div>
                    <button
                      onClick={() => requestAffiliation(company.id)}
                      className="btn-primary py-2 px-3 text-sm"
                    >
                      <UserPlus className="w-4 h-4 mr-1" />
                      Demander
                    </button>
                  </div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Current Affiliations */}
        <div className="space-y-3">
          <h4 className="font-semibold">Mes affiliations</h4>
          
          {isLoading ? (
            <div className="text-center py-8 text-muted-foreground">
              Chargement...
            </div>
          ) : affiliations.length === 0 ? (
            <div className="text-center py-8 bg-muted/50 rounded-xl">
              <Building2 className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground">Aucune affiliation</p>
              <p className="text-sm text-muted-foreground">Recherchez une entreprise pour la rejoindre</p>
            </div>
          ) : (
            <div className="space-y-2">
              {affiliations.map((aff) => (
                <div
                  key={aff.id}
                  className="flex items-center justify-between p-4 bg-card border border-border rounded-xl"
                >
                  <div>
                    <p className="font-medium">{aff.company?.name || 'Entreprise'}</p>
                    {aff.company?.address && (
                      <p className="text-sm text-muted-foreground">{aff.company.address}</p>
                    )}
                  </div>
                  {getStatusBadge(aff.status)}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Company view - manage driver requests
  return (
    <div className="space-y-4">
      <h4 className="font-semibold flex items-center gap-2">
        <UserPlus className="w-5 h-5 text-primary" />
        Demandes de livreurs
      </h4>

      {isLoading ? (
        <div className="text-center py-8 text-muted-foreground">
          Chargement...
        </div>
      ) : pendingDrivers.length === 0 ? (
        <div className="text-center py-8 bg-muted/50 rounded-xl">
          <UserPlus className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
          <p className="text-muted-foreground">Aucune demande de livreur</p>
        </div>
      ) : (
        <div className="space-y-2">
          {pendingDrivers.map((driver) => (
            <motion.div
              key={driver.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-center justify-between p-4 bg-card border border-border rounded-xl"
            >
              <div>
                <p className="font-medium">{driver.profile?.name || 'Livreur'}</p>
                <p className="text-sm text-muted-foreground">{driver.profile?.email}</p>
              </div>
              
              {driver.status === 'pending' ? (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => updateAffiliationStatus(driver.id, 'approved')}
                    className="p-2 bg-success/10 text-success rounded-lg hover:bg-success/20 transition-colors"
                  >
                    <Check className="w-5 h-5" />
                  </button>
                  <button
                    onClick={() => updateAffiliationStatus(driver.id, 'rejected')}
                    className="p-2 bg-destructive/10 text-destructive rounded-lg hover:bg-destructive/20 transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              ) : (
                getStatusBadge(driver.status)
              )}
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
};

export default DriverAffiliation;
