import React, { createContext, useContext, useReducer, ReactNode, useEffect, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import {
  Customer,
  Product,
  Sale,
  PointsConfig,
  PointsTransaction,
  User,
  Company,
  Plan,
  LoyaltyRequest,
  WebhookConfig
} from '../types';

interface CustomerCompany {
  id: string;
  customer_id: string;
  company_id: string;
  points: number;
  password?: string;
  auth_user_id?: string;
  created_at: string;
  updated_at?: string;
}

interface AppState {
  customers: Customer[];
  customerCompanies: CustomerCompany[];
  products: Product[];
  sales: Sale[];
  pointsConfigs: PointsConfig[];
  pointsTransactions: PointsTransaction[];
  companies: Company[];
  plans: Plan[];
  loyaltyRequests: LoyaltyRequest[];
  webhookConfigs: WebhookConfig[];
  currentUser: User | null;
  currentCompany: Company | null;
  isLoading: boolean;
}

export type AppAction =
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'SET_CURRENT_USER'; payload: User | null }
  | { type: 'SET_CURRENT_COMPANY'; payload: Company | null }
  | { type: 'SET_CUSTOMERS'; payload: Customer[] }
  | { type: 'ADD_CUSTOMER'; payload: Customer }
  | { type: 'UPDATE_CUSTOMER'; payload: Customer }
  | { type: 'DELETE_CUSTOMER'; payload: string }
  | { type: 'SET_CUSTOMER_COMPANIES'; payload: CustomerCompany[] }
  | { type: 'ADD_CUSTOMER_COMPANY'; payload: CustomerCompany }
  | { type: 'UPDATE_CUSTOMER_COMPANY'; payload: CustomerCompany }
  | { type: 'SET_PRODUCTS'; payload: Product[] }
  | { type: 'ADD_PRODUCT'; payload: Product }
  | { type: 'UPDATE_PRODUCT'; payload: Product }
  | { type: 'DELETE_PRODUCT'; payload: string }
  | { type: 'SET_SALES'; payload: Sale[] }
  | { type: 'ADD_SALE'; payload: Sale }
  | { type: 'DELETE_SALE'; payload: string }
  | { type: 'UPDATE_POINTS_CONFIG'; payload: PointsConfig }
  | { type: 'SET_POINTS_TRANSACTIONS'; payload: PointsTransaction[] }
  | { type: 'ADD_POINTS_TRANSACTION'; payload: PointsTransaction }
  | { type: 'DELETE_POINTS_TRANSACTION'; payload: string }
  | { type: 'DELETE_POINTS_CONFIG'; payload: string }
  | { type: 'SET_LOYALTY_REQUESTS'; payload: LoyaltyRequest[] }
  | { type: 'ADD_LOYALTY_REQUEST'; payload: LoyaltyRequest }
  | { type: 'UPDATE_LOYALTY_REQUEST'; payload: LoyaltyRequest }
  | { type: 'DELETE_LOYALTY_REQUEST'; payload: string }
  | { type: 'ADD_COMPANY'; payload: Company }
  | { type: 'UPDATE_COMPANY'; payload: Company }
  | { type: 'DELETE_COMPANY'; payload: string }
  | { type: 'ADD_PLAN'; payload: Plan }
  | { type: 'UPDATE_PLAN'; payload: Plan }
  | { type: 'DELETE_PLAN'; payload: string }
  | { type: 'UPDATE_WEBHOOK_CONFIG'; payload: WebhookConfig }
  | { type: 'INITIALIZE_DATA'; payload: Partial<AppState> };

const defaultPlans: Plan[] = [
  {
    id: '0f154729-fba5-4755-8d2a-af34bf420568',
    name: 'Starter',
    maxCustomers: 100,
    maxProducts: 10,
    price: 49.9,
    features: ['100 clientes', '10 produtos', 'Suporte básico'],
    createdAt: new Date(),
    planId: ''
  },
  {
    id: '9be29457-e9a2-4a09-b972-561855df05ef',
    name: 'Professional',
    maxCustomers: 500,
    maxProducts: 50,
    price: 99.9,
    features: ['500 clientes', '50 produtos', 'Suporte prioritário', 'Relatórios avançados'],
    createdAt: new Date(),
    planId: ''
  },
  {
    id: '57fe95a1-fca3-48a4-8d3d-a51339e1b1d8',
    name: 'Enterprise',
    maxCustomers: -1,
    maxProducts: -1,
    price: 199.9,
    features: ['Clientes ilimitados', 'Produtos ilimitados', 'Suporte 24/7', 'API personalizada'],
    createdAt: new Date(),
    planId: ''
  },
];

