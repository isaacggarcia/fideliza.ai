import React, { useState } from 'react';
import { X, DollarSign, FileText, Package, Percent, Search } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { Sale } from '../../types';
import { formatCurrency } from '../../utils/helpers';
import { triggerPurchaseWebhook } from '../../utils/webhooks';
import { supabase } from '../../lib/supabase';

interface FinancialSaleFormProps {
  onClose: () => void;
}

export default function FinancialSaleForm({ onClose }: FinancialSaleFormProps) {
  const { state, dispatch } = useApp();
  const companyPointsConfig = state.pointsConfigs.find(pc => pc.companyId === state.currentCompany?.id) || { reaisPerPoint: 10, companyId: state.currentCompany?.id || '' };
  const [formData, setFormData] = useState({
    customerId: '',
    customerSearch: '',
    amount: '',
    description: '',
    products: '',
    usePointsDiscount: false,
    pointsToUse: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    const finalValue = type === 'checkbox' ? (e.target as HTMLInputElement).checked : value;
    
    setFormData(prev => ({ ...prev, [name]: finalValue }));
    
    // Clear error when user starts typing
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  const handleCustomerSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setFormData(prev => ({ ...prev, customerSearch: value, customerId: '' }));
    setShowCustomerDropdown(value.length > 0);
    
    if (errors.customerId) {
      setErrors(prev => ({ ...prev, customerId: '' }));
    }
  };

  const selectCustomer = (customer: any) => {
    setFormData(prev => ({ 
      ...prev, 
      customerId: customer.id, 
      customerSearch: `${customer.name} - ${customer.cpf}` 
    }));
    setShowCustomerDropdown(false);
  };

  // Get customers that have a relationship with current company
  const companyCustomers = state.customerCompanies
    .filter(cc => cc.company_id === state.currentCompany?.id)
    .map(cc => {
      const customer = state.customers.find(c => c.id === cc.customer_id);
      return customer ? { ...customer, points: cc.points } : null;
    })
    .filter(c => c !== null);

  const filteredCustomers = companyCustomers
    .filter(customer => {
      const searchTerm = formData.customerSearch.toLowerCase();
      return customer.name.toLowerCase().includes(searchTerm) ||
             customer.cpf.includes(searchTerm) ||
             customer.email.toLowerCase().includes(searchTerm);
    })
    .slice(0, 10); // Limit to 10 results

  const validate = () => {
    const newErrors: Record<string, string> = {};

    if (!formData.customerId) {
      newErrors.customerId = 'Cliente é obrigatório';
    }

    if (!formData.amount || Number(formData.amount) <= 0) {
      newErrors.amount = 'Valor deve ser maior que zero';
    }

    if (formData.usePointsDiscount) {
      const customerCompany = state.customerCompanies.find(cc => 
        cc.customer_id === formData.customerId && cc.company_id === state.currentCompany?.id
      );
      const pointsToUse = Number(formData.pointsToUse);
      
      if (!formData.pointsToUse || pointsToUse <= 0) {
        newErrors.pointsToUse = 'Quantidade de pontos deve ser maior que zero';
      } else if (customerCompany && pointsToUse > customerCompany.points) {
        newErrors.pointsToUse = 'Cliente não possui pontos suficientes';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validate()) return;

    const customer = companyCustomers.find(c => c.id === formData.customerId);
    const customerCompany = state.customerCompanies.find(cc => 
      cc.customer_id === formData.customerId && cc.company_id === state.currentCompany?.id
    );
    
    if (!customer || !customerCompany) {
      alert('Cliente não encontrado para esta empresa');
      return;
    }

    const originalAmount = Number(formData.amount);
    const pointsToUse = formData.usePointsDiscount ? Number(formData.pointsToUse) : 0;
    const discountAmount = pointsToUse * (companyPointsConfig.reaisPerPoint / 100); // 1 ponto = 1% do valor configurado
    const finalAmount = Math.max(0, originalAmount - discountAmount);
    const pointsEarned = Math.floor(finalAmount / companyPointsConfig.reaisPerPoint);

    try {
      // Create sale in database
      const { data: saleData, error: saleErr } = await supabase
        .from('sales')
        .insert({
          company_id: state.currentCompany?.id || '',
          customer_id: customer.id,
          customer_name: customer.name,
          amount: finalAmount,
          points_earned: pointsEarned,
          date: new Date(),
          description: formData.description.trim(),
          products: formData.products.trim(),
          original_amount: originalAmount,
          points_used_as_discount: pointsToUse,
          discount_amount: discountAmount,
        })
        .select('*')
        .single();

      if (saleErr || !saleData) {
        console.error('Erro ao registrar venda:', saleErr);
        alert('Erro ao registrar venda: ' + (saleErr?.message || 'erro desconhecido'));
        return;
      }

      // Calculate new customer points
      let newPoints = customerCompany.points + pointsEarned;
      if (formData.usePointsDiscount) {
        newPoints -= pointsToUse;
      }

      // Update customer points in customer_companies
      const { data: updatedCC, error: ccErr } = await supabase
        .from('customer_companies')
        .update({ points: newPoints })
        .eq('customer_id', customer.id)
        .eq('company_id', state.currentCompany!.id)
        .select('*')
        .single();

      if (ccErr || !updatedCC) {
        console.error('Erro ao atualizar pontos:', ccErr);
        alert('Erro ao atualizar pontos: ' + (ccErr?.message || 'erro desconhecido'));
        return;
      }

      // Create points transaction for earned points
      const { data: earnedTx, error: earnedErr } = await supabase
        .from('points_transactions')
        .insert({
          company_id: state.currentCompany?.id || '',
          customer_id: customer.id,
          customer_name: customer.name,
          type: 'earned',
          points: pointsEarned,
          description: `Compra: ${formatCurrency(finalAmount)}`,
          date: new Date(),
        })
        .select('*')
        .single();

      if (earnedErr || !earnedTx) {
        console.error('Erro ao registrar transação de pontos ganhos:', earnedErr);
      }

      // Create points transaction for discount if used
      if (formData.usePointsDiscount && pointsToUse > 0) {
        const { data: discountTx, error: discountErr } = await supabase
          .from('points_transactions')
          .insert({
            company_id: state.currentCompany?.id || '',
            customer_id: customer.id,
            customer_name: customer.name,
            type: 'spent',
            points: pointsToUse,
            description: `Desconto na compra: ${formatCurrency(discountAmount)}`,
            date: new Date(),
          })
          .select('*')
          .single();

        if (discountErr || !discountTx) {
          console.error('Erro ao registrar transação de desconto:', discountErr);
        } else {
          dispatch({ type: 'ADD_POINTS_TRANSACTION', payload: discountTx });
        }
      }

      // Create sale object for state
      const sale: Sale = {
        id: saleData.id,
        companyId: saleData.company_id,
        customerId: saleData.customer_id,
        customerName: saleData.customer_name,
        amount: Number(saleData.amount),
        pointsEarned: saleData.points_earned,
        date: saleData.date ? new Date(saleData.date) : new Date(),
        description: saleData.description || '',
        products: saleData.products || '',
        originalAmount: saleData.original_amount || Number(saleData.amount),
        pointsUsedAsDiscount: saleData.points_used_as_discount || 0,
        discountAmount: saleData.discount_amount || 0,
      };

      dispatch({ type: 'ADD_SALE', payload: sale });
      dispatch({ type: 'UPDATE_CUSTOMER_COMPANY', payload: updatedCC });
      if (earnedTx) {
        dispatch({ type: 'ADD_POINTS_TRANSACTION', payload: earnedTx });
      }

      // Dispara webhook de compra se configurado
      const webhookConfig = state.webhookConfigs.find(wc => wc.companyId === state.currentCompany?.id);
      if (webhookConfig) {
        try {
          await triggerPurchaseWebhook(
            webhookConfig,
            customer.name,
            customer.phone,
            finalAmount,
            pointsEarned,
            state.currentCompany?.name || 'Loja'
          );
        } catch (error) {
          console.error('Erro ao enviar webhook de compra:', error);
        }
      }

      alert('Venda registrada com sucesso!');
      onClose();
    } catch (err: any) {
      console.error('Erro ao processar venda:', err);
      alert('Erro ao registrar venda: ' + err.message);
    }
  };

  const selectedCustomer = companyCustomers.find(c => c.id === formData.customerId);
  const originalAmount = Number(formData.amount) || 0;
  const pointsToUse = formData.usePointsDiscount ? Number(formData.pointsToUse) : 0;
  const discountAmount = pointsToUse * (companyPointsConfig.reaisPerPoint / 100);
  const finalAmount = Math.max(0, originalAmount - discountAmount);
  const pointsToEarn = Math.floor(finalAmount / companyPointsConfig.reaisPerPoint);

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <h2 className="text-xl font-bold text-gray-900">Nova Venda - Financeiro</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Cliente *
            </label>
            <div className="relative">
              <Search className="absolute left-3 top-3 h-5 w-5 text-gray-400" />
              <input
                type="text"
                value={formData.customerSearch}
                onChange={handleCustomerSearch}
                onFocus={() => setShowCustomerDropdown(formData.customerSearch.length > 0)}
                className={`w-full pl-10 pr-3 py-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-pink-500 transition-all ${
                  errors.customerId ? 'border-red-500' : 'border-gray-300'
                }`}
                placeholder="Busque por nome, CPF ou email..."
              />
              
              {showCustomerDropdown && filteredCustomers.length > 0 && (
                <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-lg shadow-lg max-h-60 overflow-y-auto">
                  {filteredCustomers.map(customer => (
                    <button
                      key={customer.id}
                      type="button"
                      onClick={() => selectCustomer(customer)}
                      className="w-full px-4 py-3 text-left hover:bg-gray-50 border-b border-gray-100 last:border-b-0"
                    >
                      <div className="font-medium text-gray-900">{customer.name}</div>
                      <div className="text-sm text-gray-500">
                        {customer.cpf} • {customer.email} • {customer.points} pontos
                      </div>
                    </button>
                  ))}
                </div>
              )}
              
              {showCustomerDropdown && formData.customerSearch.length > 0 && filteredCustomers.length === 0 && (
                <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-lg shadow-lg p-4 text-center text-gray-500">
                  Nenhum cliente encontrado
                </div>
              )}
            </div>
            {errors.customerId && <p className="mt-1 text-sm text-red-600">{errors.customerId}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Valor Original da Venda *
            </label>
            <div className="relative">
              <DollarSign className="absolute left-3 top-3 h-5 w-5 text-gray-400" />
              <input
                type="number"
                name="amount"
                value={formData.amount}
                onChange={handleChange}
                min="0"
                step="0.01"
                className={`w-full pl-10 pr-3 py-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-pink-500 transition-all ${
                  errors.amount ? 'border-red-500' : 'border-gray-300'
                }`}
                placeholder="0.00"
              />
            </div>
            {errors.amount && <p className="mt-1 text-sm text-red-600">{errors.amount}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Produtos Comprados
            </label>
            <div className="relative">
              <Package className="absolute left-3 top-3 h-5 w-5 text-gray-400" />
              <textarea
                name="products"
                value={formData.products}
                onChange={handleChange}
                rows={2}
                className="w-full pl-10 pr-3 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-pink-500 transition-all resize-none"
                placeholder="Liste os produtos comprados"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Descrição
            </label>
            <div className="relative">
              <FileText className="absolute left-3 top-3 h-5 w-5 text-gray-400" />
              <textarea
                name="description"
                value={formData.description}
                onChange={handleChange}
                rows={2}
                className="w-full pl-10 pr-3 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-pink-500 transition-all resize-none"
                placeholder="Descrição da venda (opcional)"
              />
            </div>
          </div>

          {selectedCustomer && selectedCustomer.points > 0 && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <div className="flex items-center space-x-3 mb-3">
                <input
                  type="checkbox"
                  name="usePointsDiscount"
                  id="usePointsDiscount"
                  checked={formData.usePointsDiscount}
                  onChange={handleChange}
                  className="w-4 h-4 text-pink-600 border-gray-300 rounded focus:ring-pink-500"
                />
                <label htmlFor="usePointsDiscount" className="text-sm font-medium text-blue-800">
                  Usar pontos como desconto
                </label>
              </div>

              {formData.usePointsDiscount && (
                <div>
                  <label className="block text-sm font-medium text-blue-700 mb-2">
                    Quantidade de pontos a usar
                  </label>
                  <div className="relative">
                    <Percent className="absolute left-3 top-3 h-5 w-5 text-blue-400" />
                    <input
                      type="number"
                      name="pointsToUse"
                      value={formData.pointsToUse}
                      onChange={handleChange}
                      min="1"
                      max={selectedCustomer.points}
                      className={`w-full pl-10 pr-3 py-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all ${
                        errors.pointsToUse ? 'border-red-500' : 'border-blue-300'
                      }`}
                      placeholder="0"
                    />
                  </div>
                  <p className="mt-1 text-xs text-blue-600">
                    Máximo: {selectedCustomer.points} pontos disponíveis
                  </p>
                  {errors.pointsToUse && <p className="mt-1 text-sm text-red-600">{errors.pointsToUse}</p>}
                </div>
              )}
            </div>
          )}

          {originalAmount > 0 && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-4">
              <h3 className="font-medium text-green-800 mb-2">Resumo da Venda</h3>
              <div className="space-y-1 text-sm text-green-700">
                <div className="flex justify-between">
                  <span>Valor original:</span>
                  <span>{formatCurrency(originalAmount)}</span>
                </div>
                {formData.usePointsDiscount && pointsToUse > 0 && (
                  <>
                    <div className="flex justify-between">
                      <span>Desconto ({pointsToUse} pontos):</span>
                      <span>-{formatCurrency(discountAmount)}</span>
                    </div>
                    <div className="flex justify-between font-medium">
                      <span>Valor final:</span>
                      <span>{formatCurrency(finalAmount)}</span>
                    </div>
                  </>
                )}
                <div className="flex justify-between">
                  <span>Pontos a ganhar:</span>
                  <span>{pointsToEarn}</span>
                </div>
                {selectedCustomer && (
                  <div className="flex justify-between font-medium">
                    <span>Pontos finais:</span>
                    <span>{selectedCustomer.points + pointsToEarn - pointsToUse}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="flex-1 px-4 py-3 bg-gradient-to-r from-pink-500 to-orange-400 text-white rounded-lg hover:from-pink-600 hover:to-orange-500 transition-all transform hover:scale-105"
            >
              Registrar Venda
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}