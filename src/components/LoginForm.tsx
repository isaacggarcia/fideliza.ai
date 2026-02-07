import React, { useState, useEffect } from 'react';
import { Brain, Mail, Lock, Eye, EyeOff } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useApp } from '../contexts/AppContext';
import CompanySelector from './CompanySelector';

type LoginKind = 'superadmin' | 'company' | 'customer';

export default function LoginForm() {
  const { state, dispatch } = useApp();
  const [loginType, setLoginType] = useState<LoginKind>('company');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showCompanySelector, setShowCompanySelector] = useState(false);
  const [customerData, setCustomerData] = useState<any>(null);
  const [customerCompanies, setCustomerCompanies] = useState<any[]>([]);
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const SUPERADMIN_EMAIL = import.meta.env.VITE_SUPERADMIN_EMAIL || '';
  const SUPERADMIN_PASSWORD = import.meta.env.VITE_SUPERADMIN_PASSWORD || '';

  // helpers
  const normalizeEmail = (s: string) => (s || '').trim().toLowerCase();
  const normalizeAdminEmail = (u: string) => (u && u.includes('@') ? u : `${u}@fideliza.local`);
  const onlyDigits = (s: string) => (s || '').replace(/\D/g, '');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    console.log('handleSubmit called - loginType:', loginType, 'email:', email);

    try {
      // =========================
      // SUPERADMIN
      // =========================
      if (loginType === 'superadmin') {
        const se = email ? normalizeAdminEmail(normalizeEmail(email)) : SUPERADMIN_EMAIL;
        const sp = password || SUPERADMIN_PASSWORD;

        const { data: auth, error: authErr } = await supabase.auth.signInWithPassword({
          email: se,
          password: sp,
        });
        if (authErr) throw authErr;

        // valida contra a tabela admin_users
        const { data: au, error: auErr } = await supabase
          .from('admin_users')
          .select('user_id')
          .eq('user_id', auth.user!.id)
          .maybeSingle(); // <- evita 406
        if (auErr) {
          await supabase.auth.signOut();
          throw auErr;
        }
        if (!au) {
          await supabase.auth.signOut();
          throw new Error('Acesso negado: esta conta não é superadmin.');
        }

        dispatch({
          type: 'SET_CURRENT_USER',
          payload: { id: auth.user!.id, type: 'superadmin', email: se, name: 'Super Administrador' },
        });
        dispatch({ type: 'SET_CURRENT_COMPANY', payload: null });
        return;
      }

      // =========================
      // EMPRESA (ADMIN)
      // =========================
      if (loginType === 'company') {
        const userEmail = normalizeEmail(email);

        // tenta logar; se não existir, cria e loga
        let { data: si, error: sie } = await supabase.auth.signInWithPassword({
          email: userEmail,
          password,
        });

        if (sie && sie.message?.toLowerCase().includes('invalid')) {
          const { error: sue } = await supabase.auth.signUp({ email: userEmail, password });
          if (sue && !sue.message?.toLowerCase().includes('already registered')) throw sue;

          const re = await supabase.auth.signInWithPassword({ email: userEmail, password });
          if (re.error) throw re.error;
          si = re.data;
        } else if (sie) {
          throw sie;
        }

        const userId = si.user!.id;

        // busca empresa pelo owner_email (case-insensitive)
        const { data: comp, error: compErr } = await supabase
          .from('companies')
          .select('*')
          .ilike('owner_email', userEmail)
          .maybeSingle(); // <- evita 406 Not Acceptable

        if (compErr || !comp) {
          await supabase.auth.signOut();
          throw new Error('Empresa não encontrada para este e-mail.');
        }

        // vincula o dono na primeira entrada
        if (!comp.owner_user_id) {
          const { error: updErr } = await supabase
            .from('companies')
            .update({ owner_user_id: userId })
            .eq('id', comp.id)
            .is('owner_user_id', null);
          if (updErr) throw updErr;
        }

        dispatch({
          type: 'SET_CURRENT_USER',
          payload: {
            id: userId,
            type: 'admin',
            email: userEmail,
            name: comp.owner_name || 'Admin',
            companyId: comp.id,
          },
        });

        dispatch({
          type: 'SET_CURRENT_COMPANY',
          payload: {
            id: comp.id,
            name: comp.name,
            slug: comp.slug,
            ownerName: comp.owner_name,
            ownerEmail: comp.owner_email,
            password: comp.password,
            planId: comp.plan_id,
            isActive: comp.is_active,
            createdAt: comp.created_at ? new Date(comp.created_at) : new Date(),
          },
        });
        return;
      }

      // =========================
      // CLIENTE
      // =========================
      if (loginType === 'customer') {
        console.log('Customer login flow started');
        const userEmail = normalizeEmail(email);
        const userPassword = password;

          let { data: si, error: sie } = await supabase.auth.signInWithPassword({
            email: userEmail,
            password: userPassword,
          });

          if (sie) {
            const msg = (sie.message || '').toLowerCase();
            // 👇 tente criar a conta também para 'not found'
            if (msg.includes('invalid') || msg.includes('not found') || msg.includes('user not found')) {
              const { error: sue } = await supabase.auth.signUp({ email: userEmail, password: userPassword });
              if (sue && !sue.message?.toLowerCase().includes('already registered')) throw sue;

              const re = await supabase.auth.signInWithPassword({ email: userEmail, password: userPassword });
              if (re.error) throw re.error;
              si = re.data;
            } else {
              throw sie;
            }
          }

        const uid = si.user!.id;

        // 1. Buscar cliente na tabela customers
        const { data: customer, error: custErr } = await supabase
          .from('customers')
          .select('*')
          .ilike('email', userEmail)
          .single();

        if (custErr || !customer) {
          await supabase.auth.signOut();
          throw new Error('Cliente não encontrado.');
        }

        // 2. Buscar todas as empresas onde o cliente está vinculado
        const { data: customerCompaniesRaw, error: compErr } = await supabase
          .from('customer_companies')
          .select('*')
          .eq('customer_id', customer.id);

        if (compErr || !customerCompaniesRaw || customerCompaniesRaw.length === 0) {
          await supabase.auth.signOut();
          throw new Error('Cliente não vinculado a nenhuma empresa.');
        }

        // 3. Buscar dados das empresas
        const companyIds = customerCompaniesRaw.map(cc => cc.company_id);
        const { data: companies } = await supabase
          .from('companies')
          .select('id, name, slug, owner_name')
          .in('id', companyIds);

        // 4. Combinar dados - usar dados básicos se empresa não for encontrada
        const customerCompanies = customerCompaniesRaw.map(cc => ({
          ...cc,
          companies: companies?.find(c => c.id === cc.company_id) || { 
            id: cc.company_id,
            name: `Empresa ${cc.company_id.slice(0, 8)}`, 
            slug: '', 
            owner_name: 'N/A' 
          }
        }));

        console.log('Customer companies with data:', customerCompanies);
        
        // Definir estados para mostrar o seletor
        console.log('Setting states - customerData:', customer, 'customerCompanies:', customerCompanies);
        setCustomerData(customer);
        setCustomerCompanies(customerCompanies);
        
        // Usar setTimeout para garantir que os estados sejam definidos antes de mostrar o seletor
        setTimeout(() => {
          setShowCompanySelector(true);
          console.log('States set - showCompanySelector should be true');
        }, 100);

        // NÃO redirecionar automaticamente - aguardar seleção da empresa
        return;
      }
    } catch (err) {
      console.error('Erro no login:', err);
      setError(err instanceof Error ? err.message : 'Erro no login');
    }
  };

  const handleCompanySelect = async (selectedCompanyData: any) => {
    try {
      if (!customerData) return;

      const { data: authUser } = await supabase.auth.getUser();
      const uid = authUser.user?.id;

      // Vincular auth_user_id se necessário
      if (!selectedCompanyData.auth_user_id && uid) {
        await supabase
          .from('customer_companies')
          .update({ auth_user_id: uid })
          .eq('id', selectedCompanyData.id);
      }

      console.log('Setting user with companyId:', selectedCompanyData.company_id);
      
      dispatch({
        type: 'SET_CURRENT_USER',
        payload: {
          id: customerData.id,
          type: 'customer',
          email: customerData.email,
          name: customerData.name,
          companyId: selectedCompanyData.company_id,
        },
      });

      // Buscar dados completos da empresa
      const { data: companyDetails } = await supabase
        .from('companies')
        .select('*')
        .eq('id', selectedCompanyData.company_id)
        .maybeSingle();

      console.log('Company details found:', companyDetails);

      const companyPayload = companyDetails ? {
        id: companyDetails.id,
        name: companyDetails.name,
        slug: companyDetails.slug,
        owner_name: companyDetails.owner_name,
        owner_email: companyDetails.owner_email,
        password: companyDetails.password,
        plan_id: companyDetails.plan_id,
        is_active: companyDetails.is_active,
        created_at: companyDetails.created_at,
      } : { 
        id: selectedCompanyData.company_id, 
        name: selectedCompanyData.companies?.name || 'Empresa',
        slug: '',
        owner_name: '',
        owner_email: '',
        password: '',
        plan_id: null,
        is_active: true,
        created_at: new Date().toISOString(),
      };

      console.log('Setting company:', companyPayload);

      dispatch({
        type: 'SET_CURRENT_COMPANY',
        payload: companyPayload,
      });

      setShowCompanySelector(false);
    } catch (err) {
      console.error('Erro ao selecionar empresa:', err);
      setError('Erro ao selecionar empresa. Tente novamente.');
    }
  };

  console.log('LoginForm render - showCompanySelector:', showCompanySelector, 'customerData:', !!customerData, 'customerCompanies.length:', customerCompanies.length);
  
  // Forçar renderização do CompanySelector se temos dados
  if (showCompanySelector && customerData && customerCompanies.length > 0) {
    console.log('Rendering CompanySelector with data:', { customerData: customerData.name, companies: customerCompanies.length });
    return (
      <CompanySelector
        customerCompanies={customerCompanies}
        onCompanySelect={handleCompanySelect}
        customerName={customerData.name}
      />
    );
  }
  
  // Debug: mostrar se alguma condição não está sendo atendida
  if (showCompanySelector) {
    console.log('CompanySelector should show but conditions not met:', {
      showCompanySelector,
      hasCustomerData: !!customerData,
      customerCompaniesLength: customerCompanies.length
    });
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-purple-50 to-pink-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full space-y-8">
        <div className="text-center">
          <div className="mx-auto w-16 h-16 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center">
            <Brain className="w-8 h-8 text-white" />
          </div>
          <h2 className="mt-6 text-3xl font-bold text-gray-900">Fideliza.AI</h2>
          <p className="mt-2 text-sm text-gray-600">Plataforma inteligente de fidelidade</p>
        </div>

        <div className="bg-white rounded-lg p-1 shadow-sm border border-gray-200">
          <div className="grid grid-cols-3 gap-1">
            <button type="button" onClick={() => setLoginType('company')}
              className={`px-3 py-2 text-sm font-medium rounded-md transition-all ${loginType === 'company' ? 'bg-blue-100 text-blue-700' : 'text-gray-500 hover:text-gray-700'}`}>
              Empresa
            </button>
            <button type="button" onClick={() => setLoginType('customer')}
              className={`px-3 py-2 text-sm font-medium rounded-md transition-all ${loginType === 'customer' ? 'bg-blue-100 text-blue-700' : 'text-gray-500 hover:text-gray-700'}`}>
              Cliente
            </button>
            <button type="button" onClick={() => setLoginType('superadmin')}
              className={`px-3 py-2 text-sm font-medium rounded-md transition-all ${loginType === 'superadmin' ? 'bg-blue-100 text-blue-700' : 'text-gray-500 hover:text-gray-700'}`}>
              Superadmin
            </button>
          </div>
        </div>

        <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
          <div className="space-y-4">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700">
                {loginType === 'superadmin' ? 'Usuário' : 'Email'}
              </label>
              <div className="mt-1 relative">
                <Mail className="absolute left-3 top-3 h-5 w-5 text-gray-400" />
                <input
                  id="email"
                  type="text"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="appearance-none relative block w-full px-10 py-3 border border-gray-300 rounded-lg placeholder-gray-500 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                  placeholder={loginType === 'superadmin' ? 'Digite seu usuário' : 'Digite seu email'}
                  required
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700">Senha</label>
              <div className="mt-1 relative">
                <Lock className="absolute left-3 top-3 h-5 w-5 text-gray-400" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="appearance-none relative block w-full px-10 py-3 border border-gray-300 rounded-lg placeholder-gray-500 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                  placeholder="Digite sua senha"
                  required
                />
                <button
                  type="button"
                  className="absolute right-3 top-3 text-gray-400 hover:text-gray-600"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>
          </div>

          {error && <div className="text-red-600 text-sm text-center bg-red-50 p-3 rounded-lg">{error}</div>}

          <button
            type="submit"
            className="group relative w-full flex justify-center py-3 px-4 border border-transparent text-sm font-medium rounded-lg text-white bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-all duration-200 transform hover:scale-105"
          >
            Entrar
          </button>
        </form>

        {loginType === 'customer' && (
          <div className="text-center">
            <div className="bg-white/80 backdrop-blur-sm rounded-lg p-4 space-y-2">
              <p className="text-sm text-gray-600 font-medium">Acesso do Cliente</p>
              <div className="text-xs text-gray-500 space-y-1">
                <p>Faça login com seu e-mail e senha</p>
                <p>Sua senha inicial é seu número de telefone</p>
                <p>Você verá todas as empresas onde possui cadastro</p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