const initialState: AppState = {
  customers: [],
  customerCompanies: [],
  products: [],
  sales: [],
  pointsConfigs: [],
  pointsTransactions: [],
  companies: [],
  plans: defaultPlans,
  loyaltyRequests: [],
  webhookConfigs: [],
  currentUser: null,
  currentCompany: null,
  isLoading: false,
};

const AppContext = createContext<{ state: AppState; dispatch: React.Dispatch<AppAction> }>({
  state: initialState,
  dispatch: () => null,
});

function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'SET_LOADING': return { ...state, isLoading: action.payload };
    case 'SET_CURRENT_USER': return { ...state, currentUser: action.payload };
    case 'SET_CURRENT_COMPANY': return { ...state, currentCompany: action.payload };

    case 'SET_CUSTOMERS': return { ...state, customers: action.payload };
    case 'ADD_CUSTOMER': return { ...state, customers: [...state.customers, action.payload] };
    case 'UPDATE_CUSTOMER':
      return { ...state, customers: state.customers.map(c => c.id === action.payload.id ? action.payload : c) };
    case 'DELETE_CUSTOMER':
      return { ...state, customers: state.customers.filter(c => c.id !== action.payload) };

    case 'SET_CUSTOMER_COMPANIES': return { ...state, customerCompanies: action.payload };
    case 'ADD_CUSTOMER_COMPANY': return { ...state, customerCompanies: [...state.customerCompanies, action.payload] };
    case 'UPDATE_CUSTOMER_COMPANY':
      return { ...state, customerCompanies: state.customerCompanies.map(cc => 
        cc.auth_user_id === action.payload.auth_user_id && cc.company_id === action.payload.company_id 
          ? action.payload 
          : cc
      ) };

    case 'SET_PRODUCTS': return { ...state, products: action.payload };
    case 'ADD_PRODUCT': return { ...state, products: [...state.products, action.payload] };
    case 'UPDATE_PRODUCT':
      return { ...state, products: state.products.map(p => p.id === action.payload.id ? action.payload : p) };
    case 'DELETE_PRODUCT':
      return { ...state, products: state.products.filter(p => p.id !== action.payload) };

    case 'SET_SALES': return { ...state, sales: action.payload };
    case 'ADD_SALE': return { ...state, sales: [...state.sales, action.payload] };
    case 'DELETE_SALE':
      return { ...state, sales: state.sales.filter(s => s.id !== action.payload) };

    case 'UPDATE_POINTS_CONFIG': {
      const has = state.pointsConfigs.some(pc => pc.companyId === action.payload.companyId);
      return {
        ...state,
        pointsConfigs: has
          ? state.pointsConfigs.map(pc => pc.companyId === action.payload.companyId ? action.payload : pc)
          : [...state.pointsConfigs, action.payload],
      };
    }

    case 'SET_POINTS_TRANSACTIONS': return { ...state, pointsTransactions: action.payload };
    case 'ADD_POINTS_TRANSACTION': return { ...state, pointsTransactions: [...state.pointsTransactions, action.payload] };
    case 'DELETE_POINTS_TRANSACTION':
      return { ...state, pointsTransactions: state.pointsTransactions.filter(t => t.id !== action.payload) };

    case 'DELETE_POINTS_CONFIG':
      return { ...state, pointsConfigs: state.pointsConfigs.filter(pc => pc.companyId !== action.payload) };

    case 'SET_LOYALTY_REQUESTS': return { ...state, loyaltyRequests: action.payload };
    case 'ADD_LOYALTY_REQUEST': return { ...state, loyaltyRequests: [...state.loyaltyRequests, action.payload] };
    case 'UPDATE_LOYALTY_REQUEST':
      return { ...state, loyaltyRequests: state.loyaltyRequests.map(r => r.id === action.payload.id ? action.payload : r) };
    case 'DELETE_LOYALTY_REQUEST':
      return { ...state, loyaltyRequests: state.loyaltyRequests.filter(r => r.id !== action.payload) };

    case 'ADD_COMPANY': return { ...state, companies: [...state.companies, action.payload] };
    case 'UPDATE_COMPANY':
      return { ...state, companies: state.companies.map(c => c.id === action.payload.id ? action.payload : c) };
    case 'DELETE_COMPANY':
      return { ...state, companies: state.companies.filter(c => c.id !== action.payload) };

    case 'ADD_PLAN': return { ...state, plans: [...state.plans, action.payload] };
    case 'UPDATE_PLAN':
      return { ...state, plans: state.plans.map(p => p.id === action.payload.id ? action.payload : p) };
    case 'DELETE_PLAN':
      return { ...state, plans: state.plans.filter(p => p.id !== action.payload) };

    case 'UPDATE_WEBHOOK_CONFIG': {
      const has = state.webhookConfigs.some(wc => wc.companyId === action.payload.companyId);
      return {
        ...state,
        webhookConfigs: has
          ? state.webhookConfigs.map(wc => wc.companyId === action.payload.companyId ? action.payload : wc)
          : [...state.webhookConfigs, action.payload],
      };
    }

    case 'INITIALIZE_DATA': return { ...state, ...action.payload };

    default: return state;
  }
}

