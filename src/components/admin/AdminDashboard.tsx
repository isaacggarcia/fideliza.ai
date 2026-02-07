import React, { useState, useEffect } from 'react';
import {
  Users,
  ShoppingBag,
  Gift,
  TrendingUp,
  Plus,
  Settings,
  Search,
  Edit,
  Trash2,
  CreditCard,
  AlertTriangle,
  QrCode,
  BarChart3,
  DollarSign,
  Webhook,
  Calendar,
  Bell,
  Package2,
  CheckCircle,
  XCircle,
  DollarSign as DollarSignIcon,
  X,
  UserSearch,
} from 'lucide-react';

import { useApp } from '../../contexts/AppContext';
import CustomerForm from './CustomerForm';
import CustomerSearchModal from './CustomerSearchModal';
import ProductForm from './ProductForm';
import SaleForm from './SaleForm';
import PointsConfigForm from './PointsConfigForm';
import PointsManagementForm from './PointsManagementForm';
import QRCodeModal from './QRCodeModal';
import StatisticsModal from './StatisticsModal';
import WebhookConfigModal from './WebhookConfigModal';
import FinancialSaleForm from './FinancialSaleForm';

import { formatCurrency, formatDate, getUpcomingBirthdays, formatBirthDate, getAge } from '../../utils/helpers';
import { supabase } from '../../lib/supabase';
import { triggerRequestWebhook } from '../../utils/webhooks';
import type { LoyaltyRequest, Customer, PointsTransaction, Sale, Product } from '../../types';

/* =========================
   Helpers
========================= */

async function getAuthUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error('Sessão expirada. Faça login novamente.');
  return data.user.id;
}

const mapRequest = (r: any): LoyaltyRequest => ({
  id: r.id,
  customerId: r.customer_id,
  customerName: r.customer_name,
  productId: r.product_id,
  productName: r.product_name,
  pointsUsed: r.points_used,
  customerPointsBefore: r.customer_points_before,
  status: r.status,
  requestDate: r.request_date && r.request_date !== 'null' ? new Date(r.request_date) : new Date(),
  processedDate: r.processed_date && r.processed_date !== 'null' ? new Date(r.processed_date) : undefined,
  processedBy: r.processed_by ?? undefined,
  expiresAt: r.expires_at && r.expires_at !== 'null' ? new Date(r.expires_at) : undefined,
  companyId: r.company_id,
});

const mapTx = (t: any): PointsTransaction => ({
  id: t.id,
  companyId: t.company_id,
  customerId: t.customer_id,
  customerName: t.customer_name,
  type: t.type,
  points: t.points,
  description: t.description ?? '',
  date: t.date && t.date !== 'null' ? new Date(t.date) : new Date(),
});

/* =========================
   Componente
========================= */

