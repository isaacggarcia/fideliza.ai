import React, { useState } from 'react';
import { X, UserSearch, Plus, User, Phone, Mail, CreditCard } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { supabase } from '../../lib/supabase';
import { formatCPF } from '../../utils/helpers';

interface CustomerSearchModalProps {
  onClose: () => void;
  onCustomerFound: (customer: any) => void;
  onCreateNew: () => void;
}

export default function CustomerSearchModal({ onClose, onCustomerFound, onCreateNew }: CustomerSearchModalProps) {
  const { state } = useApp();
  const [searchCpf, setSearchCpf] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<'not-found' | 'found' | null>(null);
  const [foundCustomer, setFoundCustomer] = useState<any>(null);

  const handleSearch = async () => {
    if (!searchCpf.trim()) return;
    
    setSearching(true);
    setSearchResult(null);
    const cleanedCpf = searchCpf.replace(/\D/g, '');
    
    try {
      const { data, error } = await supabase
        .from('customers')
        .select('*')
        .eq('cpf_unique', cleanedCpf)
        .single();
      
      if (data) {
        setFoundCustomer(data);
        setSearchResult('found');
      } else {
        setFoundCustomer(null);
        setSearchResult('not-found');
      }
    } catch (error) {
      console.error('Erro ao buscar cliente:', error);
      setFoundCustomer(null);
      setSearchResult('not-found');
    } finally {
      setSearching(false);
    }
  };

  const handleLinkCustomer = async () => {
    if (!foundCustomer || !state.currentCompany) return;
    
    try {
      const { data, error } = await supabase
        .from('customer_companies')
        .insert({
          customer_id: foundCustomer.id,
          company_id: state.currentCompany.id,
          points: 0
        });
      
      if (error) {
        if (error.message.includes('unique_violation')) {
          alert('Cliente já está vinculado a esta empresa.');
        } else {
          throw error;
        }
        return;
      }
      
      alert('Cliente vinculado com sucesso!');
      onCustomerFound(foundCustomer);
      onClose();
    } catch (error) {
      console.error('Erro ao vincular cliente:', error);
      alert('Erro ao vincular cliente à empresa.');
    }
  };

  const handleCreateNew = () => {
    onCreateNew();
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-xl shadow-2xl max-w-md w-full">
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <h2 className="text-xl font-bold text-gray-900">Buscar Cliente</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="p-6">
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Digite o CPF do cliente
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={searchCpf}
                onChange={(e) => setSearchCpf(formatCPF(e.target.value))}
                placeholder="000.000.000-00"
                className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                maxLength={14}
                onKeyPress={(e) => e.key === 'Enter' && handleSearch()}
              />
              <button
                onClick={handleSearch}
                disabled={searching || !searchCpf.trim()}
                className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50"
              >
                {searching ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <UserSearch className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* Resultado da busca */}
          {searchResult === 'found' && foundCustomer && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-4">
              <div className="flex items-center mb-3">
                <User className="w-5 h-5 text-green-600 mr-2" />
                <h3 className="font-medium text-green-800">Cliente Encontrado!</h3>
              </div>
              
              <div className="space-y-2 text-sm text-green-700">
                <div className="flex items-center">
                  <User className="w-4 h-4 mr-2" />
                  <span><strong>Nome:</strong> {foundCustomer.name}</span>
                </div>
                <div className="flex items-center">
                  <Mail className="w-4 h-4 mr-2" />
                  <span><strong>Email:</strong> {foundCustomer.email}</span>
                </div>
                <div className="flex items-center">
                  <Phone className="w-4 h-4 mr-2" />
                  <span><strong>Telefone:</strong> {foundCustomer.phone}</span>
                </div>
                <div className="flex items-center">
                  <CreditCard className="w-4 h-4 mr-2" />
                  <span><strong>CPF:</strong> {foundCustomer.cpf}</span>
                </div>
              </div>

              <div className="mt-4 flex gap-2">
                <button
                  onClick={handleLinkCustomer}
                  className="flex-1 px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600"
                >
                  Vincular à Empresa
                </button>
                <button
                  onClick={() => setSearchResult(null)}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50"
                >
                  Nova Busca
                </button>
              </div>
            </div>
          )}

          {searchResult === 'not-found' && (
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-4">
              <div className="flex items-center mb-3">
                <UserSearch className="w-5 h-5 text-yellow-600 mr-2" />
                <h3 className="font-medium text-yellow-800">Cliente não encontrado</h3>
              </div>
              
              <p className="text-sm text-yellow-700 mb-4">
                Não foi encontrado nenhum cliente com o CPF <strong>{searchCpf}</strong>.
                Deseja cadastrar um novo cliente?
              </p>

              <div className="flex gap-2">
                <button
                  onClick={handleCreateNew}
                  className="flex items-center gap-2 flex-1 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600"
                >
                  <Plus className="w-4 h-4" />
                  Cadastrar Novo Cliente
                </button>
                <button
                  onClick={() => setSearchResult(null)}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50"
                >
                  Nova Busca
                </button>
              </div>
            </div>
          )}

          {!searchResult && (
            <div className="text-center text-gray-500 py-8">
              <UserSearch className="w-12 h-12 mx-auto mb-3 text-gray-300" />
              <p className="text-sm">Digite um CPF e clique em buscar</p>
            </div>
          )}
        </div>

        <div className="p-6 border-t border-gray-200 bg-gray-50 rounded-b-xl">
          <button
            onClick={onClose}
            className="w-full px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}