const LS_USER = 'fa.currentUser';
const LS_COMPANY = 'fa.currentCompany';

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(appReducer, initialState);

  // Hidrata do localStorage (mantém sessão e seleção de empresa)
  useEffect(() => {
    try {
      const u = localStorage.getItem(LS_USER);
      const c = localStorage.getItem(LS_COMPANY);
      if (u) dispatch({ type: 'SET_CURRENT_USER', payload: JSON.parse(u) });
      if (c) dispatch({ type: 'SET_CURRENT_COMPANY', payload: JSON.parse(c) });
    } catch {}
    // Garante que sabemos se há sessão válida
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) {
        dispatch({ type: 'SET_CURRENT_USER', payload: null });
        dispatch({ type: 'SET_CURRENT_COMPANY', payload: null });
      }
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      // Não sobreescrevo o tipo do usuário (vem do LoginForm).
      if (!session) {
        dispatch({ type: 'SET_CURRENT_USER', payload: null });
        dispatch({ type: 'SET_CURRENT_COMPANY', payload: null });
        localStorage.removeItem(LS_USER);
        localStorage.removeItem(LS_COMPANY);
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  // Persiste no storage quando mudar
  useEffect(() => {
    if (state.currentUser) localStorage.setItem(LS_USER, JSON.stringify(state.currentUser));
    else localStorage.removeItem(LS_USER);
  }, [state.currentUser]);
  useEffect(() => {
    if (state.currentCompany) localStorage.setItem(LS_COMPANY, JSON.stringify(state.currentCompany));
    else localStorage.removeItem(LS_COMPANY);
  }, [state.currentCompany]);

  // ID da empresa a usar nos filtros (admin/cliente exigem empresa)
  const filterCompanyId = useMemo(() => {
    if (!state.currentUser) return undefined;
    if (state.currentUser.type === 'superadmin') return undefined; // vê tudo
    return state.currentCompany?.id || (state.currentUser as any).companyId || undefined;
  }, [state.currentUser, state.currentCompany]);

  // Carrega dados quando tiver usuário e (se necessário) empresa
  useEffect(() => {
    const mustWaitCompany =
      state.currentUser && state.currentUser.type !== 'superadmin' && !filterCompanyId;
    
    console.log('AppContext useEffect triggered:', {
      hasUser: !!state.currentUser,
      userType: state.currentUser?.type,
      filterCompanyId,
      mustWaitCompany,
      isLoading: state.isLoading
    });
    
    if (!state.currentUser || mustWaitCompany) {
      console.log('AppContext: Skipping data load - no user or waiting for company');
      return;
    }

    (async () => {
      dispatch({ type: 'SET_LOADING', payload: true });

      // helper para não derrubar app em 406
      const ok = (e: any) => !e || e.code === '406';

      // Customers
      let customers: Customer[] = [];
      {
        const { data, error } = await supabase.from('customers').select('*');
        if (!ok(error) && error) console.error(error);
        else {
          console.log('Customers data:', data);
          customers = (data || []).map(c => ({
            id: c.id,
            name: c.name,
            cpf: c.cpf,
            email: c.email,
            phone: c.phone,
            address: c.address,
            birthDate: c.birth_date && c.birth_date !== 'null' && c.birth_date !== '' ? new Date(c.birth_date) : new Date('1990-01-01'),
            points: c.points || 0,
            password: c.password,
            createdAt: c.created_at && c.created_at !== 'null' && c.created_at !== '' ? new Date(c.created_at) : new Date(),
            companyId: c.company_id,
          }));
        }
      }

      // Customer Companies
      let customerCompanies: CustomerCompany[] = [];
      {
        let q = supabase.from('customer_companies').select('*');
        if (filterCompanyId) q = q.eq('company_id', filterCompanyId);
        const { data, error } = await q;
        if (!ok(error) && error) console.error(error);
        else customerCompanies = data || [];
      }

      // Products
      let products: Product[] = [];
      {
        let q = supabase.from('products').select('*');
        if (filterCompanyId) q = q.eq('company_id', filterCompanyId);
        const { data, error } = await q;
        if (!ok(error) && error) console.error(error);
        console.log('Products data:', data);
        products = (data || []).map(p => {
          console.log('Processing product:', p.id, 'created_at:', p.created_at);
          return {
            id: p.id,
            name: p.name,
            description: p.description,
            pointsRequired: p.points_required,
            imageUrl: p.image_url || undefined,
            available: p.available,
            createdAt: p.created_at && p.created_at !== 'null' && p.created_at !== '' ? new Date(p.created_at) : new Date(),
            companyId: p.company_id,
          };
        });
      }

      // Sales
      let sales: Sale[] = [];
      {
        let q = supabase.from('sales').select('*');
        if (filterCompanyId) q = q.eq('company_id', filterCompanyId);
        const { data, error } = await q;
        if (!ok(error) && error) console.error(error);
        console.log('Sales data:', data);
        sales = (data || []).map(s => {
          console.log('Processing sale:', s.id, 'date:', s.date);
          return {
            id: s.id,
            companyId: s.company_id,
            customerId: s.customer_id,
            customerName: s.customer_name,
            amount: Number(s.amount),
            pointsEarned: s.points_earned,
            date: s.date && s.date !== 'null' && s.date !== '' ? new Date(s.date) : new Date(),
            description: s.description || '',
          };
        });
      }

      // Plans (sem filtro)
      let plans: Plan[] = [];
      {
        const { data, error } = await supabase.from('plans').select('*');
        if (!ok(error) && error) console.error(error);
        console.log('Plans data:', data);
        plans = (data || []).map(p => {
          console.log('Processing plan:', p.id, 'created_at:', p.created_at);
          return {
            id: p.id,
            planId: p.id,
            name: p.name,
            maxCustomers: p.max_customers,
            maxProducts: p.max_products,
            price: Number(p.price),
            features: p.features,
            createdAt: p.created_at && p.created_at !== 'null' ? new Date(p.created_at) : new Date(),
          };
        });
      }

      // Companies (superadmin vê todas; admin/cliente poderia ver só a sua se quiser)
      let companies: Company[] = [];
      {
        let q = supabase.from('companies').select('*');

        // 🔽 FILTRA para cliente/admin comum
        if (state.currentUser?.type !== 'superadmin' && filterCompanyId) {
          q = q.eq('id', filterCompanyId);
        }

        const { data, error } = await q;
        if (!ok(error) && error) console.error('Erro ao carregar empresas:', error);

        console.log('Companies data:', data);
        companies = (data || []).map(c => {
          console.log('Processing company:', c.id, 'created_at:', c.created_at);
          return {
            id: c.id,
            name: c.name,
            slug: c.slug,
            owner_name: c.owner_name,
            owner_email: c.owner_email,
            password: c.password,
            plan_id: c.plan_id,
            is_active: c.is_active,
            created_at: c.created_at && c.created_at !== 'null' && c.created_at !== '' ? new Date(c.created_at) : new Date(),
            ownerName: c.owner_name,
            ownerEmail: c.owner_email,
            planId: c.plan_id,
            isActive: c.is_active,
            createdAt: c.created_at && c.created_at !== 'null' && c.created_at !== '' ? new Date(c.created_at) : new Date(),
          };
        });
      }

      // Points config
      let pointsConfigs: PointsConfig[] = [];
      {
        let q = supabase.from('points_config').select('*');
        if (filterCompanyId) q = q.eq('company_id', filterCompanyId);
        const { data, error } = await q;
        if (!ok(error) && error) console.error(error);
        pointsConfigs = (data || []).map(pc => ({
          companyId: pc.company_id,
          reaisPerPoint: pc.reais_per_point,
        }));
      }

      // Points transactions
      let pointsTransactions: PointsTransaction[] = [];
      {
        let q = supabase.from('points_transactions').select('*');
        if (filterCompanyId) q = q.eq('company_id', filterCompanyId);
        const { data, error } = await q;
        if (!ok(error) && error) console.error(error);
        console.log('Points transactions data:', data);
        pointsTransactions = (data || []).map(tx => {
          console.log('Processing points transaction:', tx.id, 'date:', tx.date);
          return {
            id: tx.id,
            companyId: tx.company_id,
            customerId: tx.customer_id,
            customerName: tx.customer_name,
            type: tx.type,
            points: tx.points,
            description: tx.description,
            date: tx.date && tx.date !== 'null' && tx.date !== '' ? new Date(tx.date) : new Date(),
          };
        });
      }

      // Loyalty requests
      let loyaltyRequests: LoyaltyRequest[] = [];
      {
        let q = supabase.from('loyalty_requests').select('*');
        if (filterCompanyId) q = q.eq('company_id', filterCompanyId);
        const { data, error } = await q;
        if (!ok(error) && error) console.error(error);
        loyaltyRequests = (data || []).map(r => {
          console.log('Processing loyalty request:', r.id, 'request_date:', r.request_date);
          return {
            id: r.id,
            customerId: r.customer_id,
            customerName: r.customer_name,
            productId: r.product_id,
            productName: r.product_name,
            pointsUsed: r.points_used,
            customerPointsBefore: r.customer_points_before,
            status: r.status,
            requestDate: r.request_date && r.request_date !== 'null' && r.request_date !== '' ? new Date(r.request_date) : new Date(),
            processedDate: r.processed_date && r.processed_date !== 'null' && r.processed_date !== '' ? new Date(r.processed_date) : undefined,
            processedBy: r.processed_by ?? undefined,
            expiresAt: r.expires_at && r.expires_at !== 'null' && r.expires_at !== '' ? new Date(r.expires_at) : undefined,
            companyId: r.company_id,
          };
        });
      }

      // Carrega configurações de webhook
      const { data: webhookConfigs } = await supabase
        .from('webhook_configs')
        .select('*')
        .eq('company_id', filterCompanyId);

      const webhookConfigsArray: WebhookConfig[] = [];
      if (webhookConfigs && webhookConfigs.length > 0) {
        const webhookConfig = webhookConfigs[0];
        const enabledEvents = webhookConfig.enabled_events || [];
        
        const config: WebhookConfig = {
          companyId: webhookConfig.company_id,
          purchases: {
            enabled: enabledEvents.includes('purchases'),
            url: webhookConfig.url || ''
          },
          requests: {
            enabled: enabledEvents.includes('requests'),
            url: webhookConfig.url || ''
          },
          birthdays: {
            enabled: enabledEvents.includes('birthdays'),
            url: webhookConfig.url || '',
            message: 'Feliz aniversário! 🎉',
            creditsAmount: 0,
            daysInAdvance: 0
          }
        };
        webhookConfigsArray.push(config);
      }

      dispatch({
        type: 'INITIALIZE_DATA',
        payload: {
          customers,
          customerCompanies,
          products,
          sales,
          plans,
          companies,
          pointsConfigs,
          pointsTransactions,
          loyaltyRequests,
          webhookConfigs: webhookConfigsArray,
        },
      });

      // Se superadmin ainda não tem empresa selecionada, escolhe a primeira
      if (state.currentUser?.type === 'superadmin' && !state.currentCompany && companies.length > 0) {
        dispatch({ type: 'SET_CURRENT_COMPANY', payload: companies[0] });
      }

      console.log('AppContext: Setting loading to false');
      dispatch({ type: 'SET_LOADING', payload: false });
    })();
  }, [state.currentUser, filterCompanyId]); // dispara quando user entra / company troca

  return (
    <AppContext.Provider value={{ state, dispatch }}>
      {children}
    </AppContext.Provider>
  );
}

export const useApp = () => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within an AppProvider');
  return ctx;
};