export default function AdminDashboard() {
  const { state, dispatch } = useApp();

  const [activeTab, setActiveTab] = useState('customers');
  const [showCustomerForm, setShowCustomerForm] = useState(false);
  const [showCustomerSearch, setShowCustomerSearch] = useState(false);
  const [showProductForm, setShowProductForm] = useState(false);
  const [showSaleForm, setShowSaleForm] = useState(false);
  const [showPointsConfig, setShowPointsConfig] = useState(false);
  const [showPointsManagement, setShowPointsManagement] = useState(false);
  const [showFinancialSaleForm, setShowFinancialSaleForm] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editingSale, setEditingSale] = useState<Sale | null>(null);
  const [showQRCode, setShowQRCode] = useState(false);
  const [showStatistics, setShowStatistics] = useState<'requests' | 'costs' | null>(null);
  const [showWebhookConfig, setShowWebhookConfig] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [requestToReject, setRequestToReject] = useState<LoyaltyRequest | null>(null);

  const currentCompany = state.currentCompany || null;
  const currentPlan = state.plans.find((p) => p.id === currentCompany?.planId) || null;

  /* =========================
     Loads
  ========================= */

  const fetchCompanyRequests = async () => {
    if (!currentCompany) return;
    const { data, error } = await supabase
      .from('loyalty_requests')
      .select('*')
      .eq('company_id', currentCompany.id)
      .order('request_date', { ascending: false });

    if (error) {
      console.error('Erro ao buscar solicitações:', error);
      return;
    }

    const requests = (data ?? []).map(mapRequest);
    dispatch({ type: 'SET_LOYALTY_REQUESTS', payload: requests });
  };

  const fetchCompanyCustomers = async () => {
    if (!currentCompany) return;

    // JOIN entre customers e customer_companies para buscar dados completos
    const { data, error } = await supabase
      .from('customer_companies')
      .select(`
        customer_id,
        company_id,
        points,
        created_at,
        customers!customer_companies_customer_id_fkey (
          id,
          name,
          cpf,
          cpf_unique,
          email,
          phone,
          address,
          birth_date,
          password,
          created_at
        )
      `)
      .eq('company_id', currentCompany.id)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Erro ao buscar clientes:', error);
      return;
    }

    const customers: Customer[] = (data ?? []).map((cc: any) => {
      const c = cc.customers;
      console.log('Processing customer in AdminDashboard:', c.id, 'birth_date:', c.birth_date, 'created_at:', c.created_at, 'points:', cc.points);
      return {
        id: c.id,
        name: c.name,
        cpf: c.cpf,
        email: c.email,
        phone: c.phone,
        address: c.address ?? undefined,
        birthDate: c.birth_date && c.birth_date !== 'null' ? new Date(c.birth_date) : new Date(),
        points: cc.points, // pontos vêm da tabela customer_companies
        password: c.password,
        createdAt: c.created_at && c.created_at !== 'null' ? new Date(c.created_at) : new Date(),
        companyId: cc.company_id,
      };
    });

    dispatch({ type: 'SET_CUSTOMERS', payload: customers });
  };

  const searchCustomerByCPF = async (cpf: string) => {
    if (!currentCompany) return null;

    const cleanCPF = cpf.replace(/\D/g, '');
    
    // Primeiro busca o cliente na tabela customers
    const { data: customerData, error: customerError } = await supabase
      .from('customers')
      .select('*')
      .eq('cpf_unique', cleanCPF)
      .single();

    if (customerError || !customerData) {
      return null;
    }

    // Depois busca se já existe relação com a empresa atual
    const { data: relationData } = await supabase
      .from('customer_companies')
      .select('*')
      .eq('customer_id', customerData.id)
      .eq('company_id', currentCompany.id)
      .single();

    return {
      id: customerData.id,
      name: customerData.name,
      cpf: customerData.cpf,
      email: customerData.email,
      phone: customerData.phone,
      address: customerData.address ?? undefined,
      birthDate: customerData.birth_date && customerData.birth_date !== 'null' ? new Date(customerData.birth_date) : new Date(),
      points: relationData?.points || 0, // pontos da relação ou 0 se não existir
      password: customerData.password,
      createdAt: customerData.created_at && customerData.created_at !== 'null' ? new Date(customerData.created_at) : new Date(),
      companyId: relationData?.company_id || null,
      isLinkedToCompany: !!relationData, // indica se já está vinculado à empresa
    } as Customer & { isLinkedToCompany: boolean };
  };

  // Handlers para o novo fluxo
  const handleCustomerFound = (customer: any) => {
    fetchCompanyCustomers();
  };

  const handleCreateNewCustomer = () => {
    setEditingCustomer(null);
    setShowCustomerForm(true);
  };

  const fetchCompanyProducts = async () => {
    if (!currentCompany) return;

    const { data, error } = await supabase
      .from('products')
      .select('*')
      .eq('company_id', currentCompany.id)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Erro ao buscar produtos:', error);
      return;
    }

    const products: Product[] = (data ?? []).map((p: any) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      pointsRequired: p.points_required,
      imageUrl: p.image_url ?? undefined,
      available: p.available,
      createdAt: p.created_at ? new Date(p.created_at) : new Date(),
      companyId: p.company_id,
    }));

    dispatch({ type: 'SET_PRODUCTS', payload: products });
  };

  const fetchCompanySales = async () => {
    if (!currentCompany) return;

    const { data, error } = await supabase
      .from('sales')
      .select('*')
      .eq('company_id', currentCompany.id)
      .order('date', { ascending: false });

    if (error) {
      console.error('Erro ao buscar vendas:', error);
      return;
    }

    const sales: Sale[] = (data ?? []).map((s: any) => ({
      id: s.id,
      customerId: s.customer_id,
      customerName: s.customer_name,
      amount: parseFloat(s.amount),
      pointsEarned: s.points_earned,
      date: s.date ? new Date(s.date) : new Date(),
      description: s.description ?? '',
      companyId: s.company_id,
    }));

    dispatch({ type: 'SET_SALES', payload: sales });
  };

  const fetchCompanyTransactions = async () => {
    if (!currentCompany) return;

    const { data, error } = await supabase
      .from('points_transactions')
      .select('*')
      .eq('company_id', currentCompany.id)
      .order('date', { ascending: false });

    if (error) {
      console.error('Erro ao buscar transações:', error);
      return;
    }

    const txs = (data ?? []).map(mapTx);
    dispatch({ type: 'SET_POINTS_TRANSACTIONS', payload: txs });
  };

  // Realtime apenas para INSERT em loyalty_requests
  useEffect(() => {
    if (!currentCompany) return;

    const channel = supabase
      .channel('loyalty_requests')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'loyalty_requests', filter: `company_id=eq.${currentCompany.id}` },
        ({ new: r }) => {
          dispatch({ type: 'ADD_LOYALTY_REQUEST', payload: mapRequest(r) });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentCompany?.id, dispatch]);

  // Carregar tudo quando a empresa muda
  useEffect(() => {
    if (!currentCompany) return;
    fetchCompanyCustomers();
    fetchCompanyProducts();
    fetchCompanySales();
    fetchCompanyRequests();
    fetchCompanyTransactions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentCompany?.id]);

  /* =========================
     Guards (evita tela branca)
  ========================= */

  if (!currentCompany || !currentPlan) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
          <AlertTriangle className="w-12 h-12 text-red-500 mx-auto mb-4" />
          <h2 className="text-lg font-medium text-red-800 mb-2">Carregando dados da empresa…</h2>
          <p className="text-red-600">Se isso persistir, faça login novamente.</p>
        </div>
      </div>
    );
  }

  /* =========================
     Seletores à prova de nulos
  ========================= */

  // Buscar clientes através da tabela customer_companies
  const companyCustomers = React.useMemo(() => {
    if (!state.customers || !state.customerCompanies) return [];
    
    const customerCompaniesForThisCompany = state.customerCompanies.filter(
      cc => cc && cc.company_id === currentCompany.id
    );
    
    return customerCompaniesForThisCompany.map(cc => {
      const customer = state.customers.find(c => c && c.id === cc.customer_id);
      if (!customer) return null;
      
      return {
        ...customer,
        points: cc.points, // Usar pontos da tabela customer_companies
        companyId: cc.company_id, // Para compatibilidade
        birthDate: customer.birthDate || new Date(),
        createdAt: customer.createdAt || new Date()
      };
    }).filter(Boolean);
  }, [state.customers, state.customerCompanies, currentCompany.id]);
  const companyProducts = (state.products ?? []).filter((p) => p && p.companyId === currentCompany.id);
  const companySales = (state.sales ?? []).filter((s) => s && s.companyId === currentCompany.id);
  const companyTransactions = (state.pointsTransactions ?? []).filter((t) => t && t.companyId === currentCompany.id);

  const companyPointsConfig =
    (state.pointsConfigs ?? []).find((pc) => pc && pc.companyId === currentCompany.id) ??
    { reaisPerPoint: 10, companyId: currentCompany.id };

  const companyLoyaltyRequests = (state.loyaltyRequests ?? []).filter((r) => r && r.companyId === currentCompany.id);
  const pendingRequests = companyLoyaltyRequests.filter((r) => r.status === 'pending');

  /* =========================
     Buscas locais filtradas
  ========================= */

  const filteredCustomers = companyCustomers.filter(
    (customer) =>
      customer.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      customer.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      customer.cpf.includes(searchTerm)
  );

  const filteredProducts = companyProducts.filter(
    (product) =>
      product.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      product.description.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredSales = companySales.filter(
    (sale) =>
      sale.customerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (sale.description && sale.description.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const filteredTransactions = companyTransactions.filter(
    (transaction) =>
      transaction.customerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      transaction.description.toLowerCase().includes(searchTerm.toLowerCase())
  );

  /* =========================
     Ações (mutations)
  ========================= */

  const handleUpdatePointsConfig = async (newReaisPerPoint: number) => {
    if (!currentCompany) return;

    const { data, error } = await supabase
      .from('points_config')
      .upsert({
        company_id: currentCompany.id,
        reais_per_point: newReaisPerPoint,
      })
      .select('*')
      .single();

    if (error) {
      console.error('Erro ao atualizar configuração de pontos:', error);
      alert('Não foi possível salvar a configuração.');
      return;
    }

    dispatch({
      type: 'UPDATE_POINTS_CONFIG',
      payload: { companyId: data.company_id, reaisPerPoint: data.reais_per_point },
    });

    setShowPointsConfig(false);
  };

  const handleRejectRequest = async (request: LoyaltyRequest, shouldReturnPoints: boolean) => {
    try {
      if (!currentCompany) return;

      const userId = await getAuthUserId();

      if (shouldReturnPoints) {
        // Busca customer_company para devolver pontos
        const { data: customerCompany, error: fetchErr } = await supabase
          .from('customer_companies')
          .select('*')
          .eq('customer_id', request.customerId)
          .eq('company_id', currentCompany.id)
          .single();

        if (fetchErr || !customerCompany) {
          console.error('Erro buscando customer_company:', fetchErr);
          alert(`Não foi possível buscar o relacionamento cliente-empresa: ${fetchErr?.message ?? 'erro desconhecido'}`);
          return;
        }

        const newBalance = Number(customerCompany.points || 0) + Number(request.pointsUsed || 0);

        const { data: updatedCC, error: updErr } = await supabase
          .from('customer_companies')
          .update({ points: newBalance })
          .eq('customer_id', request.customerId)
          .eq('company_id', currentCompany.id)
          .select('*')
          .single();

        if (updErr || !updatedCC) {
          console.error('Erro atualizando pontos do cliente:', updErr);
          alert(`Não foi possível devolver os pontos: ${updErr?.message ?? 'erro desconhecido'}`);
          return;
        }

        const { data: tx, error: txErr } = await supabase
          .from('points_transactions')
          .insert([
            {
              company_id: currentCompany.id,
              customer_id: request.customerId,
              customer_name: request.customerName,
              type: 'credit',
              points: request.pointsUsed,
              description: `Rejeição + Devolução: ${request.productName}`,
            },
          ])
          .select('*')
          .single();

        if (txErr || !tx) {
          console.error('Erro registrando transação de crédito:', txErr);
          alert(`Não foi possível registrar a transação de devolução: ${txErr?.message ?? 'erro desconhecido'}`);
          return;
        }

        dispatch({ type: 'ADD_POINTS_TRANSACTION', payload: mapTx(tx) });
        dispatch({ type: 'UPDATE_CUSTOMER_COMPANY', payload: updatedCC });
      }

      const { data: updReq, error: reqErr } = await supabase
        .from('loyalty_requests')
        .update({
          status: 'rejected',
          processed_date: new Date().toISOString(),
          processed_by: userId,
        })
        .eq('id', request.id)
        .eq('company_id', currentCompany.id)
        .select('*')
        .single();

      if (reqErr || !updReq) {
        console.error('Erro atualizando solicitação:', reqErr);
        alert(`Não foi possível atualizar a solicitação: ${reqErr?.message ?? 'erro desconhecido'}`);
        return;
      }

      await Promise.all([fetchCompanyRequests(), fetchCompanyCustomers(), fetchCompanyTransactions()]);

      setShowRejectModal(false);
      setRequestToReject(null);
    } catch (e: any) {
      console.error('Falha inesperada na rejeição/devolução:', e);
      alert(`Não foi possível processar a rejeição/devolução de pontos.\n${e?.message ?? ''}`);
    }
  };

  const handleCompleteRequest = async (request: LoyaltyRequest) => {
    if (!window.confirm('Marcar como concluído? O produto foi entregue ao cliente?')) return;

    try {
      const userId = await getAuthUserId();

      const { error } = await supabase
        .from('loyalty_requests')
        .update({
          status: 'completed',
          processed_date: new Date().toISOString(),
          processed_by: userId,
        })
        .eq('id', request.id)
        .eq('company_id', currentCompany.id)
        .select('*')
        .single();

      if (error) {
        console.error('Erro ao concluir:', error);
        alert('Não foi possível marcar como concluído.');
        return;
      }

      await fetchCompanyRequests();
    } catch (e) {
      console.error(e);
      alert('Falha ao concluir a solicitação.');
    }
  };

  const handleApproveRequest = async (request: LoyaltyRequest) => {
    try {
      const userId = await getAuthUserId();
      const expiresAt = new Date();
      expiresAt.setHours(expiresAt.getHours() + 24);

      const { error } = await supabase
        .from('loyalty_requests')
        .update({
          status: 'approved',
          processed_date: new Date().toISOString(),
          processed_by: userId,
          expires_at: expiresAt.toISOString(),
        })
        .eq('id', request.id);

      if (error) {
        alert('Não foi possível aprovar a solicitação.');
        return;
      }

      const updatedRequest = {
        ...request,
        status: 'approved' as const,
        processedDate: new Date(),
        processedBy: userId,
        expiresAt: expiresAt,
      };

      dispatch({ type: 'UPDATE_LOYALTY_REQUEST', payload: updatedRequest });

      // Dispara webhook de solicitação aprovada se configurado
      const webhookConfig = state.webhookConfigs.find(wc => wc.companyId === state.currentCompany?.id);
      if (webhookConfig) {
        try {
          const customer = state.customers.find(c => c.id === request.customerId);
          if (customer) {
            await triggerRequestWebhook(
              webhookConfig,
              customer.name,
              customer.phone,
              request.productName,
              expiresAt,
              state.currentCompany?.name || 'Loja'
            );
          }
        } catch (error) {
          console.error('Erro ao enviar webhook de solicitação aprovada:', error);
        }
      }

      alert('Solicitação aprovada com sucesso!');
    } catch (e) {
      console.error(e);
      alert('Falha ao aprovar a solicitação.');
    }
  };

  const handleDeleteRequest = async (request: LoyaltyRequest) => {
    if (!window.confirm('Tem certeza que deseja excluir esta solicitação?')) return;

    const { error } = await supabase
      .from('loyalty_requests')
      .delete()
      .eq('id', request.id)
      .eq('company_id', currentCompany.id);

    if (error) {
      console.error('Erro ao excluir solicitação:', error);
      alert('❌ Não foi possível excluir a solicitação no servidor.');
      return;
    }

    dispatch({ type: 'DELETE_LOYALTY_REQUEST', payload: request.id });
  };

  const handleDeleteCustomer = async (customerId: string) => {
    const customer = (state.customers ?? []).find((c) => c?.id === customerId);
    if (!customer) return;

    const confirmMessage = `Tem certeza que deseja excluir o cliente "${customer.name}"?\n\nEsta ação irá:\n- Remover o cliente permanentemente\n- Excluir todas as vendas relacionadas\n- Excluir todas as transações de pontos\n- Excluir todas as solicitações de produtos\n\nEsta operação NÃO PODE ser desfeita!`;

    if (!window.confirm(confirmMessage)) return;

    // Primeiro deletar da customer_companies
    const { error: ccError } = await supabase
      .from('customer_companies')
      .delete()
      .eq('customer_id', customerId)
      .eq('company_id', currentCompany.id);

    if (ccError) {
      console.error('Erro ao deletar vinculação cliente-empresa:', ccError);
      alert('Erro ao deletar cliente da empresa.');
      return;
    }

    // Verificar se cliente ainda tem outras empresas
    const { data: otherCompanies } = await supabase
      .from('customer_companies')
      .select('id')
      .eq('customer_id', customerId);

    // Se não tem outras empresas, deletar o cliente também
    let error = null;
    if (!otherCompanies || otherCompanies.length === 0) {
      const result = await supabase.from('customers').delete().eq('id', customerId);
      error = result.error;
    }

    if (error) {
      console.error('Erro ao deletar cliente:', error);
      alert('Não foi possível excluir o cliente.');
      return;
    }

    dispatch({ type: 'DELETE_CUSTOMER', payload: customerId });
    (state.sales ?? [])
      .filter((s) => s && s.customerId === customerId)
      .forEach((s) => dispatch({ type: 'DELETE_SALE', payload: s.id }));
    (state.pointsTransactions ?? [])
      .filter((t) => t && t.customerId === customerId)
      .forEach((t) => dispatch({ type: 'DELETE_POINTS_TRANSACTION', payload: t.id }));
    (state.loyaltyRequests ?? [])
      .filter((r) => r && r.customerId === customerId)
      .forEach((r) => dispatch({ type: 'DELETE_LOYALTY_REQUEST', payload: r.id }));
  };

  const handleDeleteProduct = async (productId: string) => {
    const product = (state.products ?? []).find((p) => p?.id === productId);
    if (!product) return;

    let confirmMessage = `Tem certeza que deseja excluir o produto "${product.name}"?\n\n`;
    const relatedRequests = (state.loyaltyRequests ?? []).filter((r) => r && r.productId === productId);
    if (relatedRequests.length > 0) {
      confirmMessage += `Isso também removerá ${relatedRequests.length} solicitação(ões) relacionada(s).\n\n`;
    }
    confirmMessage += 'Esta operação NÃO PODE ser desfeita!';

    if (!window.confirm(confirmMessage)) return;

    const { error } = await supabase.from('products').delete().eq('id', productId).eq('company_id', currentCompany.id);

    if (error) {
      console.error('Erro ao deletar produto:', error);
      alert('Não foi possível excluir o produto.');
      return;
    }

    await Promise.all([fetchCompanyProducts(), fetchCompanyRequests()]);
  };

  const handleDeleteSale = async (saleId: string) => {
    const sale = (state.sales ?? []).find((s) => s?.id === saleId);
    if (!sale) return;

    if (!window.confirm(`Remover venda de "${sale.customerName}"? Esta ação não pode ser desfeita.`)) return;

    const { error } = await supabase
      .from('sales')
      .delete()
      .eq('id', saleId)
      .eq('company_id', currentCompany.id)
      .select('*');

    if (error) {
      console.error('Erro ao excluir venda no Supabase:', error);
      alert(`❌ Não foi possível excluir a venda no servidor:\n${error.message}`);
      return;
    }

    dispatch({ type: 'DELETE_SALE', payload: saleId });
    alert('✅ Venda excluída com sucesso!');
  };

  const handleCreateRequest = async (customer: Customer, product: Product) => {
    if (!currentCompany) return;

    const payload = {
      customer_id: customer.id,
      customer_name: customer.name,
      product_id: product.id,
      product_name: product.name,
      points_used: product.pointsRequired,
      status: 'pending' as const,
      request_date: new Date(),
      company_id: currentCompany.id,
    };

    const { error } = await supabase.from('loyalty_requests').insert(payload).select('*').single();

    if (error) {
      console.error('Erro ao criar solicitação:', error);
      return;
    }

    await fetchCompanyRequests();
  };

  const openRejectModal = (request: LoyaltyRequest) => {
    setRequestToReject(request);
    setShowRejectModal(true);
  };

  /* =========================
     UI
  ========================= */

  const isCustomerLimitReached = currentPlan.maxCustomers > 0 && companyCustomers.length >= currentPlan.maxCustomers;
  const isProductLimitReached = currentPlan.maxProducts > 0 && companyProducts.length >= currentPlan.maxProducts;

  const tabs = [
    { id: 'customers', label: 'Clientes', icon: Users },
    { id: 'products', label: 'Produtos', icon: Gift },
    { id: 'sales', label: 'Vendas', icon: ShoppingBag },
    { id: 'financial', label: 'Financeiro', icon: DollarSignIcon },
    { id: 'requests', label: 'Solicitações', icon: Package2 },
    { id: 'recurrence', label: 'Recorrências', icon: TrendingUp },
    { id: 'transactions', label: 'Transações', icon: TrendingUp },
    { id: 'birthdays', label: 'Aniversários', icon: Calendar },
    { id: 'settings', label: 'Configurações', icon: Settings },
  ];

  const stats = [
    {
      label: 'Total de Clientes',
      value: `${companyCustomers.length}/${currentPlan.maxCustomers < 0 ? '∞' : currentPlan.maxCustomers}`,
      icon: Users,
      color: isCustomerLimitReached ? 'text-red-600' : 'text-blue-600',
      bgColor: isCustomerLimitReached ? 'bg-red-100' : 'bg-blue-100',
    },
    {
      label: 'Produtos Ativos',
      value: `${companyProducts.filter((p) => p.available).length}/${currentPlan.maxProducts < 0 ? '∞' : currentPlan.maxProducts}`,
      icon: Gift,
      color: isProductLimitReached ? 'text-red-600' : 'text-green-600',
      bgColor: isProductLimitReached ? 'bg-red-100' : 'bg-green-100',
    },
    {
      label: 'Vendas Hoje',
      value: companySales.filter((s) => new Date(s.date).toDateString() === new Date().toDateString()).length,
      icon: ShoppingBag,
      color: 'text-pink-600',
      bgColor: 'bg-pink-100',
    },
    {
      label: 'Receita Total',
      value: formatCurrency(companySales.reduce((sum, s) => sum + s.amount, 0)),
      icon: TrendingUp,
      color: 'text-orange-600',
      bgColor: 'bg-orange-100',
    },
    {
      label: 'Solicitações Pendentes',
      value: pendingRequests.length,
      icon: Package2,
      color: 'text-purple-600',
      bgColor: 'bg-purple-100',
    },
  ];

  const upcomingBirthdays = getUpcomingBirthdays(companyCustomers, 30);
  const todayBirthdays = upcomingBirthdays.filter((c) => c.daysUntilBirthday === 0);
  const nextWeekBirthdays = upcomingBirthdays.filter((c) => c.daysUntilBirthday <= 7 && c.daysUntilBirthday > 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header empresa */}
      <div className="bg-gradient-to-r from-blue-500 to-purple-600 rounded-xl p-6 mb-8 text-white">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold">{currentCompany.name}</h2>
            <p className="text-blue-100 mt-1">Plano: {currentPlan.name}</p>
          </div>
          <div className="text-right">
            <div className="text-sm text-blue-100">Código de acesso</div>
            <div className="text-lg font-bold">{currentCompany.slug}</div>
          </div>
        </div>
      </div>

      {/* Avisos de limite */}
      {(isCustomerLimitReached || isProductLimitReached) && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-6">
          <div className="flex items-center">
            <AlertTriangle className="w-5 h-5 text-yellow-600 mr-2" />
            <div>
              <h3 className="text-sm font-medium text-yellow-800">Limite do plano atingido</h3>
              <p className="text-sm text-yellow-700 mt-1">
                {isCustomerLimitReached && 'Você atingiu o limite de clientes do seu plano. '}
                {isProductLimitReached && 'Você atingiu o limite de produtos do seu plano. '}
                Considere fazer upgrade para continuar crescendo.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Notificações de aniversário */}
      {(todayBirthdays.length > 0 || nextWeekBirthdays.length > 0) && (
        <div className="bg-gradient-to-r from-purple-50 to-pink-50 border border-purple-200 rounded-lg p-4 mb-6">
          <div className="flex items-center mb-3">
            <Bell className="w-5 h-5 text-purple-600 mr-2" />
            <h3 className="text-sm font-medium text-purple-800">Notificações de Aniversário</h3>
          </div>
          {todayBirthdays.length > 0 && (
            <div className="mb-2">
              <p className="text-sm text-purple-700">🎉 <strong>Hoje:</strong> {todayBirthdays.map((c) => c.name).join(', ')}</p>
            </div>
          )}
          {nextWeekBirthdays.length > 0 && (
            <div>
              <p className="text-sm text-purple-700">📅 <strong>Próximos 7 dias:</strong> {nextWeekBirthdays.length} aniversário(s)</p>
            </div>
          )}
        </div>
      )}

      {/* ===== Aviso estático de solicitações pendentes ===== */}
      {pendingRequests.length > 0 && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center mb-2">
                <Package2 className="w-5 h-5 text-blue-600 mr-2" />
                <h3 className="text-sm font-medium text-blue-800">
                  Novas Solicitações de Resgate
                </h3>
              </div>

              <p className="text-sm text-blue-700">
                Você tem <strong>{pendingRequests.length}</strong>{' '}
                solicitação{pendingRequests.length > 1 ? 's' : ''} pendente
                {pendingRequests.length > 1 ? 's' : ''}.
              </p>

              <ul className="mt-2 text-sm text-blue-700 list-disc pl-5">
                {pendingRequests.slice(0, 3).map((r) => (
                  <li key={r.id}>
                    {r.customerName} — {r.productName} ({r.pointsUsed} pts)
                  </li>
                ))}
                {pendingRequests.length > 3 && (
                  <li>e mais {pendingRequests.length - 3}…</li>
                )}
              </ul>
            </div>

            <button
              onClick={() => setActiveTab('requests')}
              className="ml-4 shrink-0 h-9 px-4 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors"
            >
              Ver solicitações →
            </button>
          </div>
        </div>
      )}

      {/* Cards de stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {stats.map((stat) => {
          const Icon = stat.icon as any;
          return (
            <div key={stat.label} className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">{stat.label}</p>
                  <p className="text-2xl font-bold text-gray-900">{stat.value}</p>
                </div>
                <div className={`p-3 rounded-lg ${stat.bgColor}`}>
                  <Icon className={`w-6 h-6 ${stat.color}`} />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200">
        <div className="border-b border-gray-200">
          <nav className="flex space-x-8 px-6" aria-label="Tabs">
            {[
              { id: 'customers', label: 'Clientes', icon: Users },
              { id: 'products', label: 'Produtos', icon: Gift },
              { id: 'sales', label: 'Vendas', icon: ShoppingBag },
              { id: 'financial', label: 'Financeiro', icon: DollarSignIcon },
              { id: 'requests', label: 'Solicitações', icon: Package2 },
              { id: 'recurrence', label: 'Recorrências', icon: TrendingUp },
              { id: 'transactions', label: 'Transações', icon: TrendingUp },
              { id: 'birthdays', label: 'Aniversários', icon: Calendar },
              { id: 'settings', label: 'Configurações', icon: Settings },
            ].map((tab) => {
              const Icon = tab.icon as any;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center space-x-2 py-4 px-1 border-b-2 font-medium text-sm ${
                    activeTab === tab.id
                      ? 'border-blue-500 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span>{tab.label}</span>
                  {tab.id === 'requests' && pendingRequests.length > 0 && (
                    <span className="ml-1 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1
                                     text-[10px] font-bold rounded-full bg-red-600 text-white">
                      {pendingRequests.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-6">

          {/* Barra de busca + ações */}
          {activeTab !== 'settings' && (
            <div className="flex justify-between items-center mb-6">
              <div className="relative">
                <Search className="absolute left-3 top-3 h-5 w-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Buscar..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 w-80"
                />
              </div>

              <div className="flex space-x-3">
                {activeTab === 'customers' && (
                  <button
                    onClick={() => setShowCustomerSearch(true)}
                    disabled={isCustomerLimitReached}
                    className={`flex items-center space-x-2 px-4 py-2 rounded-lg transition-all ${
                      isCustomerLimitReached
                        ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                        : 'bg-gradient-to-r from-blue-500 to-purple-600 text-white hover:from-blue-600 hover:to-purple-700'
                    }`}
                  >
                    <Plus className="w-4 h-4" />
                    <span>Novo Cliente</span>
                  </button>
                )}

                {activeTab === 'products' && (
                  <button
                    onClick={() => {
                      setEditingProduct(null);
                      setShowProductForm(true);
                    }}
                    disabled={isProductLimitReached}
                    className={`flex items-center space-x-2 px-4 py-2 rounded-lg transition-all ${
                      isProductLimitReached
                        ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                        : 'bg-gradient-to-r from-blue-500 to-purple-600 text-white hover:from-blue-600 hover:to-purple-700'
                    }`}
                  >
                    <Plus className="w-4 h-4" />
                    <span>Novo Produto</span>
                  </button>
                )}

                {activeTab === 'sales' && (
                  <button
                    onClick={() => {
                      setEditingSale(null);
                      setShowSaleForm(true);
                    }}
                    className="flex items-center space-x-2 px-4 py-2 rounded-lg bg-gradient-to-r from-blue-500 to-purple-600 text-white hover:from-blue-600 hover:to-purple-700 transition-all"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Nova Venda</span>
                  </button>
                )}

                {activeTab === 'financial' && (
                  <button
                    onClick={() => setShowFinancialSaleForm(true)}
                    className="flex items-center space-x-2 px-4 py-2 bg-gradient-to-r from-blue-500 to-purple-600 text-white rounded-lg hover:from-blue-600 hover:to-purple-700 transition-all"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Nova Venda</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Customers */}
          {activeTab === 'customers' && (
            <div className="space-y-4">
              {filteredCustomers.map((customer) => (
                <div key={customer.id} className="bg-gray-50 rounded-lg p-4 flex items-center justify-between">
                  <div className="flex-1">
                    <h3 className="font-medium text-gray-900">{customer.name}</h3>
                    <p className="text-sm text-gray-500">
                      {customer.email} • {customer.cpf}
                    </p>
                    <p className="text-sm text-gray-500">{customer.phone}</p>
                    <div className="flex items-center space-x-4 mt-2">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                        {state.customerCompanies.find(cc => cc.customer_id === customer.id && cc.company_id === state.currentCompany?.id)?.points || 0} pontos
                      </span>
                      <span className="text-xs text-gray-500">{getAge(customer.birthDate)} anos</span>
                      <span className="text-xs text-gray-500">Desde {formatDate(customer.createdAt)}</span>
                    </div>
                  </div>
                  <div className="flex space-x-2">
                    <button
                      onClick={() => {
                        setEditingCustomer(customer);
                        setShowCustomerForm(true);
                      }}
                      className="p-2 text-gray-400 hover:text-blue-600 transition-colors"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                    <button onClick={() => handleDeleteCustomer(customer.id)} className="p-2 text-gray-400 hover:text-red-600 transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Products */}
          {activeTab === 'products' && (
            <div className="space-y-4">
              {filteredProducts.map((product) => (
                <div key={product.id} className="bg-gray-50 rounded-lg p-4 flex items-center justify-between">
                  <div className="flex-1">
                    <h3 className="font-medium text-gray-900">{product.name}</h3>
                    <p className="text-sm text-gray-500">{product.description}</p>
                    <div className="flex items-center space-x-4 mt-2">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-orange-100 text-orange-800">
                        {product.pointsRequired} pontos
                      </span>
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          product.available ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {product.available ? 'Disponível' : 'Indisponível'}
                      </span>
                    </div>
                  </div>
                  <div className="flex space-x-2">
                    <button
                      onClick={() => {
                        setEditingProduct(product);
                        setShowProductForm(true);
                      }}
                      className="p-2 text-gray-400 hover:text-blue-600 transition-colors"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                    <button onClick={() => handleDeleteProduct(product.id)} className="p-2 text-gray-400 hover:text-red-600 transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Sales */}
          {activeTab === 'sales' && (
            <div className="space-y-4">
              {filteredSales.length > 0 ? (
                filteredSales.map((sale) => (
                  <div key={sale.id} className="bg-gray-50 rounded-lg p-4 flex items-center justify-between">
                    <div className="flex-1">
                      <h3 className="font-medium text-gray-900">{sale.customerName}</h3>
                      <p className="text-sm text-gray-500">{sale.description}</p>
                      <div className="flex items-center space-x-4 mt-2">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                          {formatCurrency(sale.amount)}
                        </span>
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                          +{sale.pointsEarned} pontos
                        </span>
                        <span className="text-xs text-gray-500">{formatDate(new Date(sale.date))}</span>
                      </div>
                    </div>

                    <div className="flex space-x-2">
                      <button onClick={() => handleDeleteSale(sale.id)} className="p-2 text-gray-400 hover:text-red-600" title="Excluir Venda">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-12 text-gray-500">Nenhuma venda encontrada</div>
              )}
            </div>
          )}

          {/* Financial */}
          {activeTab === 'financial' && (
            <div className="space-y-4">
              {filteredSales.map((sale) => (
                <div key={sale.id} className="bg-gray-50 rounded-lg p-4 flex items-center justify-between">
                  <div className="flex-1">
                    <h3 className="font-medium text-gray-900">{sale.customerName}</h3>
                    <p className="text-sm text-gray-500">{sale.description}</p>
                    <div className="flex items-center space-x-4 mt-2">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                        {formatCurrency(sale.amount)}
                      </span>
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                        +{sale.pointsEarned} pontos
                      </span>
                      <span className="text-xs text-gray-500">{formatDate(new Date(sale.date))}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Requests */}
          {activeTab === 'requests' && (
            <div className="space-y-4">
              {companyLoyaltyRequests.map((request) => (
                <div
                  key={request.id}
                  className={`rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between ${
                    request.status === 'pending'
                      ? 'bg-yellow-50 border border-yellow-200'
                      : request.status === 'approved'
                      ? 'bg-blue-50 border border-blue-200'
                      : request.status === 'completed'
                      ? 'bg-green-50 border border-green-200'
                      : 'bg-red-50 border border-red-200'
                  }`}
                >
                  <div className="flex-1">
                    <h3 className="font-medium text-gray-900">{request.customerName}</h3>
                    <p className="text-sm text-gray-500">Produto: {request.productName}</p>
                  </div>

                  <div className="flex items-center space-x-2 mt-2 sm:mt-0">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                      {request.pointsUsed} pontos
                    </span>
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        request.status === 'pending'
                          ? 'bg-yellow-100 text-yellow-800'
                          : request.status === 'approved'
                          ? 'bg-blue-100 text-blue-800'
                          : request.status === 'completed'
                          ? 'bg-green-100 text-green-800'
                          : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {request.status === 'pending'
                        ? 'Pendente'
                        : request.status === 'approved'
                        ? 'Disponível para retirada'
                        : request.status === 'completed'
                        ? 'Concluído'
                        : 'Rejeitado'}
                    </span>
                  </div>

                  <div className="mt-2 sm:mt-0 sm:ml-4 text-xs text-gray-500">{formatDate(request.requestDate)}</div>

                  <div className="flex space-x-2 mt-2 sm:mt-0">
                    {request.status === 'pending' && (
                      <>
                        <button onClick={() => handleApproveRequest(request)} className="p-2 text-green-600 hover:text-green-800">
                          <CheckCircle className="w-5 h-5" />
                        </button>
                        <button onClick={() => openRejectModal(request)} className="p-2 text-red-600 hover:text-red-800">
                          <XCircle className="w-5 h-5" />
                        </button>
                      </>
                    )}
                    {request.status === 'approved' && (
                      <button onClick={() => handleCompleteRequest(request)} className="p-2 text-green-600 hover:text-green-800">
                        <CheckCircle className="w-5 h-5" />
                      </button>
                    )}
                    {(request.status === 'rejected' || request.status === 'completed') && (
                      <button onClick={() => handleDeleteRequest(request)} className="p-2 text-gray-400 hover:text-red-600">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Recurrence */}
          {activeTab === 'recurrence' && (
            <div className="space-y-6">
              <div className="bg-gradient-to-r from-blue-50 to-purple-50 rounded-lg p-6">
                <h3 className="text-lg font-medium text-blue-900 mb-4">Produtos Mais Solicitados</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                  <div className="bg-white rounded-lg p-4 text-center">
                    <div className="text-2xl font-bold text-blue-600">{companyLoyaltyRequests.length}</div>
                    <div className="text-sm text-gray-600">Total de Solicitações</div>
                  </div>
                  <div className="bg-white rounded-lg p-4 text-center">
                    <div className="text-2xl font-bold text-green-600">
                      {companyLoyaltyRequests.filter((r) => r.status === 'completed').length}
                    </div>
                    <div className="text-sm text-gray-600">Produtos Entregues</div>
                  </div>
                  <div className="bg-white rounded-lg p-4 text-center">
                    <div className="text-2xl font-bold text-purple-600">
                      {companyLoyaltyRequests.reduce((sum, r) => sum + r.pointsUsed, 0)}
                    </div>
                    <div className="text-sm text-gray-600">Pontos Utilizados</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Transactions */}
          {activeTab === 'transactions' && (
            <div className="space-y-4">
              {filteredTransactions.length > 0 ? (
                filteredTransactions.map((tx) => (
                  <div key={tx.id} className="bg-white rounded-lg p-4 flex items-center justify-between shadow-sm">
                    <div className="flex-1">
                      <h3 className="font-medium text-gray-900">{tx.customerName}</h3>
                      <p className="text-sm text-gray-500">{tx.type === 'credit' ? 'Crédito de pontos' : 'Débito de pontos'}</p>
                      <div className="mt-2 flex items-center space-x-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                            tx.type === 'credit' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                          }`}
                        >
                          {tx.type === 'credit' ? '+' : '-'}
                          {tx.points} pontos
                        </span>
                        <span className="text-xs text-gray-400">{formatDate(new Date(tx.date))}</span>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-center text-gray-500">Nenhuma transação encontrada.</p>
              )}
            </div>
          )}

          {/* Birthdays */}
          {activeTab === 'birthdays' && (
            <div className="space-y-6">
              <div className="bg-gradient-to-r from-purple-50 to-pink-50 rounded-lg p-6">
                <h3 className="text-lg font-medium text-purple-900 mb-4">Aniversários Próximos (30 dias)</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                  <div className="bg-white rounded-lg p-4 text-center">
                    <div className="text-2xl font-bold text-purple-600">{todayBirthdays.length}</div>
                    <div className="text-sm text-gray-600">Hoje</div>
                  </div>
                  <div className="bg-white rounded-lg p-4 text-center">
                    <div className="text-2xl font-bold text-blue-600">{nextWeekBirthdays.length}</div>
                    <div className="text-sm text-gray-600">Próximos 7 dias</div>
                  </div>
                  <div className="bg-white rounded-lg p-4 text-center">
                    <div className="text-2xl font-bold text-green-600">{upcomingBirthdays.length}</div>
                    <div className="text-sm text-gray-600">Próximos 30 dias</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Settings */}
          {activeTab === 'settings' && (
            <div className="space-y-6">
              <div className="bg-gray-50 rounded-lg p-6">
                <h3 className="text-lg font-medium text-gray-900 mb-4">Configuração de Pontos</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                  <div className="bg-white rounded-lg p-4 border border-gray-200">
                    <h4 className="font-medium text-gray-900 mb-2">Estatísticas</h4>
                    <div className="space-y-2">
                      <button
                        onClick={() => setShowStatistics('requests')}
                        className="w-full flex items-center justify-between p-3 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                      >
                        <div className="flex items-center space-x-2">
                          <BarChart3 className="w-4 h-4 text-blue-600" />
                          <span className="text-sm font-medium text-blue-800">Solicitações de Fidelidade</span>
                        </div>
                        <span className="text-xs text-blue-600">Ver →</span>
                      </button>

                      <button
                        onClick={() => setShowStatistics('costs')}
                        className="w-full flex items-center justify-between p-3 bg-green-50 hover:bg-green-100 rounded-lg transition-colors"
                      >
                        <div className="flex items-center space-x-2">
                          <DollarSign className="w-4 h-4 text-green-600" />
                          <span className="text-sm font-medium text-green-800">Custo das Solicitações</span>
                        </div>
                        <span className="text-xs text-green-600">Ver →</span>
                      </button>
                    </div>
                  </div>

                  <div className="bg-white rounded-lg p-4 border border-gray-200">
                    <h4 className="font-medium text-gray-900 mb-2">Ferramentas</h4>
                    <div className="space-y-2">
                      <button
                        onClick={() => setShowQRCode(true)}
                        className="w-full flex items-center justify-between p-3 bg-purple-50 hover:bg-purple-100 rounded-lg transition-colors"
                      >
                        <div className="flex items-center space-x-2">
                          <QrCode className="w-4 h-4 text-purple-600" />
                          <span className="text-sm font-medium text-purple-800">QR Code de Cadastro</span>
                        </div>
                        <span className="text-xs text-purple-600">Gerar →</span>
                      </button>

                      <button
                        onClick={() => setShowWebhookConfig(true)}
                        className="w-full flex items-center justify-between p-3 bg-orange-50 hover:bg-orange-100 rounded-lg transition-colors"
                      >
                        <div className="flex items-center space-x-2">
                          <Webhook className="w-4 h-4 text-orange-600" />
                          <span className="text-sm font-medium text-orange-800">Configurar Webhooks</span>
                        </div>
                        <span className="text-xs text-orange-600">Config →</span>
                      </button>
                    </div>
                  </div>
                </div>

                <p className="text-sm text-gray-600 mb-4">Atualmente: Cada {companyPointsConfig.reaisPerPoint} reais gastos = 1 ponto</p>
                <button
                  onClick={() => setShowPointsConfig(true)}
                  className="flex items-center space-x-2 px-4 py-2 bg-gradient-to-r from-blue-500 to-purple-600 text-white rounded-lg hover:from-blue-600 hover:to-purple-700 transition-all"
                >
                  <Settings className="w-4 h-4" />
                  <span>Alterar Configuração</span>
                </button>
              </div>

              <div className="bg-gray-50 rounded-lg p-6">
                <h3 className="text-lg font-medium text-gray-900 mb-4">Gerenciar Pontos</h3>
                <p className="text-sm text-gray-600 mb-4">Adicione ou remova pontos diretamente de um cliente</p>
                <button
                  onClick={() => setShowPointsManagement(true)}
                  className="flex items-center space-x-2 px-4 py-2 bg-gradient-to-r from-green-500 to-emerald-500 text-white rounded-lg hover:from-green-600 hover:to-emerald-600 transition-all"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Gerenciar Pontos</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modais */}
      {showCustomerForm && (
        <CustomerForm
          customer={editingCustomer}
          onClose={() => {
            setShowCustomerForm(false);
            setEditingCustomer(null);
          }}
          onSave={() => {
            fetchCompanyCustomers();
            setShowCustomerForm(false);
            setEditingCustomer(null);
          }}
        />
      )}

      {showProductForm && (
        <ProductForm
          product={editingProduct}
          onClose={() => {
            setShowProductForm(false);
            setEditingProduct(null);
          }}
          onSave={() => {
            fetchCompanyProducts();
            setShowProductForm(false);
            setEditingProduct(null);
          }}
        />
      )}

      {showSaleForm && (
        <SaleForm
          sale={editingSale}
          onClose={() => setShowSaleForm(false)}
          onSave={() => {
            fetchCompanySales();
            setShowSaleForm(false);
            setEditingSale(null);
          }}
        />
      )}

      {showFinancialSaleForm && <FinancialSaleForm onClose={() => setShowFinancialSaleForm(false)} />}

      {showPointsConfig && (
        <PointsConfigForm
          defaultValue={companyPointsConfig.reaisPerPoint}
          onClose={() => setShowPointsConfig(false)}
          onSave={handleUpdatePointsConfig}
        />
      )}

      {showPointsManagement && <PointsManagementForm onClose={() => setShowPointsManagement(false)} />}

      {showQRCode && <QRCodeModal onClose={() => setShowQRCode(false)} />}

      {showStatistics && <StatisticsModal type={showStatistics} onClose={() => setShowStatistics(null)} />}

      {showWebhookConfig && <WebhookConfigModal onClose={() => setShowWebhookConfig(false)} />}

      {/* Modal de Rejeição */}
      {showRejectModal && requestToReject && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full">
            <div className="flex items-center justify-between p-6 border-b border-gray-200">
              <h2 className="text-xl font-bold text-gray-900">Rejeitar Solicitação</h2>
              <button
                onClick={() => {
                  setShowRejectModal(false);
                  setRequestToReject(null);
                }}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-6">
              <div className="mb-6">
                <h3 className="font-medium text-gray-900 mb-2">{requestToReject.customerName}</h3>
                <p className="text-sm text-gray-600">Produto: {requestToReject.productName}</p>
                <p className="text-sm text-gray-600">Pontos utilizados: {requestToReject.pointsUsed}</p>
              </div>

              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-6">
                <h4 className="font-medium text-yellow-800 mb-2">O que fazer com os pontos?</h4>
                <p className="text-sm text-yellow-700">
                  Os pontos já foram descontados do cliente. Escolha se deseja devolvê-los ou mantê-los removidos.
                </p>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => handleRejectRequest(requestToReject, false)}
                  className="flex-1 px-4 py-3 bg-red-500 text-white rounded-lg hover:bg-red-600 transition-colors"
                >
                  Rejeitar sem devolver pontos
                </button>
                <button
                  onClick={() => handleRejectRequest(requestToReject, true)}
                  className="flex-1 px-4 py-3 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
                >
                  Rejeitar e devolver pontos
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de busca de cliente */}
      {showCustomerSearch && (
        <CustomerSearchModal
          onClose={() => setShowCustomerSearch(false)}
          onCustomerFound={handleCustomerFound}
          onCreateNew={handleCreateNewCustomer}
        />
      )}
    </div>
  );
}

/* =========================
   Countdown (opcional)
========================= */
function CountdownTimer({ expiresAt }: { expiresAt: Date }) {
  const [timeLeft, setTimeLeft] = useState('');

  useEffect(() => {
    const updateTimer = () => {
      const now = new Date();
      const diff = expiresAt.getTime() - now.getTime();

      if (diff <= 0) {
        setTimeLeft('Expirado');
        return;
      }

      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);

      setTimeLeft(
        `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds
          .toString()
          .padStart(2, '0')}`,
      );
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [expiresAt]);

  return <span className={`text-xs font-mono ${timeLeft === 'Expirado' ? 'text-red-600' : 'text-blue-600'}`}>⏰ {timeLeft}</span>;
}